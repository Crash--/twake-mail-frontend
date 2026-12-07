import { useCallback } from 'react'

import {
  SPLIT_LIST_MAX_WIDTH,
  SPLIT_LIST_MIN_WIDTH,
  SPLIT_LIST_WIDTH
} from '@/ds/ListDetailLayout/ListDetailLayout'

import { createLocalPreference } from './localPreference'

/**
 * The "Split view" preference (Settings > Preferences, not in
 * tmail-flutter): on a computer, the email list stays beside the open
 * email, as on a large tablet, instead of the email replacing it. Off by
 * default, kept in this browser.
 */
export const SPLIT_VIEW_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.splitView'

export const splitViewPreference = createLocalPreference<boolean>({
  key: SPLIT_VIEW_PREFERENCE_STORAGE_KEY,
  parse: raw => raw === 'true',
  serialize: String
})

/**
 * Width of the email list beside the open email on a computer, in px, as
 * the user dragged it; kept in this browser
 */
export const SPLIT_LIST_WIDTH_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.splitListWidth'

export const splitListWidthPreference = createLocalPreference<number>({
  key: SPLIT_LIST_WIDTH_PREFERENCE_STORAGE_KEY,
  parse: raw => {
    const width = Number.parseFloat(raw ?? '')
    return Number.isFinite(width)
      ? Math.min(SPLIT_LIST_MAX_WIDTH, Math.max(SPLIT_LIST_MIN_WIDTH, width))
      : SPLIT_LIST_WIDTH
  },
  serialize: String
})

export interface SplitViewPreference {
  isEnabled: boolean
  setEnabled: (isEnabled: boolean) => void
}

export function useSplitViewPreference(): SplitViewPreference {
  const isEnabled = splitViewPreference.useValue()
  const setEnabled = useCallback((value: boolean) => {
    splitViewPreference.write(value)
  }, [])
  return { isEnabled, setEnabled }
}
