import {
  LIST_HEIGHT_PREFERENCE_STORAGE_KEY,
  listHeightPreference
} from './listHeightPreference'

function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    }
  }
}

describe('list height preference', () => {
  it('is 320 px by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(listHeightPreference.read(storage)).toBe(320)

    listHeightPreference.write(410, storage)
    expect(storage.getItem(LIST_HEIGHT_PREFERENCE_STORAGE_KEY)).toBe('410')
    expect(listHeightPreference.read(storage)).toBe(410)
  })

  it.each(['tall', '-20', '0', ''])(
    'falls back to 320 px on the stored value "%s"',
    raw => {
      const storage = makeStorage()
      storage.setItem(LIST_HEIGHT_PREFERENCE_STORAGE_KEY, raw)
      expect(listHeightPreference.read(storage)).toBe(320)
    }
  )
})
