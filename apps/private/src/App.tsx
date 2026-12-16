import { createClient } from '@linagora/jmap-client-ts'
import { useState, type ComponentType, type ReactElement } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { createBrowserRouter, createRoutesFromElements } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { NewVersionCheck } from '@common/app/NewVersionCheck'
import { reportRenderError } from '@common/app/sentry'
import { AppConfigProvider } from '@common/config/AppConfigProvider'
import type { AppConfig } from '@common/config/config'
import { AuthProvider } from '@common/features/auth/AuthProvider'
import { createAuthService } from '@common/features/auth/createAuthService'
import { intentsRedirectUri } from '@common/features/intents/intentPath'
import { connectToSpace } from '@common/features/teamMailboxEmbed/spaceBridge'
import { JmapClientProvider } from '@common/jmap/JmapClientProvider'

import { appRouteElements } from './AppRoutes'
import { CrashScreen } from './CrashScreen'
import type { IntentsAppProps, IntentsPage } from './IntentsApp'
import type { LoadedScreen } from './loadScreen'
import {
  TeamMailboxEmbedApp,
  type TeamMailboxEmbed
} from './TeamMailboxEmbedApp'

export type IntentsAppComponent = ComponentType<IntentsAppProps>

/** The intents page, with its chunk `AppBootstrap` loaded */
export interface LoadedIntentsPage {
  page: IntentsPage
  app: LoadedScreen<IntentsAppComponent>
}

function handleRenderError(
  error: unknown,
  info: { componentStack?: string | null }
): void {
  reportRenderError(error, info.componentStack ?? '')
}

export interface AppProps {
  config: AppConfig
  /** Decided by `AppBootstrap` before the configuration was complete */
  embed: TeamMailboxEmbed | null
  /** The `/intents` page, decided and loaded by `AppBootstrap` as well */
  intents?: LoadedIntentsPage | null
}

/** The app, under the providers `AppBootstrap` mounts for the whole page */
export function App({ config, embed, intents = null }: AppProps): ReactElement {
  const [spaceBridge] = useState(() =>
    embed === null ? null : connectToSpace(embed.target)
  )
  const [authService] = useState(() =>
    createAuthService(config, {
      framed: (embed !== null || intents !== null) && window.parent !== window,
      // Its own callback, that the apps framing it may frame too
      ...(intents !== null && config.oidc !== null
        ? { redirectUri: intentsRedirectUri(config.oidc.redirectUri) }
        : {})
    })
  )

  return (
    <AppConfigProvider config={config}>
      <ErrorBoundary
        FallbackComponent={CrashScreen}
        onError={handleRenderError}
      >
        <AuthProvider service={authService}>
          <JmapClientProvider
            createClient={createClient}
            sessionUrl={config.jmapSessionUrl}
          >
            {/* Not over the composer another app opens, nor in Twake Space */}
            <NewVersionCheck notesAtLoad={intents === null && embed === null} />
            {intents !== null ? (
              <IntentsScreen intents={intents} />
            ) : embed === null ? (
              <WebmailRouter />
            ) : (
              <TeamMailboxEmbedApp embed={embed} spaceBridge={spaceBridge} />
            )}
          </JmapClientProvider>
        </AuthProvider>
      </ErrorBoundary>
    </AppConfigProvider>
  )
}

/** Its chunk that did not load is a render error: the crash screen shows */
function IntentsScreen({
  intents
}: {
  intents: LoadedIntentsPage
}): ReactElement {
  if (!intents.app.ok) throw intents.app.error
  const { value: IntentsApp } = intents.app
  return <IntentsApp page={intents.page} />
}

function WebmailRouter(): ReactElement {
  // A data router: navigations of its routes can run as view transitions
  // (the `viewTransition` option of `navigate`)
  const [router] = useState(() =>
    createBrowserRouter(createRoutesFromElements(appRouteElements()))
  )

  return <RouterProvider router={router} />
}
