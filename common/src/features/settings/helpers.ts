import type { Sdk } from '@linagora/twake-sdk'

import { toWebUrl } from '@common/features/email/unsubscribe'

const APP_ACCOUNTS_CREATION_PATH = '#/app-accounts/new'

/**
 * Where the user creates an application account: the creation page of
 * Settings, or the page set by `settings.applicative-accounts.url` while the
 * platform still manages them elsewhere.
 *
 * @returns null when the platform does not offer application accounts, or
 * when that page is not an `http(s):` URL
 */
export async function fetchAppAccountsCreationURL(
  sdk: Pick<Sdk, 'getFlags' | 'getAppURL'>
): Promise<string | null> {
  const flags = await sdk.getFlags()
  if (flags['settings.applicative-accounts.enabled'] !== true) return null

  const externalURL = flags['settings.applicative-accounts.url']
  if (typeof externalURL === 'string' && externalURL !== '') {
    const url = toWebUrl(externalURL)
    if (url === null) {
      console.warn(
        '[settings] settings.applicative-accounts.url must be an absolute http(s) URL, no link is shown'
      )
    }
    return url
  }

  return sdk.getAppURL('settings', APP_ACCOUNTS_CREATION_PATH)
}
