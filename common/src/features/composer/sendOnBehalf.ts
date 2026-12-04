/**
 * Whether the user, delegate of a mailbox whose owner lets them send as
 * them, chose to send on their behalf instead (`Sender`): kept in the
 * browser, per user and owner, for the next messages
 */
const STORAGE_PREFIX = 'twake-mail:send-on-behalf'

function storageKey(user: string, owner: string): string {
  return `${STORAGE_PREFIX}:${user.toLowerCase()}:${owner.toLowerCase()}`
}

export function readSendOnBehalf(user: string, owner: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(user, owner)) === 'true'
  } catch {
    return false
  }
}

export function rememberSendOnBehalf(
  user: string,
  owner: string,
  isOnBehalf: boolean
): void {
  try {
    if (isOnBehalf) {
      window.localStorage.setItem(storageKey(user, owner), 'true')
    } else {
      window.localStorage.removeItem(storageKey(user, owner))
    }
  } catch {
    // Storage full or refused: the choice lives for this composer only
  }
}
