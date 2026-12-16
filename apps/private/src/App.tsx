import { createClient } from '@linagora/jmap-client-ts'
import { useState, type ComponentType, type ReactElement } from 'react'
import { ErrorBoundary } from 'react-error-boundary'

import { NewVersionCheck } from '@common/app/NewVersionCheck'
import { reportRenderError } from '@common/app/sentryReporting'
import { AppConfigProvider } from '@common/config/AppConfigProvider'
import type { AppConfig } from '@common/config/config'
import { AuthProvider } from '@common/features/auth/AuthProvider'
import { createAuthService } from '@common/features/auth/createAuthService'
import { intentsRedirectUri } from '@common/features/intents/intentPath'
import {
  connectToSpace,
  type SpaceBridge
} from '@common/features/teamMailboxEmbed/spaceBridge'
import { JmapClientProvider } from '@common/jmap/JmapClientProvider'

import { CrashScreen } from './CrashScreen'
import type { IntentsAppProps, IntentsPage } from './IntentsApp'
import type { LoadedScreen } from './loadScreen'
import { ScreenLoadFailed } from './ScreenLoadFailed'
import type {
  TeamMailboxEmbed,
  TeamMailboxEmbedAppProps
} from './TeamMailboxEmbedApp'

export type IntentsAppComponent = ComponentType<IntentsAppProps>
export type TeamMailboxEmbedAppComponent =
  ComponentType<TeamMailboxEmbedAppProps>

/**
 * What the page serves, with the chunk of its screen that `AppBootstrap`
 * loaded: no page loads the screens of the others
 */
export type PageScreen =
  | { kind: 'webmail'; app: LoadedScreen<ComponentType> }
  | {
      kind: 'intents'
      page: IntentsPage
      app: LoadedScreen<IntentsAppComponent>
    }
  | {
      kind: 'embed'
      embed: TeamMailboxEmbed
      app: LoadedScreen<TeamMailboxEmbedAppComponent>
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
  screen: PageScreen
}

/** The app, under the providers `AppBootstrap` mounts for the whole page */
export function App({ config, screen }: AppProps): ReactElement {
  const [spaceBridge] = useState(() =>
    screen.kind === 'embed' ? connectToSpace(screen.embed.target) : null
  )
  const [authService] = useState(() =>
    createAuthService(config, {
      framed: screen.kind !== 'webmail' && window.parent !== window,
      // Its own callback, that the apps framing it may frame too
      ...(screen.kind === 'intents' && config.oidc !== null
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
            <NewVersionCheck notesAtLoad={screen.kind === 'webmail'} />
            <Screen screen={screen} spaceBridge={spaceBridge} />
          </JmapClientProvider>
        </AuthProvider>
      </ErrorBoundary>
    </AppConfigProvider>
  )
}

interface ScreenProps {
  screen: PageScreen
  spaceBridge: SpaceBridge | null
}

/** A chunk that did not load shows the crash screen, whose Retry reloads */
function Screen({ screen, spaceBridge }: ScreenProps): ReactElement {
  if (!screen.app.ok) return <ScreenLoadFailed error={screen.app.error} />
  switch (screen.kind) {
    case 'webmail': {
      const { value: WebmailRouter } = screen.app
      return <WebmailRouter />
    }
    case 'intents': {
      const { value: IntentsApp } = screen.app
      return <IntentsApp page={screen.page} />
    }
    case 'embed': {
      const { value: TeamMailboxEmbedApp } = screen.app
      return (
        <TeamMailboxEmbedApp embed={screen.embed} spaceBridge={spaceBridge} />
      )
    }
  }
}
