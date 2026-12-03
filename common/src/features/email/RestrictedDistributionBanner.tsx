import type { ReactElement } from 'react'

import { MessageAlert } from '@/ds/MessageAlert/MessageAlert'
import {
  isRestricted,
  useRestrictedDistributionEnabled
} from '@common/features/labels/restrictedDistribution'
import { useI18n } from '@common/i18n/useI18n'

import type { EmailDetail } from './queries'

export interface RestrictedDistributionBannerProps {
  email: Pick<EmailDetail, 'keywords'>
}

/**
 * Says an email is in restricted distribution (`docs/restricted-distribution.md`):
 * it cannot be forwarded nor printed, and an answer goes in restricted
 * distribution to the people of the conversation only. Part of the page,
 * not an event: no live region (`MessageAlert` is a labelled group).
 */
export function RestrictedDistributionBanner({
  email
}: RestrictedDistributionBannerProps): ReactElement | null {
  const { t } = useI18n()
  // Said once the account is known to have the feature
  const isEnabled = useRestrictedDistributionEnabled()
  if (!isEnabled || !isRestricted(email.keywords)) return null
  return (
    <MessageAlert
      className="u-mv-1"
      level="info"
      levelLabel={t('email.twpWarning.levels.info')}
      title={t('restrictedDistribution.name')}
      description={t('restrictedDistribution.bannerDescription')}
      data-testid="email-restricted-distribution-banner"
    />
  )
}
