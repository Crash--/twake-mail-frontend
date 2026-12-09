import {
  isSameDomain,
  readTrustedSenders,
  TRUSTED_SENDERS_STORAGE_KEY,
  trustedSendersStorageKey,
  trustSender
} from './trustedSenders'

function makeStorage(
  initial: Record<string, string> = {}
): Pick<Storage, 'getItem' | 'setItem'> {
  const items = new Map(Object.entries(initial))
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    }
  }
}

describe('trustedSenders', () => {
  it('remembers a trusted sender, whatever its case', () => {
    const storage = makeStorage()

    trustSender('account-a', ' Bob@Example.com ', storage)
    trustSender('account-a', 'alice@example.com', storage)

    expect(readTrustedSenders('account-a', storage)).toEqual(
      new Set(['bob@example.com', 'alice@example.com'])
    )
  })

  it('keeps the list of each account apart', () => {
    const storage = makeStorage()

    trustSender('account-a', 'bob@example.com', storage)

    expect(readTrustedSenders('account-b', storage)).toEqual(new Set())
  })

  it('ignores a broken stored value', () => {
    const storage = makeStorage({
      [trustedSendersStorageKey('account-a')]: '{not json'
    })

    expect(readTrustedSenders('account-a', storage)).toEqual(new Set())
  })

  it('ignores the unscoped list stored before the account scoping', () => {
    const storage = makeStorage({
      [TRUSTED_SENDERS_STORAGE_KEY]: JSON.stringify(['bob@example.com'])
    })

    expect(readTrustedSenders('account-a', storage)).toEqual(new Set())
  })

  it('works without storage', () => {
    expect(readTrustedSenders('account-a', null)).toEqual(new Set())
    expect(() => {
      trustSender('account-a', 'bob@example.com', null)
    }).not.toThrow()
  })
})

describe('isSameDomain', () => {
  it('trusts the addresses of the domain of the user, whatever the case', () => {
    expect(isSameDomain('Alice@Example.com', 'bob@example.com')).toBe(true)
    expect(isSameDomain('alice@other.org', 'bob@example.com')).toBe(false)
    expect(isSameDomain('no-domain', 'bob@example.com')).toBe(false)
  })
})
