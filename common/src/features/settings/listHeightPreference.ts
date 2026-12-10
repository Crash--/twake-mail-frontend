import { SPLIT_LIST_HEIGHT } from '@/ds/ListDetailLayout/SplitListPane'

import { createLocalPreference } from './localPreference'

/**
 * Height of the email list above the open email (desktops with the reading
 * pane below the list), set by dragging the separator between them; 320 px
 * until the user does. Kept in this browser.
 */
export const LIST_HEIGHT_PREFERENCE_STORAGE_KEY =
  'twake-mail.preferences.listHeight'

function parseListHeight(raw: string | null): number {
  const height = Number(raw ?? Number.NaN)
  return Number.isFinite(height) && height > 0
    ? Math.round(height)
    : SPLIT_LIST_HEIGHT
}

export const listHeightPreference = createLocalPreference<number>({
  key: LIST_HEIGHT_PREFERENCE_STORAGE_KEY,
  parse: parseListHeight,
  serialize: String
})
