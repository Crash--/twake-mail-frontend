import { useCallback } from 'react'

import { createLocalPreference } from './localPreference'

/** Where the open email shows on a computer, from the email list */
export const READING_PANE_POSITIONS = ['none', 'right', 'below'] as const

export type ReadingPanePosition = (typeof READING_PANE_POSITIONS)[number]

/**
 * The "Reading pane" preference (Settings > Preferences, not in
 * tmail-flutter, as Gmail and Outlook): on a computer, the open email takes
 * the place of the list (`none`), or shows beside it (`right`) or under it
 * (`below`). Kept in this browser, under the key of the former "Split view"
 * switch, whose `true` is `right` and `false` is `none`.
 */
export const READING_PANE_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.splitView'

/** Nothing changes for a browser that never chose: the email replaces the list */
export const DEFAULT_READING_PANE_POSITION: ReadingPanePosition = 'none'

function isReadingPanePosition(value: string): value is ReadingPanePosition {
  return READING_PANE_POSITIONS.some(position => position === value)
}

function parseReadingPanePosition(raw: string | null): ReadingPanePosition {
  if (raw === 'true') return 'right'
  if (raw !== null && isReadingPanePosition(raw)) return raw
  return DEFAULT_READING_PANE_POSITION
}

export const readingPanePreference = createLocalPreference<ReadingPanePosition>(
  {
    key: READING_PANE_PREFERENCE_STORAGE_KEY,
    parse: parseReadingPanePosition,
    serialize: String
  }
)

export interface ReadingPanePreference {
  position: ReadingPanePosition
  setPosition: (position: ReadingPanePosition) => void
}

export function useReadingPanePreference(): ReadingPanePreference {
  const position = readingPanePreference.useValue()
  const setPosition = useCallback((value: ReadingPanePosition) => {
    readingPanePreference.write(value)
  }, [])
  return { position, setPosition }
}
