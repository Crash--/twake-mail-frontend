import {
  LINAGORA_CAPABILITIES,
  type Label
} from '@linagora/jmap-client-ts/linagora'
import { useCallback } from 'react'

import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { useAccountLabels } from './queries'

/**
 * Restricted distribution ("Diffusion restreinte", DR): its recipients can
 * read and answer an email, never forward nor print it, nor bring anyone
 * else in. The contract is in `docs/restricted-distribution.md`.
 */

/**
 * The keyword of a restricted email, and of the label that turns the
 * feature on. JMAP lowercases keywords; IMAP clients may write `DR`
 */
export const RESTRICTED_DISTRIBUTION_KEYWORD = 'dr'

/** The header the server reads, at delivery and before relaying */
export const RESTRICTED_DISTRIBUTION_HEADER_NAME =
  'X-Twake-Restricted-Distribution'
export const RESTRICTED_DISTRIBUTION_HEADER_VALUE = 'true'
/** The header as a JMAP Email property */
export const RESTRICTED_DISTRIBUTION_HEADER = `header:${RESTRICTED_DISTRIBUTION_HEADER_NAME}:asText`

function isRestrictedKeyword(keyword: string): boolean {
  return keyword.toLowerCase() === RESTRICTED_DISTRIBUTION_KEYWORD
}

/** Whether keywords mark a restricted email (whatever their case) */
export function isRestricted(
  keywords: Readonly<Record<string, boolean>> | null | undefined
): boolean {
  return Object.entries(keywords ?? {}).some(
    ([keyword, isSet]) => isSet && isRestrictedKeyword(keyword)
  )
}

/** The label of the feature: never added nor taken off by hand */
export function isRestrictedDistributionLabel(
  label: Pick<Label, 'keyword'>
): boolean {
  return isRestrictedKeyword(label.keyword)
}

/**
 * Whether the account has the feature: `on` when its labels hold the `dr`
 * one, `off` without labels or without that label, `unknown` while the
 * labels load or when they could not be read.
 *
 * Read whatever the "Label visibility" preference: hiding the labels must
 * not give Forward back.
 */
export type RestrictedDistributionStatus = 'on' | 'off' | 'unknown'

export function useRestrictedDistributionStatus(): RestrictedDistributionStatus {
  const { session } = useJmapSession()
  const { data } = useAccountLabels()
  return restrictedDistributionStatus(
    LINAGORA_CAPABILITIES.labels in session.capabilities,
    data?.list
  )
}

/** The status, from the capability and the labels (undefined while unknown) */
export function restrictedDistributionStatus(
  hasLabels: boolean,
  labels: readonly Pick<Label, 'keyword'>[] | undefined
): RestrictedDistributionStatus {
  if (!hasLabels) return 'off'
  if (labels === undefined) return 'unknown'
  return labels.some(isRestrictedDistributionLabel) ? 'on' : 'off'
}

/** Whether the composer offers the option: only once the label is known */
export function useRestrictedDistributionEnabled(): boolean {
  return useRestrictedDistributionStatus() === 'on'
}

/**
 * Tells whether an email is restricted for what the app offers on it: an
 * email with the keyword while the labels are not known yet is taken as
 * restricted (Forward shows up a moment later rather than going away).
 * Each email is judged on its own keywords.
 */
export function useIsRestrictedEmail(): (
  email: { keywords: Readonly<Record<string, boolean>> } | null | undefined
) => boolean {
  const status = useRestrictedDistributionStatus()
  return useCallback(
    email => status !== 'off' && isRestricted(email?.keywords),
    [status]
  )
}
