import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { Outlet, Route, useParams } from "react-router";

import { resolveConfig, type AppConfig } from "@common/config/config";
import { ComposerProvider } from "@common/features/composer/ComposerProvider";
import { MailboxPickerProvider } from "@common/features/mailbox/MailboxPickerProvider";
import { PlatformProvider } from "@common/features/platform/PlatformProvider";
import {
  makeDefaultMailboxes,
  makeEmailWithBody,
  makeFakeJmapServer,
  type FakeEmail,
} from "@common/testing/fakeJmapServer";
import { listEmailsOneByOne } from "@common/testing/emailsOneByOne";
import {
  makeFakeBasicAuthService,
  makeFakeOidcAuthService,
} from "@common/testing/makeFakeAuthService";
import { renderWithProviders } from "@common/testing/renderWithProviders";

import { EmailView } from "./EmailView";

jest.mock("cozy-external-bridge", () => ({
  CozyBridge: jest.fn(() => ({ isInIframe: () => false })),
}));

jest.setTimeout(15_000);

const WORKPLACE = "https://alice.twake.example.com";
const CHAT = "https://alice-chatng.twake.example.com";
const CHAT_URL = `${CHAT}/#/rooms/!room:example.com?event=$event`;

function makeConfig(): AppConfig {
  const result = resolveConfig(
    {
      SERVER_URL: "https://jmap.example.com",
      AUTH_MODE: "basic",
      WORKPLACE_FQDN_FALLBACK: "{localpart}.twake.example.com",
    },
    "https://mail.example.com",
  );
  if (!result.ok) throw new Error("Invalid configuration");
  return result.value;
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
const originalFetch = global.fetch;
let intentBodies: unknown[] = [];
/** The apps installed on the Workplace of Alice */
let apps: string[] = [];
/** The stack answers the creation of the intent with an error */
let refusesIntent = false;

beforeEach(() => {
  intentBodies = [];
  apps = ["home", "drive", "chatng"];
  refusesIntent = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url === `${WORKPLACE}/auth/token_exchange`) {
      return Promise.resolve(
        json({
          access_token: "token",
          refresh_token: "refresh",
          client_id: "client",
          client_secret: "secret",
        }),
      );
    }
    if (url === `${WORKPLACE}/settings/flags`) {
      return Promise.resolve(json({ data: { attributes: {} } }));
    }
    if (url === `${WORKPLACE}/apps/`) {
      return Promise.resolve(
        json({
          data: apps.map((slug) => ({
            id: `io.cozy.apps/${slug}`,
            type: "io.cozy.apps",
            attributes: { slug, name: slug, state: "ready" },
            links: { related: `https://alice-${slug}.twake.example.com/` },
          })),
        }),
      );
    }
    if (url === `${WORKPLACE}/intents`) {
      intentBodies.push(
        JSON.parse(typeof init?.body === "string" ? init.body : "null"),
      );
      if (refusesIntent) {
        return Promise.resolve(
          new Response(JSON.stringify({ errors: [{ status: "404" }] }), {
            status: 404,
          }),
        );
      }
      return Promise.resolve(
        json({
          data: {
            id: "i1",
            type: "io.cozy.intents",
            attributes: {
              action: "SHARE",
              type: "io.cozy.mails",
              services: [{ slug: "chatng", href: `${CHAT}/intents?intent=i1` }],
            },
          },
        }),
      );
    }
    return Promise.reject(new Error(`Unexpected ${url}`));
  });
  global.fetch = fetchMock;
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  global.fetch = originalFetch;
});

function MailScreen(): ReactElement {
  return (
    <ComposerProvider>
      <MailboxPickerProvider>
        <Outlet />
      </MailboxPickerProvider>
    </ComposerProvider>
  );
}

function ViewPage(): ReactElement {
  const { mailboxId = "", emailId = "" } = useParams();
  return (
    <EmailView
      mailboxId={mailboxId}
      emailId={emailId}
      backPath={`/mailbox/${mailboxId}`}
    />
  );
}

/** 80 words of 9 letters: 800 characters, longer than an excerpt */
const LONG_TEXT = Array.from(
  { length: 80 },
  (_, index) => `word${String(index).padStart(5, "0")}`,
).join(" ");

function renderEmail(
  overrides: Partial<FakeEmail> = {},
  {
    isSignedIn = true,
    lang,
    text = LONG_TEXT,
  }: { isSignedIn?: boolean; lang?: "fr"; text?: string } = {},
): void {
  const server = makeFakeJmapServer({
    mailboxes: makeDefaultMailboxes(),
    emails: [
      makeEmailWithBody(
        {
          id: "e1",
          subject: "Budget 2027",
          receivedAt: "2026-12-01T09:30:00Z",
          sentAt: "2026-12-01T09:30:00Z",
          keywords: { $seen: true },
          from: [{ name: "Bob Durand", email: "bob@example.com" }],
          to: [{ name: "Alice", email: "alice@example.com" }],
          ...overrides,
        },
        { text },
      ),
    ],
  });
  renderWithProviders(
    <PlatformProvider>
      <MailScreen />
    </PlatformProvider>,
    {
      route: "/mailbox/mailbox-inbox/email/e1",
      path: "/",
      withJmapSession: true,
      jmapServer: server,
      config: makeConfig(),
      ...(lang === undefined ? {} : { lang }),
      authService: isSignedIn
        ? makeFakeOidcAuthService({
            status: "authenticated",
            user: {
              email: "alice@example.com",
              name: "Alice",
              workplaceFqdn: null,
            },
          })
        : makeFakeBasicAuthService(),
      childRoutes: (
        <Route
          path="mailbox/:mailboxId/email/:emailId"
          element={<ViewPage />}
        />
      ),
    },
  );
}

async function openMoreMenu(): Promise<HTMLElement> {
  await screen.findByTestId("email-view-subject");
  await userEvent.click(screen.getByTestId("email-view-more-button"));
  return screen.findByRole("menu", { name: /Message actions|Actions/ });
}

async function frameOfChat(): Promise<HTMLIFrameElement> {
  return waitFor(() => {
    const frame = document.querySelector<HTMLIFrameElement>(
      `iframe[src="${CHAT}/intents?intent=i1"]`,
    );
    if (frame === null) throw new Error("No frame of Chat");
    return frame;
  });
}

function send(frame: HTMLIFrameElement, data: unknown): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data,
        origin: CHAT,
        source: frame.contentWindow,
      }),
    );
  });
}

/** Chat says it is ready; returns what Mail sends it */
async function startDiscussion(): Promise<{
  frame: HTMLIFrameElement;
  sent: Record<string, unknown>;
}> {
  const menu = await openMoreMenu();
  await userEvent.click(
    await within(menu).findByRole("menuitem", { name: "Discuss in Chat" }),
  );
  const frame = await frameOfChat();
  const chat = frame.contentWindow;
  if (chat === null) throw new Error("No window in the frame");
  const postMessage = jest.spyOn(chat, "postMessage");
  send(frame, { type: "intent-i1:ready" });
  const [sent] = postMessage.mock.calls[0] ?? [];
  return { frame, sent: sent as Record<string, unknown> };
}

describe("Discuss in Chat", () => {
  listEmailsOneByOne();

  describe("availability", () => {
    it("is offered in the actions of an open email when the Workplace has Chat", async () => {
      renderEmail();

      const menu = await openMoreMenu();

      expect(
        await within(menu).findByRole("menuitem", { name: "Discuss in Chat" }),
      ).toBeVisible();
    });

    it("is offered in French as « Discuter dans Chat »", async () => {
      renderEmail({}, { lang: "fr" });

      const menu = await openMoreMenu();

      expect(
        await within(menu).findByRole("menuitem", {
          name: "Discuter dans Chat",
        }),
      ).toBeVisible();
    });

    it.each([
      ["has no Chat", ["home", "drive"]],
      [
        "has an app of slug chat alone (not Twake Chat, whose slug is chatng)",
        ["home", "drive", "chat"],
      ],
    ])("is hidden when the Workplace %s", async (_name, installed) => {
      apps = installed;
      renderEmail();

      const menu = await openMoreMenu();

      // Another action of the same menu is there: the apps were read
      await within(menu).findByRole("menuitem", { name: "Print" });
      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([input]) => urlOf(input) === `${WORKPLACE}/apps/`,
          ),
        ).toBe(true);
      });
      expect(
        within(menu).queryByRole("menuitem", { name: "Discuss in Chat" }),
      ).toBeNull();
    });

    it("is hidden without a Workplace (signed in with a password)", async () => {
      renderEmail({}, { isSignedIn: false });

      const menu = await openMoreMenu();

      await within(menu).findByRole("menuitem", { name: "Print" });
      expect(
        within(menu).queryByRole("menuitem", { name: "Discuss in Chat" }),
      ).toBeNull();
    });
  });

  describe("the intent", () => {
    it("asks the Workplace for a SHARE of io.cozy.mails", async () => {
      renderEmail();

      await startDiscussion();

      expect(intentBodies).toEqual([
        {
          data: {
            type: "io.cozy.intents",
            attributes: {
              action: "SHARE",
              type: "io.cozy.mails",
              permissions: expect.anything(),
            },
          },
        },
      ]);
    });

    it("sends Chat the subject, the sender, the date and a link back to the email", async () => {
      renderEmail();

      const { sent } = await startDiscussion();

      expect(sent).toMatchObject({
        subject: "Budget 2027",
        from: { name: "Bob Durand", email: "bob@example.com" },
        mailUrl: expect.stringMatching(/^https?:\/\/.+\/email\/e1$/),
      });
      expect(Date.parse(String(sent.date))).toBe(
        Date.parse("2026-12-01T09:30:00Z"),
      );
      expect(sent.date).toBe(new Date(String(sent.date)).toISOString());
    });

    it("sends a sender with no name as an e-mail alone", async () => {
      renderEmail({ from: [{ name: null, email: "noname@example.com" }] });

      const { sent } = await startDiscussion();

      expect(sent.from).toEqual({ email: "noname@example.com" });
    });

    it("sends an excerpt of the text of at most 500 characters, cut between two words", async () => {
      renderEmail();

      const { sent } = await startDiscussion();

      const excerpt = String(sent.excerpt);
      const start = excerpt.replace(/…$/, "").trimEnd();
      expect(excerpt.length).toBeLessThanOrEqual(500);
      expect(excerpt.length).toBeGreaterThan(400);
      expect(LONG_TEXT.startsWith(start)).toBe(true);
      // The next character of the text is a space: no word is cut
      expect(LONG_TEXT.charAt(start.length)).toBe(" ");
    });

    it("sends a short text whole", async () => {
      renderEmail({}, { text: "See you at ten." });

      const { sent } = await startDiscussion();

      expect(sent.excerpt).toBe("See you at ten.");
    });
  });

  describe("the answer of Chat", () => {
    it("tells it with a toast whose « Open in Chat » opens the message in Chat", async () => {
      const open = jest.spyOn(window, "open").mockReturnValue(null);
      renderEmail();
      const { frame } = await startDiscussion();

      send(frame, {
        type: "intent-i1:done",
        document: {
          roomId: "!room:example.com",
          eventId: "$event",
          url: CHAT_URL,
        },
      });

      const toast = await screen.findByTestId("toast");
      expect(toast).toHaveTextContent("Shared in Chat");
      expect(toast).toHaveAttribute("data-severity", expect.anything());
      await userEvent.click(
        within(toast).getByRole("button", { name: "Open in Chat" }),
      );
      expect(open).toHaveBeenCalledWith(CHAT_URL, "_blank", expect.anything());
    });

    it("tells it in French, « Partagé dans Chat » and « Ouvrir dans Chat »", async () => {
      renderEmail({}, { lang: "fr" });
      const menu = await openMoreMenu();
      await userEvent.click(
        await within(menu).findByRole("menuitem", {
          name: "Discuter dans Chat",
        }),
      );
      const frame = await frameOfChat();
      send(frame, { type: "intent-i1:ready" });
      send(frame, {
        type: "intent-i1:done",
        document: { roomId: "!r:example.com", eventId: "$e", url: CHAT_URL },
      });

      const toast = await screen.findByTestId("toast");
      expect(toast).toHaveTextContent("Partagé dans Chat");
      expect(
        within(toast).getByRole("button", { name: "Ouvrir dans Chat" }),
      ).toBeVisible();
    });

    it("closes the frame of Chat once it has answered", async () => {
      renderEmail();
      const { frame } = await startDiscussion();

      send(frame, {
        type: "intent-i1:done",
        document: { roomId: "!r:example.com", eventId: "$e", url: CHAT_URL },
      });

      await waitFor(() => {
        expect(
          document.querySelector(`iframe[src="${CHAT}/intents?intent=i1"]`),
        ).toBeNull();
      });
    });

    it("shows nothing when the user cancels", async () => {
      renderEmail();
      const { frame } = await startDiscussion();

      send(frame, { type: "intent-i1:cancel" });

      await waitFor(() => {
        expect(
          document.querySelector(`iframe[src="${CHAT}/intents?intent=i1"]`),
        ).toBeNull();
      });
      expect(screen.queryByTestId("toast")).toBeNull();
    });

    it("says it failed when Chat reports an error", async () => {
      renderEmail();
      const { frame } = await startDiscussion();

      send(frame, { type: "intent-i1:error", error: { message: "boom" } });

      expect(await screen.findByTestId("toast")).toHaveTextContent(
        "Could not share the email in Chat",
      );
      expect(screen.queryByRole("button", { name: "Open in Chat" })).toBeNull();
    });

    it("says it failed in French, « Impossible de partager l'e-mail dans Chat »", async () => {
      renderEmail({}, { lang: "fr" });
      const menu = await openMoreMenu();
      await userEvent.click(
        await within(menu).findByRole("menuitem", {
          name: "Discuter dans Chat",
        }),
      );
      const frame = await frameOfChat();

      send(frame, { type: "intent-i1:error", error: { message: "boom" } });

      expect(await screen.findByTestId("toast")).toHaveTextContent(
        "Impossible de partager l'e-mail dans Chat",
      );
    });

    it("says it failed when no service answers the intent", async () => {
      refusesIntent = true;
      renderEmail();
      const menu = await openMoreMenu();

      await userEvent.click(
        await within(menu).findByRole("menuitem", { name: "Discuss in Chat" }),
      );

      expect(await screen.findByTestId("toast")).toHaveTextContent(
        "Could not share the email in Chat",
      );
    });
  });
});
