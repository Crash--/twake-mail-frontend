// Upstream to twake-ui: yes. A line of a conversation with an assistant:
// the user's on the right in a tinted bubble and in secondary text, the
// assistant's on the left in body text, each under a caption that names who
// speaks, so that nothing relies on the colour or the side alone.
import { Box, Typography } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

const ITEM_SX = { display: 'flex', flexDirection: 'column' } as const

const BUBBLE_SX = {
  px: 1.5,
  py: 1,
  borderRadius: '12px',
  bgcolor: 'action.hover',
  maxWidth: '85%'
} as const

export interface AssistantMessageProps {
  author: 'user' | 'assistant'
  /** Who speaks ("You", "Assistant"): the caption and the name of the group */
  label: string
  children: ReactNode
}

/**
 * One message of the conversation: a named group (`role="group"`) holding a
 * caption and the text. The caption is hidden from screen readers, the
 * group's name says it.
 *
 * Used by: AssistantSession
 */
export function AssistantMessage({
  author,
  label,
  children
}: AssistantMessageProps): ReactElement {
  const isUser = author === 'user'
  return (
    <Box
      role="group"
      aria-label={label}
      sx={{ ...ITEM_SX, alignItems: isUser ? 'flex-end' : 'flex-start' }}
    >
      <Typography variant="caption" color="text.secondary" aria-hidden="true">
        {label}
      </Typography>
      <Box sx={isUser ? BUBBLE_SX : undefined}>
        <Typography
          variant="body2"
          color={isUser ? 'text.secondary' : 'text.primary'}
        >
          {children}
        </Typography>
      </Box>
    </Box>
  )
}
