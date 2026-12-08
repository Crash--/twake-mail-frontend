// Upstream to twake-ui: yes, with `ListDetailLayout`.
import { Box } from '@linagora/twake-mui'
import {
  useState,
  type FocusEvent,
  type ReactElement,
  type ReactNode
} from 'react'

import { PaneSeparator } from '@/ds/PaneSeparator/PaneSeparator'

/** Width of the list beside an open item (tmail-flutter tablet layout) */
export const SPLIT_LIST_WIDTH = 375

/** Narrowest list the user can make beside an open item */
export const MIN_SPLIT_LIST_WIDTH = 280
/** Narrowest item pane the list leaves beside it */
export const MIN_SPLIT_ITEM_WIDTH = 400
/** Widest list while the room is not measured yet */
const UNMEASURED_MAX_LIST_WIDTH = 800

const FIXED_LIST_PANE_SX = {
  width: SPLIT_LIST_WIDTH,
  borderRight: 1,
  borderColor: 'divider'
} as const

export interface ListResizing {
  /** Width of the list the user chose, in pixels */
  width: number
  /** Accessible name of the separator, e.g. "Resize the email list" */
  label: string
  /** The width the user settled on, to remember */
  onResize: (width: number) => void
}

/** Widest list leaving `MIN_SPLIT_ITEM_WIDTH` to the item in `roomWidth` */
export function maxSplitListWidth(roomWidth: number): number {
  if (roomWidth <= 0) return UNMEASURED_MAX_LIST_WIDTH
  return Math.max(MIN_SPLIT_LIST_WIDTH, roomWidth - MIN_SPLIT_ITEM_WIDTH)
}

/**
 * The list pane beside an open item: `SPLIT_LIST_WIDTH` wide, or as wide as
 * the user chose with the separator after it under `ResizableList`
 */
export function SplitListPane({
  resizing,
  roomWidth,
  onFocus,
  children
}: {
  resizing: ListResizing | null
  roomWidth: number
  onFocus: (event: FocusEvent<HTMLElement>) => void
  children: ReactNode
}): ReactElement {
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  const className = 'u-flex u-flex-column u-flex-shrink-0 u-h-100'
  if (resizing === null) {
    return (
      <Box className={className} sx={FIXED_LIST_PANE_SX} onFocus={onFocus}>
        {children}
      </Box>
    )
  }
  const max = maxSplitListWidth(roomWidth)
  const width = Math.min(
    Math.max(dragWidth ?? resizing.width, MIN_SPLIT_LIST_WIDTH),
    max
  )
  const handleCommit = (next: number): void => {
    setDragWidth(null)
    resizing.onResize(next)
  }
  return (
    <>
      <Box className={className} sx={{ width }} onFocus={onFocus}>
        {children}
      </Box>
      <PaneSeparator
        label={resizing.label}
        value={width}
        min={MIN_SPLIT_LIST_WIDTH}
        max={max}
        onChange={setDragWidth}
        onChangeCommitted={handleCommit}
        data-testid="list-pane-separator"
      />
    </>
  )
}
