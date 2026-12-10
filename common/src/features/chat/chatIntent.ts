/**
 * "Discuss in Chat": a cozy-stack intent (`SHARE io.cozy.mails`) shown with
 * cozy-interapp by Twake Chat, which asks where to post the email and gives
 * back the message it posted.
 */

/** Slug of Twake Chat on the Workplace (`chatng`; `chat` is another app) */
export const CHAT_SLUG = 'chatng'

/** Longest excerpt of the text of an email sent to Chat */
export const EXCERPT_MAX_LENGTH = 500

/** What Chat is sent about the email (its `SHARE io.cozy.mails` data) */
export interface MailShare {
  subject: string
  from: { name?: string; email: string }
  /** ISO 8601 */
  date: string
  excerpt: string
  /** Where the email opens in this app */
  mailUrl: string
}

/**
 * The start of `text`, in one line of at most `EXCERPT_MAX_LENGTH`
 * characters: cut between two words and closed by `…` when it is longer
 */
export function excerptOf(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= EXCERPT_MAX_LENGTH) return flat
  const head = flat.slice(0, EXCERPT_MAX_LENGTH - 1)
  const cut = head.lastIndexOf(' ')
  return `${cut > 0 ? head.slice(0, cut) : head}…`
}

/**
 * The link to open the shared message in Chat, from what the intent ends
 * with: an https URL (http on a local machine), or null
 */
export function readChatUrl(document: unknown): string | null {
  const url =
    typeof document === 'object' && document !== null
      ? (document as { url?: unknown }).url
      : null
  if (typeof url !== 'string') return null
  try {
    const { protocol, hostname, href } = new URL(url)
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1'
    return protocol === 'https:' || (protocol === 'http:' && isLocal)
      ? href
      : null
  } catch {
    return null
  }
}
