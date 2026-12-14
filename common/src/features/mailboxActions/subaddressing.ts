import type { Session } from '@linagora/jmap-client-ts'
import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'

import {
  findAncestorIds,
  isPersonalMailbox,
  isTeamFolder,
  isTeamRoot,
  isTeamSystemFolder,
  isTeamTemplates,
  isTemplatesMailbox,
  teamMailboxAddress
} from '@common/features/mailbox/mailboxTree'
import type { MailboxSummary } from '@common/features/mailbox/queries'

declare module '@linagora/jmap-client-ts' {
  interface Mailbox {
    /**
     * James shares extension: who may do what in the mailbox, as IMAP ACL
     * rights by user (`anyone` for everybody); written through
     * `sharedWith/<user>`. Not in jmap-client-ts yet.
     */
    rights?: Record<string, string[]>
  }
}

/**
 * Sub-addressing, as tmail-flutter (TF-3189): when anyone may post in a
 * personal folder (the `p` right of `anyone`), the mail sent to
 * `user+Folder@domain` lands in that folder instead of the Inbox. A folder
 * of a team mailbox takes `team+Folder@domain` the same way
 * (tmail-backend's `TMailSubAdressing`).
 */
export const ANYONE = 'anyone'
export const POSTING_RIGHT = 'p'
/** The right to change the rights of a mailbox: a manager of a team mailbox */
export const ADMINISTER_RIGHT = 'a'

/** James nests mailbox names with dots: the detail of a subfolder */
const PATH_SEPARATOR = '.'

function readSubaddressingSupported(properties: unknown): boolean | null {
  if (
    typeof properties !== 'object' ||
    properties === null ||
    !('subaddressingSupported' in properties)
  ) {
    return null
  }
  const supported = properties.subaddressingSupported
  return typeof supported === 'boolean' ? supported : null
}

/**
 * Whether the server delivers sub-addresses: `subaddressingSupported` of the
 * shares capability, of the account first, as tmail-flutter reads it
 */
export function isSubaddressingSupported(
  session: Pick<Session, 'capabilities' | 'accounts'>,
  accountId: string
): boolean {
  const id = LINAGORA_CAPABILITIES.jamesShares
  return (
    readSubaddressingSupported(
      session.accounts[accountId]?.accountCapabilities[id]
    ) ??
    readSubaddressingSupported(session.capabilities[id]) ??
    false
  )
}

/** Whether anyone may post in the mailbox: sub-addressing is on */
export function isSubaddressingAllowed(
  rights: Record<string, string[]> | undefined
): boolean {
  return rights?.[ANYONE]?.includes(POSTING_RIGHT) === true
}

/**
 * Whether `user` may change the rights of the mailbox (the `a` right): only
 * then does James show the entry of `anyone`, and accept a change to it
 */
export function mayAdministerRights(
  rights: Record<string, string[]> | undefined,
  user: string
): boolean {
  const key = user.toLowerCase()
  return Object.entries(rights ?? {}).some(
    ([name, granted]) =>
      name.toLowerCase() === key && granted.includes(ADMINISTER_RIGHT)
  )
}

/**
 * Whether a folder can take a sub-address: a personal folder that is not a
 * system one, or a folder of a team mailbox that is neither its root nor
 * one of its system folders. Never a Templates folder, at any depth: the
 * composer trusts its content as the user's own templates, so mail from
 * outside must not land there.
 */
export function isSubaddressable(
  mailbox: MailboxSummary,
  mailboxes: readonly MailboxSummary[]
): boolean {
  if (isPersonalMailbox(mailbox)) {
    return mailbox.role === null && !isTemplatesMailbox(mailbox)
  }
  return (
    isTeamFolder(mailbox) &&
    !isTeamSystemFolder(mailbox, mailboxes) &&
    !isTeamTemplates(mailbox)
  )
}

/** The rights of `anyone` with the posting right given or taken back */
export function anyoneRightsWith(
  rights: Record<string, string[]> | undefined,
  isAllowed: boolean
): string[] {
  const others = (rights?.[ANYONE] ?? []).filter(
    right => right !== POSTING_RIGHT
  )
  return isAllowed ? [...others, POSTING_RIGHT] : others
}

/**
 * The detail naming a folder in its sub-address: its path from the top,
 * by the names the server knows (not the translated ones of the system
 * folders), joined with dots; in a team mailbox, from under its root;
 * null when a folder of the path is not known
 */
export function subaddressDetail(
  mailboxes: readonly MailboxSummary[],
  mailboxId: string
): string | null {
  const byId = new Map(mailboxes.map(mailbox => [mailbox.id, mailbox]))
  if (!byId.has(mailboxId)) return null
  const path = [...findAncestorIds(mailboxes, mailboxId).reverse(), mailboxId]
  const folders: MailboxSummary[] = []
  for (const id of path) {
    const folder = byId.get(id)
    // An ancestor not known yet: no address rather than a wrong one
    if (folder === undefined) return null
    if (!isTeamRoot(folder)) folders.push(folder)
  }
  return folders.map(folder => folder.name).join(PATH_SEPARATOR)
}

/**
 * The address a folder's sub-address is built on: its team mailbox's, or
 * the user's own (`mailAddress`) for a personal folder
 */
export function subaddressingRecipient(
  mailbox: MailboxSummary,
  mailAddress: string
): string | null {
  return isPersonalMailbox(mailbox) ? mailAddress : teamMailboxAddress(mailbox)
}

/**
 * `local+detail@domain`, as tmail-flutter writes it (without its angle
 * brackets); null for an address without a local part or a domain, or an
 * empty detail
 */
export function subaddress(email: string, detail: string): string | null {
  const at = email.lastIndexOf('@')
  if (at <= 0 || at === email.length - 1 || detail === '') return null
  return `${email.slice(0, at)}+${detail}${email.slice(at)}`
}
