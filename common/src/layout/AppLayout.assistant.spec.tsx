import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Route } from 'react-router'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { AppConfigProvider } from '@common/config/AppConfigProvider'
import { resolveConfig } from '@common/config/config'
import type { AuthService } from '@common/features/auth/types'
import {
  makeFakeBasicAuthService,
  makeFakeOidcAuthService
} from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AppLayout } from './AppLayout'

function renderLayout(
  authService: AuthService,
  assistantApiUrl?: string
): ReturnType<typeof renderWithProviders> {
  const result = resolveConfig(
    {
      SERVER_URL: 'https://jmap.example.com',
      AUTH_MODE: authService.mode,
      SSO_BASE_URL: 'https://sso.example.com',
      WEB_OIDC_CLIENT_ID: 'twake-mail',
      ...(assistantApiUrl === undefined
        ? {}
        : { ASSISTANT_API_URL: assistantApiUrl })
    },
    'https://mail.example.com'
  )
  if (!result.ok) throw new Error('Invalid configuration')
  const config = result.value
  const ui: ReactElement = <AppLayout />
  return renderWithProviders(ui, {
    path: '/',
    authService,
    config,
    withJmapSession: true,
    childRoutes: <Route index element={<p>Routed content</p>} />
  })
}

describe.each([
  ['desktop', 1440, 'search-row'],
  ['phone', 480, 'top-bar']
])('the assistant button on a %s', (_name, width, areaTestId) => {
  beforeEach(() => mockViewport({ width }))
  afterEach(resetViewport)

  it('sits left of the search field when the deployment has an assistant and the user signed in with OIDC', async () => {
    renderLayout(makeFakeOidcAuthService(), 'https://assistant.example.com')

    const area = await screen.findByTestId(areaTestId)
    const button = within(area).getByRole('button', {
      name: 'Ask the assistant'
    })
    const search = within(area).getByTestId('search-input')
    expect(button).toBe(within(area).getByTestId('assistant-button'))
    expect(
      button.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('swaps the search for the assistant field on a click', async () => {
    renderLayout(makeFakeOidcAuthService(), 'https://assistant.example.com')

    await userEvent.click(await screen.findByTestId('assistant-button'))

    expect(screen.getByTestId('assistant-input')).toHaveFocus()
    expect(screen.queryByTestId('search-input')).toBe(null)
  })

  it('is absent without ASSISTANT_API_URL, and the search is unchanged', async () => {
    renderLayout(makeFakeOidcAuthService())

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })

  it('is absent when the URL is not https', async () => {
    renderLayout(makeFakeOidcAuthService(), 'http://assistant.example.com')

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })

  it('is absent with HTTP Basic authentication, which has no bearer token', async () => {
    renderLayout(makeFakeBasicAuthService(), 'https://assistant.example.com')

    expect(await screen.findByTestId('search-input')).toBeVisible()
    expect(screen.queryByTestId('assistant-button')).toBe(null)
  })
})
