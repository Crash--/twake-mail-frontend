import { env } from "./env";

/**
 * Minimal tmail-backend WebAdmin client: what the fixtures need to hand out isolated
 * accounts. https://james.apache.org/server/manage-webadmin.html
 */
export interface Quota {
  /** Maximum number of messages */
  count?: number;
  /** Maximum size in bytes */
  size?: number;
}

export type TeamMailboxRole = "member" | "manager";

export class WebAdminError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "WebAdminError";
    this.status = status;
  }
}

export class WebAdminClient {
  readonly #baseUrl: string;

  constructor(baseUrl: string = env.webadminUrl) {
    this.#baseUrl = baseUrl;
  }

  async healthcheck(): Promise<boolean> {
    const response = await fetch(`${this.#baseUrl}/healthcheck`);
    return response.ok;
  }

  async domainExists(domain: string): Promise<boolean> {
    const response = await fetch(
      `${this.#baseUrl}/domains/${encodeURIComponent(domain)}`,
    );
    return response.status === 204;
  }

  async createDomain(domain: string): Promise<Response> {
    return this.#call("PUT", `/domains/${encodeURIComponent(domain)}`);
  }

  async createUser(email: string, password: string): Promise<Response> {
    return this.#call("PUT", `/users/${encodeURIComponent(email)}`, {
      password,
    });
  }

  /**
   * Deletes the account. Its mailboxes and messages stay in the (in memory) store until
   * the stack is stopped: James has no synchronous "delete everything" route, and the
   * address is never reused anyway (random local part).
   */
  async deleteUser(email: string): Promise<Response> {
    return this.#call("DELETE", `/users/${encodeURIComponent(email)}`);
  }

  async setUserQuota(email: string, quota: Quota): Promise<Response> {
    return this.#call(
      "PUT",
      `/quota/users/${encodeURIComponent(email)}`,
      quota,
    );
  }

  /** An alias of an account: its emails are delivered to the account, which may send from it */
  async addAlias(userEmail: string, alias: string): Promise<Response> {
    return this.#call(
      "PUT",
      `/address/aliases/${encodeURIComponent(userEmail)}/sources/${encodeURIComponent(alias)}`,
    );
  }

  async deleteAlias(userEmail: string, alias: string): Promise<Response> {
    return this.#call(
      "DELETE",
      `/address/aliases/${encodeURIComponent(userEmail)}/sources/${encodeURIComponent(alias)}`,
    );
  }

  /** Twake team mailbox: `<name>@<domain>`, shared by its members */
  async createTeamMailbox(domain: string, name: string): Promise<Response> {
    return this.#call(
      "PUT",
      `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}`,
    );
  }

  async addTeamMailboxMember(
    domain: string,
    name: string,
    memberEmail: string,
    role: TeamMailboxRole = "member",
  ): Promise<Response> {
    const path = `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}/members/${encodeURIComponent(memberEmail)}?role=${role}`;
    return this.#call("PUT", path);
  }

  /**
   * The folders of a team mailbox, its root first: what the mail side
   * service of TwakeSpace reads to publish the id of the root
   */
  async listTeamMailboxFolders(
    domain: string,
    name: string,
  ): Promise<{ mailboxName: string; mailboxId: string }[]> {
    const response = await this.#call(
      "GET",
      `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}/mailboxes`,
    );
    return (await response.json()) as {
      mailboxName: string;
      mailboxId: string;
    }[];
  }

  /**
   * Gives `delegate` access to the account of `owner` (James delegation):
   * the account then shows in the JMAP session of the delegate
   */
  async addDelegate(owner: string, delegate: string): Promise<Response> {
    return this.#call(
      "PUT",
      `/users/${encodeURIComponent(owner)}/authorizedUsers/${encodeURIComponent(delegate)}`,
    );
  }

  /** Takes back the access of `delegate` to the account of `owner` */
  async removeDelegate(owner: string, delegate: string): Promise<Response> {
    return this.#call(
      "DELETE",
      `/users/${encodeURIComponent(owner)}/authorizedUsers/${encodeURIComponent(delegate)}`,
    );
  }

  async deleteTeamMailbox(domain: string, name: string): Promise<Response> {
    return this.#call(
      "DELETE",
      `/domains/${encodeURIComponent(domain)}/team-mailboxes/${encodeURIComponent(name)}`,
    );
  }

  /**
   * Adds a contact to the address book of a domain, which
   * `TMailContact/autocomplete` suggests to its users
   */
  async createDomainContact(
    domain: string,
    contact: { emailAddress: string; firstname: string; surname: string },
  ): Promise<Response> {
    return this.#call(
      "POST",
      `/domains/${encodeURIComponent(domain)}/contacts`,
      contact,
    );
  }

  /**
   * Creates a label of an account with a keyword of its own (JMAP generates
   * it), read-only when asked, as the `LabelProvisionner` listener would: the
   * creation does not take `readOnly`, an update does (it replaces the name,
   * colour and description)
   */
  async createLabel(
    email: string,
    label: {
      keyword: string;
      displayName: string;
      color?: string;
      readOnly?: boolean;
    },
  ): Promise<void> {
    const path = `/users/${encodeURIComponent(email)}/labels`;
    const { keyword, displayName, color = null, readOnly = false } = label;
    await this.#call("POST", path, { keyword, displayName, color });
    if (!readOnly) return;
    // A label created with a keyword has that keyword as id
    await this.#call("PATCH", `${path}/${encodeURIComponent(keyword)}`, {
      displayName,
      color,
      description: null,
      readOnly,
    });
  }

  async deleteDomainContact(domain: string, email: string): Promise<Response> {
    const localPart = email.split("@")[0] ?? email;
    return this.#call(
      "DELETE",
      `/domains/${encodeURIComponent(domain)}/contacts/${encodeURIComponent(localPart)}`,
    );
  }

  async #call(method: string, path: string, body?: object): Promise<Response> {
    const response = await fetch(`${this.#baseUrl}${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new WebAdminError(
        `WebAdmin ${method} ${path} failed: ${response.status} ${text}`,
        response.status,
      );
    }
    return response;
  }
}
