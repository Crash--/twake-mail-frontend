// Upstream to twake-ui: no, the button of the assistant of Mail: an icon
// button that shows itself active while the assistant it opens is open.
import { IconButton, type IconButtonProps } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

// The open field has no icon of its own, so the button says the assistant is
// on. `primary.light` stays visible under the pointer, as in AiScribeBar.
const TOGGLE_SX = {
  '&[aria-expanded="true"]': {
    bgcolor: 'primary.light',
    color: 'primary.main',
    '&:hover': { bgcolor: 'primary.light' }
  }
} as const

/**
 * An `IconButton` tinted with the primary colour when its `aria-expanded` is
 * true (the CSS selector reads the attribute, so no extra state is needed).
 *
 * Used by: AssistantBar
 */
export function AssistantToggle(props: IconButtonProps): ReactElement {
  return <IconButton {...props} sx={TOGGLE_SX} />
}
