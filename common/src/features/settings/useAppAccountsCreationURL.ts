import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { useWorkplaceSdk } from '@common/features/platform/PlatformProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { appAccountsCreationURLQueryOptions } from './queries'

/**
 * Where the user creates an application account; waits for a Twake
 * Workplace the app is signed in to
 */
export function useAppAccountsCreationURL(): UseQueryResult<string | null> {
  const sdk = useWorkplaceSdk()
  const { ownAccountId } = useJmapSession()
  return useQuery(appAccountsCreationURLQueryOptions(sdk, ownAccountId))
}
