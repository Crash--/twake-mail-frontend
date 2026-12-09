import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'

import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'

import type { ListFilter, ListFilterOption } from './listFilter'

interface FilterState {
  /** The list the filter was picked in: another list starts unfiltered */
  scope: string
  filter: ListFilter
}

interface ListFilterApi {
  /** Over the bar of the mail below the desktop size: the selection bar */
  selectionSlot: HTMLElement | null
  setSelectionSlot: (element: HTMLElement | null) => void
  /** Emails are selected in the list: "New message" makes way */
  isSelecting: boolean
  setSelecting: (isSelecting: boolean) => void
  /** The filter applied to the list on screen, `all` when none is */
  shownFilter: ListFilter
  setShownFilter: (filter: ListFilter) => void
  state: FilterState | null
  select: (scope: string, option: ListFilterOption) => void
  clear: () => void
}

const ListFilterContext = createContext<ListFilterApi | null>(null)

const OPTION_LABELS = {
  attachments: 'thread.toolbar.filters.attachments',
  unread: 'thread.toolbar.filters.unread',
  starred: 'thread.toolbar.filters.starred'
} as const satisfies Record<ListFilterOption, string>

/** The key of the label of a filter: the menu entry and the toast name it */
export function listFilterLabelKey(
  option: ListFilterOption
): (typeof OPTION_LABELS)[ListFilterOption] {
  return OPTION_LABELS[option]
}

export interface ListFilterProviderProps {
  children: ReactNode
}

/**
 * The filter of the email list on screen (tmail-flutter's
 * `filterMessageOption` of the dashboard): one at a time for the session,
 * dropped when another list is shown. Picking the active one clears it; a
 * toast says which filter is on.
 */
export function ListFilterProvider({
  children
}: ListFilterProviderProps): ReactElement {
  const { t } = useI18n()
  const { notify } = useNotify()
  const [state, setState] = useState<FilterState | null>(null)
  const [selectionSlot, setSelectionSlot] = useState<HTMLElement | null>(null)
  const [isSelecting, setSelecting] = useState(false)
  const [shownFilter, setShownFilter] = useState<ListFilter>('all')

  const clear = useCallback((): void => {
    setState(null)
    notify({ message: t('thread.toolbar.filterOff'), severity: 'info' })
  }, [notify, t])

  const select = useCallback(
    (scope: string, option: ListFilterOption): void => {
      if (state?.scope === scope && state.filter === option) {
        clear()
        return
      }
      setState({ scope, filter: option })
      notify({
        message: t('thread.toolbar.filterOn', {
          name: t(listFilterLabelKey(option))
        }),
        severity: 'info'
      })
    },
    [state, clear, notify, t]
  )

  const api = useMemo(
    () => ({
      state,
      select,
      clear,
      selectionSlot,
      setSelectionSlot,
      isSelecting,
      setSelecting,
      shownFilter,
      setShownFilter
    }),
    [state, select, clear, selectionSlot, isSelecting, shownFilter]
  )
  return (
    <ListFilterContext.Provider value={api}>
      {children}
    </ListFilterContext.Provider>
  )
}

export interface ListFilterControl {
  filter: ListFilter
  select: (option: ListFilterOption) => void
  clear: () => void
}

const NO_FILTER: ListFilterApi = {
  selectionSlot: null,
  setSelectionSlot: () => undefined,
  isSelecting: false,
  setSelecting: () => undefined,
  shownFilter: 'all',
  setShownFilter: () => undefined,
  state: null,
  select: () => undefined,
  clear: () => undefined
}

/** The filter of the list `scope` (a folder, a label…), `all` if none */
export function useListFilter(scope: string | null): ListFilterControl {
  const api = useContext(ListFilterContext) ?? NO_FILTER
  const filter: ListFilter =
    scope !== null && api.state?.scope === scope ? api.state.filter : 'all'
  return useMemo(
    () => ({
      filter,
      select: option => {
        if (scope !== null) api.select(scope, option)
      },
      clear: api.clear
    }),
    [filter, scope, api]
  )
}

/** Where the selection bar goes, over the bar of the mail (not on desktops) */
export function useSelectionBarSlot(): HTMLElement | null {
  return (useContext(ListFilterContext) ?? NO_FILTER).selectionSlot
}

/** Gives the bar of the mail as the place of the selection bar */
export function useSelectionBarSlotRef(): (
  element: HTMLElement | null
) => void {
  return (useContext(ListFilterContext) ?? NO_FILTER).setSelectionSlot
}

/** Emails are selected in the list shown */
export function useIsSelectingEmails(): boolean {
  return (useContext(ListFilterContext) ?? NO_FILTER).isSelecting
}

/** Tells the frame whether emails are selected in the list */
export function useReportSelecting(isSelecting: boolean): void {
  const { setSelecting } = useContext(ListFilterContext) ?? NO_FILTER
  useEffect(() => {
    setSelecting(isSelecting)
    return () => {
      setSelecting(false)
    }
  }, [isSelecting, setSelecting])
}

/** The filter applied to the list on screen, `all` when none is */
export function useShownListFilter(): ListFilter {
  return (useContext(ListFilterContext) ?? NO_FILTER).shownFilter
}

/**
 * Tells the frame which filter the list applies: the search starts from it
 */
export function useReportListFilter(filter: ListFilter): void {
  const { setShownFilter } = useContext(ListFilterContext) ?? NO_FILTER
  useEffect(() => {
    setShownFilter(filter)
    return () => {
      setShownFilter('all')
    }
  }, [filter, setShownFilter])
}
