// Upstream to twake-ui: no, the row of the assistant of Mail: its button,
// then the field it shares with the search, and the panel that drops under
// the whole row.
import { Box } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

const FRAME_SX = {
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 0.5
} as const

const FIELD_SX = { flex: '1 1 auto', minWidth: 0 } as const

export interface AssistantFrameProps {
  /** The button before the field */
  button: ReactNode
  /** The field: the search, or the field of the assistant */
  children: ReactNode
  /** An `AssistantPanel`, positioned against the row */
  panel?: ReactNode
}

/** The button, the field and the panel under them, laid out as a row */
export function AssistantFrame({
  button,
  children,
  panel
}: AssistantFrameProps): ReactElement {
  return (
    <Box sx={FRAME_SX}>
      {button}
      <Box sx={FIELD_SX}>{children}</Box>
      {panel}
    </Box>
  )
}
