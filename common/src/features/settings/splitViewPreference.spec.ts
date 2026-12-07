import {
  SPLIT_LIST_WIDTH_PREFERENCE_STORAGE_KEY,
  SPLIT_VIEW_PREFERENCE_STORAGE_KEY,
  splitListWidthPreference,
  splitViewPreference
} from './splitViewPreference'

function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    }
  }
}

describe('split view preference', () => {
  it('is off by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(splitViewPreference.read(storage)).toBe(false)

    splitViewPreference.write(true, storage)
    expect(storage.getItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY)).toBe('true')
    expect(splitViewPreference.read(storage)).toBe(true)

    splitViewPreference.write(false, storage)
    expect(splitViewPreference.read(storage)).toBe(false)
  })

  it('stays off on an unknown value', () => {
    const storage = makeStorage()
    storage.setItem(SPLIT_VIEW_PREFERENCE_STORAGE_KEY, 'yes')
    expect(splitViewPreference.read(storage)).toBe(false)
  })
})

describe('width of the list beside the open email', () => {
  it('is 375 px by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(splitListWidthPreference.read(storage)).toBe(375)

    splitListWidthPreference.write(480, storage)
    expect(storage.getItem(SPLIT_LIST_WIDTH_PREFERENCE_STORAGE_KEY)).toBe('480')
    expect(splitListWidthPreference.read(storage)).toBe(480)
  })

  it.each([
    ['wide', 375],
    ['', 375],
    ['120', 300],
    ['2000', 640]
  ])('reads "%s" as %i px', (raw, width) => {
    const storage = makeStorage()
    storage.setItem(SPLIT_LIST_WIDTH_PREFERENCE_STORAGE_KEY, raw)
    expect(splitListWidthPreference.read(storage)).toBe(width)
  })
})
