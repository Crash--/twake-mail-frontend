import { QueryClient } from '@tanstack/react-query'

import { settingsKeys } from './queries'
import { invalidateServerSettings } from './serverSettings'

describe('settingsKeys.appAccountsCreationURL', () => {
  it('is not refetched when a server setting is saved', async () => {
    const queryClient = new QueryClient()
    const key = settingsKeys.appAccountsCreationURL('account')
    queryClient.setQueryData(
      key,
      'https://settings.example.com/#/app-accounts/new'
    )

    await invalidateServerSettings(queryClient, 'account')

    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false)
  })
})
