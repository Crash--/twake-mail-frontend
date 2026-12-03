import type { Flags } from '@linagora/twake-sdk'

import { fetchAppAccountsCreationURL } from './helpers'

const SETTINGS_CREATION_URL =
  'https://alice-settings.example.com/#/app-accounts/new'

function makeSdk(
  flags: Flags
): Parameters<typeof fetchAppAccountsCreationURL>[0] {
  return {
    getFlags: jest.fn().mockResolvedValue(flags),
    getAppURL: jest.fn().mockResolvedValue(SETTINGS_CREATION_URL)
  }
}

describe('fetchAppAccountsCreationURL', () => {
  it('returns null when application accounts are not enabled', async () => {
    const sdk = makeSdk({})

    expect(await fetchAppAccountsCreationURL(sdk)).toBe(null)
  })

  it('returns the creation page of Settings when they are enabled', async () => {
    const sdk = makeSdk({ 'settings.applicative-accounts.enabled': true })

    expect(await fetchAppAccountsCreationURL(sdk)).toBe(SETTINGS_CREATION_URL)
    expect(sdk.getAppURL).toHaveBeenCalledWith('settings', '#/app-accounts/new')
  })

  it('returns the external page while the platform manages them elsewhere', async () => {
    const sdk = makeSdk({
      'settings.applicative-accounts.enabled': true,
      'settings.applicative-accounts.url': 'https://signup.example.com/accounts'
    })

    expect(await fetchAppAccountsCreationURL(sdk)).toBe(
      'https://signup.example.com/accounts'
    )
  })

  it('returns null when the external page is not an http(s) URL', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const sdk = makeSdk({
      'settings.applicative-accounts.enabled': true,
      'settings.applicative-accounts.url': 'signup.example.com/accounts'
    })

    expect(await fetchAppAccountsCreationURL(sdk)).toBe(null)
  })
})
