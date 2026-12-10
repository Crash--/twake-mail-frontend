// Upstream to twake-ui: yes, with `ListDetailLayout`. A picture of a mail
// list and the email opened from it, for the choice of the reading pane, as
// Twake Chat draws its room list in its Appearance (`PersonalizePreview`):
// the avatars, the text styles and the open row of the mail list on made-up
// emails, at 80 %. Every element is a `span`: the picture sits in the
// `<label>` of its radio.
import { Avatar, Box, nameToColor } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { initialsOf } from '@/ds/RecipientField/initials'
import { rowDateSx, rowTextSx } from '@/ds/RowLine/rowText'
import { ROW_SELECTED_COLOR } from '@/ds/VirtualizedListTable/VirtualizedListTable'

/** The email replacing the list, beside it or below it */
export type ListDetailPreviewLayout = 'single' | 'beside' | 'below'

interface Sample {
  name: string
  address: string
  subject: string
  time: string
  isUnread?: boolean
}

// Made-up emails, the same in every language, as the rooms of Twake Chat's
// preview: only the layout is on show
const OPEN_SAMPLE: Sample = {
  name: 'Sophie Martin',
  address: 'sophie.martin@example.com',
  subject: 'Mockups for the demo',
  time: '10:34',
  isUnread: true
}
const SAMPLES: readonly Sample[] = [
  OPEN_SAMPLE,
  {
    name: 'Lucas Bernard',
    address: 'lucas.bernard@example.com',
    subject: 'Team meeting',
    time: '09:12'
  },
  {
    name: 'Alice Moreau',
    address: 'alice.moreau@example.com',
    subject: 'Trip to Lyon',
    time: '08:47'
  },
  {
    name: 'Marc Petit',
    address: 'marc.petit@example.com',
    subject: 'March invoice',
    time: 'Mon'
  }
]
const OPEN_BODY = "Hi, here are the new screens for Thursday's demo."

const FRAME_SX = {
  display: 'flex',
  height: 170,
  overflow: 'hidden',
  border: 1,
  borderColor: 'divider',
  borderRadius: 2,
  bgcolor: 'background.paper',
  // `zoom`, not `transform`: the layout takes the smaller size too
  zoom: 0.8
} as const

const LIST_SX = {
  display: 'flex',
  flexDirection: 'column',
  flex: '1.2 1 0',
  minWidth: 0,
  minHeight: 0
} as const

const ROW_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 1.25,
  flex: '1 1 0',
  minWidth: 0,
  px: 1.5,
  borderBottom: 1,
  borderColor: 'divider',
  '&:last-of-type': { borderBottom: 0 }
} as const

const OPEN_ROW_SX = { ...ROW_SX, bgcolor: ROW_SELECTED_COLOR } as const

const LINES_SX = {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minWidth: 0
} as const

const CUT_SX = {
  display: 'block',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis'
} as const

/** The edge between the list and the email, stronger than the rows' */
const SEPARATOR_COLOR = 'action.disabled'

const ITEM_SX = {
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  flex: '1 1 0',
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  p: 1.5
} as const

const ITEM_SUBJECT_SX = {
  ...CUT_SX,
  flexShrink: 0,
  typography: 'h6',
  color: 'text.primary'
} as const

const ITEM_SENDER_SX = {
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  gap: 1,
  typography: 'body3',
  color: 'text.primary'
} as const

const ITEM_BODY_SX = { typography: 'body3', color: 'text.primary' } as const

function SampleAvatar({
  sample,
  size
}: {
  sample: Sample
  size: number
}): ReactElement {
  // As `GradientAvatar`, in a `span`
  return (
    <Avatar component="span" size={size} color={nameToColor(sample.address)}>
      {initialsOf(sample.name)}
    </Avatar>
  )
}

function SampleRow({
  sample,
  hasTime,
  isOpen
}: {
  sample: Sample
  hasTime: boolean
  isOpen: boolean
}): ReactElement {
  // The open email is read: only the others keep their state
  const isStrong = sample.isUnread === true && !isOpen
  return (
    <Box component="span" sx={isOpen ? OPEN_ROW_SX : ROW_SX}>
      <SampleAvatar sample={sample} size={28} />
      <Box component="span" sx={LINES_SX}>
        <Box component="span" sx={{ ...CUT_SX, ...rowTextSx(isStrong) }}>
          {sample.name}
        </Box>
        <Box component="span" sx={{ ...CUT_SX, ...rowTextSx(isStrong) }}>
          {sample.subject}
        </Box>
      </Box>
      {hasTime ? (
        <Box
          component="span"
          sx={{ ...rowDateSx(isStrong), alignSelf: 'flex-start', mt: 1 }}
        >
          {sample.time}
        </Box>
      ) : null}
    </Box>
  )
}

function OpenEmail({ layout }: { layout: 'beside' | 'below' }): ReactElement {
  return (
    <Box
      component="span"
      data-testid="list-detail-preview-item"
      sx={
        layout === 'below'
          ? {
              ...ITEM_SX,
              flex: '1.2 1 0',
              borderTop: 1,
              borderColor: SEPARATOR_COLOR
            }
          : { ...ITEM_SX, borderLeft: 1, borderColor: SEPARATOR_COLOR }
      }
    >
      <Box component="span" sx={ITEM_SUBJECT_SX}>
        {OPEN_SAMPLE.subject}
      </Box>
      <Box component="span" sx={ITEM_SENDER_SX}>
        <SampleAvatar sample={OPEN_SAMPLE} size={28} />
        {OPEN_SAMPLE.name}
      </Box>
      {layout === 'beside' ? (
        <Box component="span" sx={ITEM_BODY_SX}>
          {OPEN_BODY}
        </Box>
      ) : null}
    </Box>
  )
}

/**
 * A picture of the mail list and the email opened from it, for a choice of
 * layout: the list alone (`single`), the email beside it (`beside`) or under
 * it (`below`), its row tinted as the open row of the list. Decorative: the
 * label of the choice names it.
 */
export function ListDetailPreview({
  layout,
  'data-testid': testId
}: {
  layout: ListDetailPreviewLayout
  'data-testid'?: string
}): ReactElement {
  const hasItem = layout !== 'single'
  // Below, the list keeps the room of two rows
  const rows = layout === 'below' ? SAMPLES.slice(0, 2) : SAMPLES
  return (
    <Box
      component="span"
      aria-hidden="true"
      data-testid={testId}
      data-layout={layout}
      sx={{
        ...FRAME_SX,
        flexDirection: layout === 'below' ? 'column' : 'row'
      }}
    >
      <Box
        component="span"
        sx={layout === 'below' ? { ...LIST_SX, flex: '0 0 76px' } : LIST_SX}
      >
        {rows.map(sample => (
          <SampleRow
            key={sample.address}
            sample={sample}
            // Beside the email, the list is too narrow for the time
            hasTime={layout !== 'beside'}
            isOpen={hasItem && sample === OPEN_SAMPLE}
          />
        ))}
      </Box>
      {layout === 'single' ? null : <OpenEmail layout={layout} />}
    </Box>
  )
}
