import type { ReactElement } from 'react'

import {
  EMPTY_SEARCH_FILTER,
  toSearchParams,
  withShownListFilter
} from '@common/features/search/searchFilter'
import { SearchField } from '@common/features/search/SearchField'
import { readSortOrder } from '@common/features/search/searchStorage'
import { useUrlSearchFilter } from '@common/features/search/useUrlSearchFilter'
import { useShownListFilter } from '@common/features/thread/ListFilterProvider'

/**
 * Search field of the top bar: it starts from the search on screen, and
 * starts over when another search is shown or the user leaves the results.
 * Outside the results, it starts from the filter of the list on screen.
 * `compact`: the smaller field under the bar of phones and tablets; `bare`:
 * the white field in the bar of their search view.
 */
export function MailSearchBar({
  size = 'large'
}: {
  size?: 'large' | 'compact' | 'bare'
}): ReactElement {
  const urlFilter = useUrlSearchFilter()
  const listFilter = useShownListFilter()
  const filter =
    urlFilter ??
    withShownListFilter(
      { ...EMPTY_SEARCH_FILTER, sort: readSortOrder() },
      listFilter
    )
  const key =
    urlFilter === null
      ? `list:${listFilter}`
      : toSearchParams(urlFilter).toString()
  return <SearchField key={key} initialFilter={filter} size={size} />
}
