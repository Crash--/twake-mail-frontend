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

/** Height of the list above an open item */
export const SPLIT_LIST_HEIGHT = 320
/** Shortest list the user can make above an open item */
export const MIN_SPLIT_LIST_HEIGHT = 160
/** Shortest item pane the list leaves under it */
export const MIN_SPLIT_ITEM_HEIGHT = 240
/** Tallest list while the room is not measured yet */
const UNMEASURED_MAX_LIST_HEIGHT = 600

/** Where the open item is, from the list: beside it or below it */
export type SplitPosition = 'beside' | 'below'

const FIXED_LIST_PANE_SX = {
  width: SPLIT_LIST_WIDTH,
  borderRight: 1,
  borderColor: 'divider'
} as const

const FIXED_LIST_ABOVE_PANE_SX = {
  height: SPLIT_LIST_HEIGHT,
  borderBottom: 1,
  borderColor: 'divider'
} as const

export interface ListResizing {
  /** Width of the list the user chose, in pixels */
  width: number
  /** Height of the list above the item the user chose, in pixels */
  height?: number
  /** Accessible name of the separator, e.g. "Resize the email list" */
  label: string
  /** The width the user settled on, to remember */
  onResize: (width: number) => void
  /** The height the user settled on, to remember */
  onResizeHeight?: (height: number) => void
}

/** Widest list leaving `MIN_SPLIT_ITEM_WIDTH` to the item in `roomWidth` */
export function maxSplitListWidth(roomWidth: number): number {
  if (roomWidth <= 0) return UNMEASURED_MAX_LIST_WIDTH
  return Math.max(MIN_SPLIT_LIST_WIDTH, roomWidth - MIN_SPLIT_ITEM_WIDTH)
}

/** Tallest list leaving `MIN_SPLIT_ITEM_HEIGHT` to the item in `roomHeight` */
export function maxSplitListHeight(roomHeight: number): number {
  if (roomHeight <= 0) return UNMEASURED_MAX_LIST_HEIGHT
  return Math.max(MIN_SPLIT_LIST_HEIGHT, roomHeight - MIN_SPLIT_ITEM_HEIGHT)
}

function clampSize(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * The list pane beside an open item (`beside`): `SPLIT_LIST_WIDTH` wide, or
 * as wide as the user chose with the separator after it under
 * `ResizableList`. Above the item (`below`): `SPLIT_LIST_HEIGHT` tall, or as
 * tall as the user chose with the separator under it.
 */
export function SplitListPane({
  position,
  resizing,
  roomWidth,
  roomHeight,
  onFocus,
  children
}: {
  position: SplitPosition
  resizing: ListResizing | null
  roomWidth: number
  roomHeight: number
  onFocus: (event: FocusEvent<HTMLElement>) => void
  children: ReactNode
}): ReactElement {
  const [dragSize, setDragSize] = useState<number | null>(null)
  const className = 'u-flex u-flex-column u-flex-shrink-0'
  const isBelow = position === 'below'
  const fixedSx = isBelow ? FIXED_LIST_ABOVE_PANE_SX : FIXED_LIST_PANE_SX
  const paneClassName = isBelow ? className : `${className} u-h-100`
  if (resizing === null) {
    return (
      <Box className={paneClassName} sx={fixedSx} onFocus={onFocus}>
        {children}
      </Box>
    )
  }
  const min = isBelow ? MIN_SPLIT_LIST_HEIGHT : MIN_SPLIT_LIST_WIDTH
  const max = isBelow
    ? maxSplitListHeight(roomHeight)
    : maxSplitListWidth(roomWidth)
  const chosen = isBelow
    ? (resizing.height ?? SPLIT_LIST_HEIGHT)
    : resizing.width
  const size = clampSize(dragSize ?? chosen, min, max)
  const handleCommit = (next: number): void => {
    setDragSize(null)
    if (isBelow) resizing.onResizeHeight?.(next)
    else resizing.onResize(next)
  }
  return (
    <>
      <Box
        className={paneClassName}
        sx={isBelow ? { height: size } : { width: size }}
        onFocus={onFocus}
      >
        {children}
      </Box>
      <PaneSeparator
        label={resizing.label}
        value={size}
        min={min}
        max={max}
        orientation={isBelow ? 'horizontal' : 'vertical'}
        onChange={setDragSize}
        onChangeCommitted={handleCommit}
        data-testid="list-pane-separator"
      />
    </>
  )
}
