// Upstream to twake-ui: yes. A card that drops under a field to show the
// answers of an assistant, with a polite live region for what is said and a place for the buttons that need a decision;
// twake-mui has no such panel.
import { Box } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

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

const STATUS_SX = {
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
  /** What is said, announced politely as it comes in */
  children?: ReactNode
  /** Buttons that wait for a decision of the user */
  actions?: ReactNode
  'data-testid'?: string
}

/**
 * The panel under the field of an assistant, over what follows it. Its live
 * region is mounted even while it is empty: a live region only announces
 * what changes in an element that was already there. Once it has content the
 * panel is a scrollable region, which the keyboard reaches. No animation.
 */
export function AssistantPanel({
  label,
  hasContent,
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
        <Box role="status" sx={STATUS_SX}>
          {children}
        </Box>
        {actions}
      </Box>
    </Box>
  )
}
