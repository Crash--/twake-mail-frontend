import '@linagora/twake-css/dist/utils.css'

import { StrictMode, useState, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'

import { AppProviders } from '@common/app/AppProviders'
import { makeQueryClient } from '@common/app/queryClient'
import { ConfigErrorScreen } from '@common/components/ConfigErrorScreen'
import { getConfigResult, type AppConfig } from '@common/config/config'
import { relaySilentLoginAnswer } from '@common/features/auth/oidcAuth'
import {
  intentsRedirectUri,
  isIntentsCallbackPath
} from '@common/features/intents/intentPath'
import { findPreferredLanguage } from '@common/i18n/languages'
import { ignoreFileDropsOnPage } from '@/ds/FileDropZone/FileDropZone'

import { AppBootstrap } from './AppBootstrap'

function ConfigErrorApp({ errors }: { errors: string[] }): ReactElement {
  const [queryClient] = useState(makeQueryClient)

  return (
    <AppProviders lang={findPreferredLanguage(null)} queryClient={queryClient}>
      <ConfigErrorScreen errors={errors} />
    </AppProviders>
  )
}

/**
 * The hidden frame of the silent login of the intents page, back from the
 * SSO on its callback: it hands the answer over, and the app does not boot
 */
function isSilentLoginFrame(config: AppConfig): boolean {
  if (config.oidc === null) return false
  if (!isIntentsCallbackPath(window.location.pathname)) return false
  return relaySilentLoginAnswer(
    config.oidc,
    intentsRedirectUri(config.oidc.redirectUri)
  )
}

const configResult = getConfigResult()
if (!configResult.ok || !isSilentLoginFrame(configResult.value)) boot()

function boot(): void {
  ignoreFileDropsOnPage(window)

  const container = document.getElementById('root')
  if (!container) throw new Error('Root element #root not found')

  // The error reporting does not start here: it needs the consent of the
  // signed-in user (`SentryReportingSync`)
  if (!configResult.ok) {
    console.error('[config] Invalid runtime configuration', configResult.errors)
  }

  createRoot(container).render(
    <StrictMode>
      {configResult.ok ? (
        <AppBootstrap config={configResult.value} />
      ) : (
        <ConfigErrorApp errors={configResult.errors} />
      )}
    </StrictMode>
  )
}
