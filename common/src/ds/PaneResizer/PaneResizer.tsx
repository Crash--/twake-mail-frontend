// Upstream to twake-ui: yes. Two panes side by side whose border the user
// drags (a list beside the item opened from it, a sidebar) is common to the
// Twake apps; twake-mui has no splitter.
import { Box } from '@linagora/twake-mui'
import {
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement
} from 'react'

/** Width the arrow keys add or remove, in px */
const KEYBOARD_STEP = 16

/**
 * Lies over the start of the pane after the border, without taking room:
 * an 8 px strip to grab that leaves the scroll bar of the pane before it
 * free, and a line over the border drawn only while it is hovered, dragged
 * or focused
 */
const RESIZER_SX = {
  position: 'relative',
  zIndex: 1,
  flexShrink: 0,
  width: 8,
  mr: '-8px',
  cursor: 'col-resize',
  touchAction: 'none',
  '--focus-ring-offset': '-2px',
  '&::after': {
    content: '""',
    position: 'absolute',
    insetBlock: 0,
    insetInlineStart: '-1px',
    width: 2,
    backgroundColor: 'primary.main',
    opacity: 0,
    pointerEvents: 'none'
  },
  '&:hover::after, &:active::after, &:focus-visible::after': { opacity: 1 }
} as const

export interface PaneResizerProps {
  /** Width of the resized pane, in px */
  value: number
  min: number
  max: number
  /** Width a double click gives back */
  defaultValue: number
  /** Accessible name, e.g. "Resize the email list" */
  label: string
  /** `id` of the resized pane */
  controls: string
  /** The width while the separator is dragged, null once a drag is cancelled */
  onChange: (value: number | null) => void
  /** The width once dragged, or set from the keyboard or a double click */
  onChangeCommitted: (value: number) => void
  'data-testid'?: string
}

/**
 * The separator between two panes side by side, resizing the one before it
 * (the window splitter pattern of the ARIA practices): dragged with the
 * pointer, moved with the arrows (Home and End for the bounds), set back to
 * its default width with a double click.
 */
export function PaneResizer({
  value,
  min,
  max,
  defaultValue,
  label,
  controls,
  onChange,
  onChangeCommitted,
  'data-testid': testId
}: PaneResizerProps): ReactElement {
  const dragRef = useRef<{
    pointerId: number
    x: number
    value: number
    hasMoved: boolean
  }>(null)
  const clamp = (width: number): number =>
    Math.round(Math.min(max, Math.max(min, width)))
  const widthAt = (clientX: number): number => {
    const drag = dragRef.current
    return drag === null ? value : clamp(drag.value + clientX - drag.x)
  }

  const handlePointerDown = (event: PointerEvent<HTMLElement>): void => {
    if (event.button !== 0) return
    // No text selection while dragging
    event.preventDefault()
    // Keeps the pointer events while it goes over the email frame
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      value,
      hasMoved: false
    }
  }

  const isDragging = (event: PointerEvent<HTMLElement>): boolean =>
    dragRef.current !== null && dragRef.current.pointerId === event.pointerId

  const handlePointerMove = (event: PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current
    if (drag === null || !isDragging(event) || event.clientX === drag.x) {
      return
    }
    drag.hasMoved = true
    onChange(widthAt(event.clientX))
  }

  // A click without a move keeps the width: on a narrow window, the shown
  // one may be smaller than the one kept
  const handlePointerUp = (event: PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current
    if (drag === null || !isDragging(event)) return
    const width = widthAt(event.clientX)
    dragRef.current = null
    if (drag.hasMoved) onChangeCommitted(width)
  }

  const handlePointerCancel = (event: PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current
    if (drag === null || !isDragging(event)) return
    dragRef.current = null
    if (drag.hasMoved) onChange(null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const widths: Partial<Record<string, number>> = {
      ArrowLeft: value - KEYBOARD_STEP,
      ArrowRight: value + KEYBOARD_STEP,
      Home: min,
      End: max
    }
    const width = widths[event.key]
    if (width === undefined) return
    event.preventDefault()
    onChangeCommitted(clamp(width))
  }

  const handleDoubleClick = (): void => {
    onChangeCommitted(defaultValue)
  }

  return (
    <Box
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-controls={controls}
      data-testid={testId}
      sx={RESIZER_SX}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      onDoubleClick={handleDoubleClick}
    />
  )
}
