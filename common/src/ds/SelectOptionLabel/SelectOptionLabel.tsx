// Upstream to twake-ui: yes, the option of a select followed by a blue check
// when it is the current choice, as tmail-flutter's dropdowns
// (`DateDropDownButton`). twake-mui's `MenuItem` has no checked mark.
import { CheckCircle, Icon } from '@linagora/twake-icons'
import { Box, ListItemText } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const MARK_SX = {
  display: 'flex',
  flexShrink: 0,
  ml: '16px',
  color: 'primary.main'
} as const

export interface SelectOptionLabelProps {
  label: string
  /** The current choice of the select: a check follows it */
  isSelected: boolean
}

/**
 * The content of a `MenuItem` of a `TextField select`: its label, then a
 * check when it is the current choice (`aria-selected` tells screen readers)
 */
export function SelectOptionLabel({
  label,
  isSelected
}: SelectOptionLabelProps): ReactElement {
  return (
    <>
      <ListItemText primary={label} />
      {isSelected ? (
        <Box component="span" sx={MARK_SX}>
          <Icon icon={CheckCircle} size={16} aria-hidden="true" />
        </Box>
      ) : null}
    </>
  )
}
