import {
  LIST_WIDTH_PREFERENCE_STORAGE_KEY,
  listWidthPreference
} from './listWidthPreference'

function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    }
  }
}

describe('list width preference', () => {
  it('is 375 px by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(listWidthPreference.read(storage)).toBe(375)

    listWidthPreference.write(512, storage)
    expect(storage.getItem(LIST_WIDTH_PREFERENCE_STORAGE_KEY)).toBe('512')
    expect(listWidthPreference.read(storage)).toBe(512)
  })

  it.each(['wide', '-20', '0', ''])(
    'falls back to 375 px on the stored value "%s"',
    raw => {
      const storage = makeStorage()
      storage.setItem(LIST_WIDTH_PREFERENCE_STORAGE_KEY, raw)
      expect(listWidthPreference.read(storage)).toBe(375)
    }
  )
})
