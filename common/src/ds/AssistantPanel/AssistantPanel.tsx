// Upstream to twake-ui: yes. A card that drops under a field to show the
// conversation with an assistant, with a visually hidden polite live region
// that announces the latest thing said; twake-mui has no such panel.
import { Box } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { VISUALLY_HIDDEN } from '@/ds/MessageAlert/visuallyHidden'

const ROOT_SX = {
  position: 'absolute',
  top: '100%',
  left: 0,
  right: 0,
  zIndex: 'modal',
  mt: 0.5
} as const

const CARD_SX = {
  maxHeight: '50vh',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  p: 2,
  borderRadius: '16px',
  border: 1,
  borderColor: 'divider',
  bgcolor: 'background.paper',
  boxShadow: 3
} as const

const CONTENT_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  overflowWrap: 'anywhere'
} as const

export interface AssistantPanelProps {
  /** Name of the panel ("Conversation with the assistant") */
  label: string
  /** The panel has something to show; otherwise only its live region stays */
  hasContent: boolean
  /** The latest thing said, announced politely and nothing else; none when empty */
  announcement?: string
  /** The conversation, shown outside of any live region */
  children?: ReactNode
  /** Buttons that wait for a decision of the user */
  actions?: ReactNode
  'data-testid'?: string
}

/**
 * The panel under the field of an assistant, over what follows it. Its live
 * region is hidden from the eye and mounted even while it is empty (a live
 * region only announces what changes in an element that was already there):
 * it holds the latest thing said, so that the buttons and the older lines
 * are never read again. Once it has content the
 * panel is a scrollable region, which the keyboard reaches. No animation.
 */
export function AssistantPanel({
  label,
  hasContent,
  announcement,
  children,
  actions,
  'data-testid': testId
}: AssistantPanelProps): ReactElement {
  return (
    <Box sx={ROOT_SX}>
      <Box
        sx={hasContent ? CARD_SX : undefined}
        role={hasContent ? 'region' : undefined}
        aria-label={hasContent ? label : undefined}
        tabIndex={hasContent ? 0 : undefined}
        data-testid={testId}
      >
        <Box sx={CONTENT_SX}>{children}</Box>
        <Box role="status" sx={VISUALLY_HIDDEN}>
          {announcement}
        </Box>
        {actions}
      </Box>
    </Box>
  )
}
