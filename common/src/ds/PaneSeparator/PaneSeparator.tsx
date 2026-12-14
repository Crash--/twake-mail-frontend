// Upstream to twake-ui: yes. A splitter the user drags (or moves with the
// arrow keys) to share the room between two panes is the APG "window
// splitter" pattern, which any Twake app with side-by-side panes needs;
// twake-mui has none.
import { Box } from '@linagora/twake-mui'
import type { SxProps, Theme } from '@linagora/twake-mui'
import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement
} from 'react'

/** Pixels an arrow key moves the separator by */
const KEY_STEP = 16
/** Pixels an arrow key moves it by with Shift held */
const LARGE_KEY_STEP = 64

const SEPARATOR_SX: SxProps<Theme> = (theme: Theme) => ({
  position: 'relative',
  flexShrink: 0,
  // A 9 px wide handle starting on the 1 px line and lying over the edge of
  // the second pane only: the scrollbar of the first one stays clickable
  width: 9,
  marginInlineEnd: '-8px',
  zIndex: 1,
  cursor: 'col-resize',
  touchAction: 'none',
  '&::before': {
    content: '""',
    position: 'absolute',
    insetBlock: 0,
    insetInlineStart: 0,
    width: '1px',
    backgroundColor: theme.vars.palette.divider
  },
  '&:hover::before, &[data-dragging="true"]::before': {
    width: '3px',
    backgroundColor: theme.vars.palette.primary.main
  }
})

export interface PaneSeparatorProps {
  /** What the separator resizes, e.g. "Resize the email list" */
  label: string
  /** Width of the pane before the separator, in pixels */
  value: number
  min: number
  max: number
  /** Each move, while the separator is dragged or moved with the keyboard */
  onChange: (value: number) => void
  /** The width the user settled on: end of a drag, each key press */
  onChangeCommitted: (value: number) => void
  'data-testid'?: string
}

function clamp(value: number, min: number, max: number): number {
  return Math.round(Math.min(Math.max(value, min), max))
}

function keyTarget(
  event: KeyboardEvent<HTMLElement>,
  value: number,
  min: number,
  max: number
): number | null {
  const step = event.shiftKey ? LARGE_KEY_STEP : KEY_STEP
  switch (event.key) {
    case 'ArrowLeft':
      return value - step
    case 'ArrowRight':
      return value + step
    case 'Home':
      return min
    case 'End':
      return max
    default:
      return null
  }
}

/**
 * The vertical line between two side-by-side panes, which the user drags to
 * set the width of the first one (APG window splitter): focusable, named
 * `label`, its value the width in pixels between `min` and `max`. Left and
 * right arrows move it by 16 px (64 px with Shift), Home and End to `min`
 * and `max`.
 */
export function PaneSeparator({
  label,
  value,
  min,
  max,
  onChange,
  onChangeCommitted,
  'data-testid': testId
}: PaneSeparatorProps): ReactElement {
  const dragRef = useRef<{
    startX: number
    startValue: number
    moved: boolean
  } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const current = clamp(value, min, max)

  const handlePointerDown = (event: PointerEvent<HTMLElement>): void => {
    if (event.button !== 0) return
    // No text selection while dragging
    event.preventDefault()
    event.currentTarget.focus()
    if ('setPointerCapture' in event.currentTarget) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    dragRef.current = {
      startX: event.clientX,
      startValue: current,
      moved: false
    }
    setIsDragging(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current
    if (drag === null) return
    drag.moved ||= event.clientX !== drag.startX
    if (!drag.moved) return
    onChange(clamp(drag.startValue + event.clientX - drag.startX, min, max))
  }

  // The width the last move gave: a cancelled pointer (a touch the browser
  // takes for a scroll) does not tell where it went. A click without a move
  // commits nothing: `current` may be clamped to a narrower room than the
  // one the saved width was chosen in, and that choice is kept
  const handlePointerEnd = (): void => {
    const drag = dragRef.current
    if (drag === null) return
    dragRef.current = null
    setIsDragging(false)
    if (drag.moved) onChangeCommitted(current)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const target = keyTarget(event, current, min, max)
    if (target === null) return
    event.preventDefault()
    const next = clamp(target, min, max)
    onChange(next)
    onChangeCommitted(next)
  }

  return (
    <Box
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={current}
      aria-valuemin={min}
      aria-valuemax={max}
      data-dragging={isDragging}
      data-testid={testId}
      sx={SEPARATOR_SX}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
    />
  )
}
