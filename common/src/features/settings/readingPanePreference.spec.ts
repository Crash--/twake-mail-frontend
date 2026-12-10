import {
  READING_PANE_PREFERENCE_STORAGE_KEY,
  readingPanePreference
} from './readingPanePreference'

function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    }
  }
}

describe('reading pane preference', () => {
  it('has no reading pane by default, and reads what it stored', () => {
    const storage = makeStorage()
    expect(readingPanePreference.read(storage)).toBe('none')

    readingPanePreference.write('below', storage)
    expect(storage.getItem(READING_PANE_PREFERENCE_STORAGE_KEY)).toBe('below')
    expect(readingPanePreference.read(storage)).toBe('below')

    readingPanePreference.write('right', storage)
    expect(readingPanePreference.read(storage)).toBe('right')
  })

  it.each([
    ['true', 'right'],
    ['false', 'none']
  ])('keeps the choice of the former switch, %s', (raw, position) => {
    const storage = makeStorage()
    storage.setItem(READING_PANE_PREFERENCE_STORAGE_KEY, raw)
    expect(readingPanePreference.read(storage)).toBe(position)
  })

  it('has no reading pane on an unknown value', () => {
    const storage = makeStorage()
    storage.setItem(READING_PANE_PREFERENCE_STORAGE_KEY, 'left')
    expect(readingPanePreference.read(storage)).toBe('none')
  })
})
