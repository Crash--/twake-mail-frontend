// Upstream to twake-ui: yes, with `VirtualizedTable` row layouts. The sender
// cell of the mail list: an avatar, 8 px, then the name in a block of fixed
// width (172 px), so that the subjects line up whatever the names, 32 px
// after it.
import { Box } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { rowTextSx } from '@/ds/RowLine/rowText'

/** Width of the avatar, in px */
export const ROW_AVATAR_SIZE = 20
/** Between the avatar and the name, in px */
const AVATAR_GAP = 8
/** Width of the name block, in px */
export const SENDER_BLOCK_WIDTH = 172
/** Between the name block and the subject, in px */
const SENDER_GAP = 32

/** Width of the avatar, the name block and the gap after it, in px */
export const SENDER_WIDTH =
  ROW_AVATAR_SIZE + AVATAR_GAP + SENDER_BLOCK_WIDTH + SENDER_GAP

export interface RowSenderProps {
  /** A `ROW_AVATAR_SIZE` avatar */
  avatar: ReactNode
  /** The name(s) of the sender, cut with an ellipsis */
  children: ReactNode
  /** After the name, never cut (the number of messages of a conversation) */
  trailing?: ReactNode
  /** The row stands out (unread): the name is Semi Bold and black, not grey */
  isStrong?: boolean
  /** On the name */
  'data-testid'?: string
}

/** The avatar and name of a sender in a list row. */
export function RowSender({
  avatar,
  children,
  trailing,
  isStrong = false,
  'data-testid': testId
}: RowSenderProps): ReactElement {
  return (
    <Box
      component="span"
      className="u-flex u-flex-items-center"
      sx={{ gap: `${AVATAR_GAP}px`, pr: `${SENDER_GAP}px` }}
    >
      {avatar}
      <Box
        component="span"
        className="u-flex u-flex-items-center"
        sx={{ width: SENDER_BLOCK_WIDTH, minWidth: 0 }}
      >
        <Box
          component="span"
          className="u-ellipsis"
          sx={{ ...rowTextSx(isStrong), flex: '0 1 auto', minWidth: 0 }}
          data-testid={testId}
        >
          {children}
        </Box>
        {trailing}
      </Box>
    </Box>
  )
}
