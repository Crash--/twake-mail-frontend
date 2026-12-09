import { allowsRemoteContent } from './remoteContentPolicy'
import {
  clearTrustedSenders,
  isTrustedSender,
  readTrustedSenders,
  TRUSTED_SENDERS_STORAGE_KEY,
  trustSender
} from './trustedSenders'

const ASKING = {
  isAlwaysShown: false,
  isConsented: false,
  isTrustedSender: false,
  senderEmail: 'news@newsletter.example.org',
  userEmail: 'alice@example.com'
}

const SENDER = 'news@newsletter.example.org'

type AccountStorage = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>

function makeStorage(initial: Record<string, string> = {}): AccountStorage {
  const items = new Map(Object.entries(initial))
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
    removeItem: key => {
      items.delete(key)
    },
    key: index => [...items.keys()][index] ?? null,
    get length(): number {
      return items.size
    }
  }
}

describe('allowsRemoteContent', () => {
  it('asks for an outside sender the user did not trust', () => {
    expect(allowsRemoteContent(ASKING)).toBe(false)
  })

  it('shows it when the user wants it for every email', () => {
    expect(allowsRemoteContent({ ...ASKING, isAlwaysShown: true })).toBe(true)
  })

  it('shows it when the user showed it for this email', () => {
    expect(allowsRemoteContent({ ...ASKING, isConsented: true })).toBe(true)
  })

  it('shows it for a trusted sender', () => {
    expect(allowsRemoteContent({ ...ASKING, isTrustedSender: true })).toBe(true)
  })

  it('shows it for a sender of the domain of the user, whatever the case', () => {
    expect(
      allowsRemoteContent({ ...ASKING, senderEmail: 'Bob@Example.COM' })
    ).toBe(true)
    expect(
      allowsRemoteContent({ ...ASKING, senderEmail: 'bob@sub.example.com' })
    ).toBe(false)
  })

  it('asks for an email without a sender', () => {
    expect(allowsRemoteContent({ ...ASKING, senderEmail: null })).toBe(false)
    expect(
      allowsRemoteContent({ ...ASKING, senderEmail: null, isAlwaysShown: true })
    ).toBe(true)
  })
})

describe('the trusted senders, per account', () => {
  it('does not follow the sender one account trusted into another', () => {
    const storage = makeStorage()

    trustSender('account-a', SENDER, storage)

    expect(isTrustedSender('account-a', SENDER, storage)).toBe(true)
    expect(isTrustedSender('account-b', SENDER, storage)).toBe(false)
  })

  it('ignores the list stored before the list was scoped by account', () => {
    const storage = makeStorage({
      [TRUSTED_SENDERS_STORAGE_KEY]: JSON.stringify([SENDER])
    })

    expect(isTrustedSender('account-a', SENDER, storage)).toBe(false)
  })

  it('forgets every account at sign-out, before the next one signs in', () => {
    const storage = makeStorage()
    trustSender('account-a', SENDER, storage)

    clearTrustedSenders(storage)

    expect(readTrustedSenders('account-a', storage)).toEqual(new Set())
    expect(isTrustedSender('account-b', SENDER, storage)).toBe(false)
  })
})
