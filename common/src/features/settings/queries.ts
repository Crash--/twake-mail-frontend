import type { Sdk } from '@linagora/twake-sdk'
import { queryOptions, skipToken } from '@tanstack/react-query'

import type { QueryOptionsFor } from '@common/app/queryOptionsTypes'

import { fetchAppAccountsCreationURL } from './helpers'
import { serverSettingsKeys } from './serverSettings'

export type AppAccountsCreationURLKey = readonly [
  'settings',
  string,
  'appAccounts',
  'creationURL'
]

export const settingsKeys = {
  appAccountsCreationURL: (accountId: string): AppAccountsCreationURLKey => [
    ...serverSettingsKeys.all(accountId),
    'appAccounts',
    'creationURL'
  ]
}

/**
 * Where the user creates an application account, asked to their Twake
 * Workplace; null when it offers none. Waits while `sdk` is null.
 */
export function appAccountsCreationURLQueryOptions(
  sdk: Sdk | null,
  accountId: string
): QueryOptionsFor<string | null, AppAccountsCreationURLKey> {
  // The client of the Workplace is the one of the signed-in account
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return queryOptions({
    queryKey: settingsKeys.appAccountsCreationURL(accountId),
    queryFn: sdk === null ? skipToken : () => fetchAppAccountsCreationURL(sdk)
  })
}
