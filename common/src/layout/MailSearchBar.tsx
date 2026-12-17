import type { ReactElement } from 'react'

import { AssistantBar } from '@common/features/assistant/AssistantBar'
import { useAssistantApiUrl } from '@common/features/assistant/useAssistantApiUrl'
import {
  EMPTY_SEARCH_FILTER,
  toSearchParams
} from '@common/features/search/searchFilter'
import { SearchField } from '@common/features/search/SearchField'
import { readSortOrder } from '@common/features/search/searchStorage'
import { useUrlSearchFilter } from '@common/features/search/useUrlSearchFilter'

/**
 * Search field of the top bar: it starts from the search on screen, and
 * starts over when another search is shown or the user leaves the results.
 * `compact`: the smaller field under the bar of phones and tablets; `bare`:
 * the white field in the bar of their search view. With an assistant (not in
 * that bar, which has no room for its button) a button before it swaps it
 * for the assistant.
 */
export function MailSearchBar({
  size = 'large'
}: {
  size?: 'large' | 'compact' | 'bare'
}): ReactElement {
  const assistantApiUrl = useAssistantApiUrl()
  const urlFilter = useUrlSearchFilter()
  const filter = urlFilter ?? { ...EMPTY_SEARCH_FILTER, sort: readSortOrder() }
  const key = urlFilter === null ? 'none' : toSearchParams(urlFilter).toString()
  const search = <SearchField key={key} initialFilter={filter} size={size} />
  return assistantApiUrl === null || size === 'bare' ? (
    search
  ) : (
    <AssistantBar apiUrl={assistantApiUrl}>{search}</AssistantBar>
  )
}
