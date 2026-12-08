import { SPLIT_LIST_WIDTH } from '@/ds/ListDetailLayout/SplitListPane'

import { createLocalPreference } from './localPreference'

/**
 * Width of the email list beside the open email (large tablets, and
 * desktops with the split view), set by dragging the separator between
 * them; 375 px until the user does. Kept in this browser.
 */
export const LIST_WIDTH_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.listWidth'

function parseListWidth(raw: string | null): number {
  const width = Number(raw ?? Number.NaN)
  return Number.isFinite(width) && width > 0
    ? Math.round(width)
    : SPLIT_LIST_WIDTH
}

export const listWidthPreference = createLocalPreference<number>({
  key: LIST_WIDTH_PREFERENCE_STORAGE_KEY,
  parse: parseListWidth,
  serialize: String
})
