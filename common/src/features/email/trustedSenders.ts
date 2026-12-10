import { useCallback, useSyncExternalStore } from 'react'

/**
 * Senders whose remote content (images, backgrounds, fonts) the user chose
 * to always show, kept in this browser for one account: the choice is the
 * user's, about its correspondents, so it never leaves the account it was
 * made in, and it is forgotten when the session ends. The list stored
 * before the account scoping, under the key alone, is never read again (it
 * cannot be given to an account without handing it to the others).
 *
 * TODO: keep them in the Linagora JMAP settings (`Settings/set`), so that
 * they follow the user on every device.
 */
export const TRUSTED_SENDERS_STORAGE_KEY = 'twake-mail.remote-content.senders'

/** The list of an account, under its JMAP account id, as `searchStorage` */
export function trustedSendersStorageKey(accountId: string): string {
  return `${TRUSTED_SENDERS_STORAGE_KEY}.${accountId}`
}

type SenderStorage = Pick<Storage, 'getItem' | 'setItem'>

const listeners = new Set<() => void>()
/**
 * Last value read of each account, so that the snapshot stays stable
 * between renders while another account reads its own list
 */
const cache = new Map<
  string,
  { raw: string | null; senders: ReadonlySet<string> }
>()

function normalize(email: string): string {
  return email.trim().toLowerCase()
}

function getStorage(): SenderStorage | null {
  try {
    return window.localStorage
  } catch {
    // Storage disabled by the browser settings
    return null
  }
}

/** The trusted senders of an account, lower-cased */
export function readTrustedSenders(
  accountId: string,
  storage: SenderStorage | null = getStorage()
): ReadonlySet<string> {
  const key = trustedSendersStorageKey(accountId)
  const raw = storage?.getItem(key) ?? null
  const cached = cache.get(key)
  if (cached?.raw === raw) return cached.senders
  let senders = new Set<string>()
  try {
    const parsed: unknown = raw === null ? [] : JSON.parse(raw)
    if (Array.isArray(parsed)) {
      senders = new Set(
        parsed.filter(item => typeof item === 'string').map(normalize)
      )
    }
  } catch {
    // A broken value is as good as none
  }
  cache.set(key, { raw, senders })
  return senders
}

/** Always shows the remote content of `email` from now on, in this account */
export function trustSender(
  accountId: string,
  email: string,
  storage: SenderStorage | null = getStorage()
): void {
  const senders = new Set(readTrustedSenders(accountId, storage))
  senders.add(normalize(email))
  try {
    storage?.setItem(
      trustedSendersStorageKey(accountId),
      JSON.stringify([...senders])
    )
  } catch (error: unknown) {
    console.warn('[email] Cannot remember the trusted sender', error)
  }
  listeners.forEach(listener => {
    listener()
  })
}

function subscribe(accountId: string, listener: () => void): () => void {
  listeners.add(listener)
  const key = trustedSendersStorageKey(accountId)
  // Another tab trusted a sender in this account, or forgot them all
  const handleStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === key) listener()
  }
  window.addEventListener('storage', handleStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', handleStorage)
  }
}

/** Whether the remote content of `email` is always shown, outside React */
export function isTrustedSender(
  accountId: string,
  email: string,
  storage: SenderStorage | null = getStorage()
): boolean {
  return readTrustedSenders(accountId, storage).has(normalize(email))
}

export interface TrustedSender {
  isTrusted: boolean
  /** Always shows the remote content of this sender */
  trust: () => void
}

/** Whether the remote content of `email` is always shown */
export function useTrustedSender(
  accountId: string,
  email: string | null
): TrustedSender {
  const subscribeToAccount = useCallback(
    (listener: () => void) => subscribe(accountId, listener),
    [accountId]
  )
  const senders = useSyncExternalStore(subscribeToAccount, () =>
    readTrustedSenders(accountId)
  )
  const trust = useCallback(() => {
    if (email !== null) trustSender(accountId, email)
  }, [accountId, email])
  return {
    isTrusted: email !== null && senders.has(normalize(email)),
    trust
  }
}

type ClearableStorage = Pick<Storage, 'key' | 'length' | 'removeItem'>

function getClearableStorage(): ClearableStorage | null {
  try {
    return window.localStorage
  } catch {
    // Storage disabled by the browser settings
    return null
  }
}

function isTrustedSendersKey(key: string | null): key is string {
  return (
    key === TRUSTED_SENDERS_STORAGE_KEY ||
    (key?.startsWith(`${TRUSTED_SENDERS_STORAGE_KEY}.`) ?? false)
  )
}

/**
 * Forgets the trusted senders of every account, when the session ends:
 * they are the user's choice about its correspondents, not a preference of
 * the device like the theme or the sort order. The unscoped list stored
 * before the account scoping goes too, so that it cannot be read back.
 */
export function clearTrustedSenders(
  storage: ClearableStorage | null = getClearableStorage()
): void {
  if (!storage) return
  try {
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (isTrustedSendersKey(key)) keys.push(key)
    }
    keys.forEach(key => storage.removeItem(key))
    cache.clear()
  } catch (error: unknown) {
    console.warn('[email] Cannot forget the trusted senders', error)
  }
  listeners.forEach(listener => {
    listener()
  })
}

function domainOf(address: string): string | null {
  const at = address.lastIndexOf('@')
  return at === -1 ? null : normalize(address.slice(at + 1))
}

/**
 * Whether two addresses share their domain: the remote content of a sender
 * of the domain of the user shows without asking (for now: the From of an
 * email can be forged)
 */
export function isSameDomain(sender: string, user: string): boolean {
  const domain = domainOf(sender)
  return domain !== null && domain !== '' && domain === domainOf(user)
}
