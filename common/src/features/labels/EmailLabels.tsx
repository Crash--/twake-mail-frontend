import { useMediaQuery } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { TOUCH_QUERY } from '@/ds/TouchTargets/TouchTargets'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'

import { useLabelActions } from './LabelActionsProvider'
import { LabelChips, labelsOfEmail } from './LabelChips'
import { useLabels, useLabelsAvailable } from './queries'
import { isRestrictedDistributionLabel } from './restrictedDistribution'

export interface EmailLabelsProps {
  /** An email, or the emails of a conversation */
  emails: readonly TargetEmail[]
  /** The folder the emails are shown in, null elsewhere */
  mailboxId: string | null
  /** `small`: 11 / 14 tags, in the line of the subject */
  size?: 'small' | 'medium'
  className?: string
}

/**
 * The labels of an opened email or conversation (on any of its emails),
 * under its subject, each with a × taking it off all of them
 * (tmail-flutter `EmailSubjectWidget`, thread label actions). On touch
 * screens and phones the labels are shown without their ×, as information:
 * "Label as" in the menu of the email takes them off there
 */
export function EmailLabels({
  emails,
  mailboxId,
  size = 'medium',
  className = 'u-mt-half'
}: EmailLabelsProps): ReactElement | null {
  const isAvailable = useLabelsAvailable()
  const labels = useLabels().data?.list ?? []
  const { takeOff } = useLabelActions()
  // A 16 px × is too small for a finger, and a 44 px one would crowd the
  // compact labels (design decision, issue #1286)
  const isTouch = useMediaQuery(TOUCH_QUERY, { noSsr: true })
  if (!isAvailable) return null
  const shown = labels.filter(label =>
    emails.some(email => labelsOfEmail([label], email).length > 0)
  )
  return (
    <LabelChips
      className={className}
      size={size}
      labels={shown}
      // Restricted distribution stays on its emails
      isRemovable={label => !isRestrictedDistributionLabel(label)}
      onRemove={
        isTouch
          ? undefined
          : label => {
              void takeOff(
                label,
                emails.filter(email => label.keyword in email.keywords),
                mailboxId
              )
            }
      }
    />
  )
}
