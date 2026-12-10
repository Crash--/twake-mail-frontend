import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  FAKE_ACCOUNT_ID,
  makeDefaultMailboxes,
  makeFakeJmapServer,
  makeTeamMailboxes
} from '@common/testing/fakeJmapServer'
import {
  FAKE_LINAGORA_CAPABILITIES,
  installFakeSettings
} from '@common/testing/fakeLinagora'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { ACCESSIBILITY_PREFERENCE_STORAGE_KEY } from './accessibilityPreference'
import { SPAM_REPORT_PREFERENCE_STORAGE_KEY } from './spamReportPreference'
import { PreferencesSettings } from './PreferencesSettings'
import { SETTINGS_SECTIONS, type SettingsSection } from './sections'
import { READING_PANE_PREFERENCE_STORAGE_KEY } from './readingPanePreference'
import { THEME_PREFERENCE_STORAGE_KEY } from './themePreference'

function preferencesSection(): SettingsSection {
  const section = SETTINGS_SECTIONS.find(({ id }) => id === 'preferences')
  if (!section) throw new Error('No Preferences section')
  return section
}

describe('PreferencesSettings', () => {
  afterEach(() => {
    window.localStorage.removeItem(THEME_PREFERENCE_STORAGE_KEY)
  })

  it('offers the theme, shown at once and kept on the server', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const themes = await screen.findByRole('radiogroup', { name: 'Theme' })
    expect(themes).toHaveAccessibleDescription(
      'The colours of the app. Auto follows the setting of your device.'
    )
    // Light without a setting of the account
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'dark'
    )
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    })
    await waitFor(() => {
      expect(settings.settings()).toEqual({ 'appearance.theme': 'dark' })
    })

    await userEvent.click(screen.getByRole('radio', { name: 'Auto' }))
    await waitFor(() => {
      expect(settings.settings()).toEqual({ 'appearance.theme': 'auto' })
    })
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'auto'
    )
  })

  it('goes back to the previous theme when the server refuses it', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    server.handlers.set('Settings/set', () => ({
      accountId: FAKE_ACCOUNT_ID,
      notUpdated: { singleton: { type: 'forbidden' } }
    }))
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    await userEvent.click(await screen.findByRole('radio', { name: 'Dark' }))

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    })
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      'light'
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An error occurred'
    )
  })

  it('does not offer the theme when the server keeps it read-only', async () => {
    const server = makeFakeJmapServer({
      capabilities: {
        ...FAKE_LINAGORA_CAPABILITIES,
        'com:linagora:params:jmap:settings': {
          readOnlyProperties: ['appearance.theme']
        }
      }
    })
    installFakeSettings(server, { 'appearance.theme': 'dark' })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    // The other settings of the account are there
    expect(
      await screen.findByRole('switch', {
        name: 'Always request read receipts with outgoing messages'
      })
    ).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBe(null)
  })

  it('changes the server preferences, with their defaults', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      {
        jmapServer: server,
        withJmapSession: true
      }
    )

    const readReceipts = await screen.findByRole('switch', {
      name: 'Always request read receipts with outgoing messages'
    })
    const senderPriority = screen.getByRole('switch', {
      name: 'Display sender-set important flag'
    })
    expect(readReceipts).not.toBeChecked()
    expect(senderPriority).toBeChecked()

    await userEvent.click(senderPriority)
    await waitFor(() => {
      expect(senderPriority).not.toBeChecked()
    })
    expect(settings.settings()).toEqual({ 'display.sender.priority': 'false' })

    await userEvent.click(readReceipts)
    await waitFor(() => {
      expect(readReceipts).toBeChecked()
    })
    expect(settings.settings()).toEqual({
      'display.sender.priority': 'false',
      'read.receipts.always': 'true'
    })
  })

  it('blocks remote images once the user turns it on, off by default', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const blockRemote = await screen.findByRole('switch', {
      name: 'Block remote images and third-party content'
    })
    expect(blockRemote).toHaveAccessibleDescription(
      expect.stringContaining('when and where you read the email')
    )
    // Off by default: the reader shows remote images
    expect(blockRemote).not.toBeChecked()

    await userEvent.click(blockRemote)
    await waitFor(() => {
      expect(blockRemote).toBeChecked()
    })
    // The key of "Show remote images": a value chosen before stays
    expect(settings.settings()).toEqual({ 'display.remote.images': 'false' })

    await userEvent.click(blockRemote)
    await waitFor(() => {
      expect(blockRemote).not.toBeChecked()
    })
    expect(settings.settings()).toEqual({ 'display.remote.images': 'true' })
  })

  it('sends anonymously as a team mailbox once the user turns it on', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES,
      mailboxes: [...makeDefaultMailboxes(), ...makeTeamMailboxes()]
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const anonymous = await screen.findByRole('switch', {
      name: 'Always send anonymously as a team mailbox'
    })
    expect(anonymous).toHaveAccessibleDescription(
      expect.stringContaining('do not include the Sender header')
    )
    expect(anonymous).not.toBeChecked()

    const release = server.holdRequests('Settings/set')
    await userEvent.click(anonymous)
    // At once, and neither back to off nor greyed while the server answers
    expect(anonymous).toBeChecked()
    expect(anonymous).toBeEnabled()
    release()
    await waitFor(() => {
      expect(settings.settings()).toEqual({
        'team-mailbox.send.anonymously': 'true'
      })
    })
    expect(anonymous).toBeChecked()
    expect(settings.settings()).toEqual({
      'team-mailbox.send.anonymously': 'true'
    })
  })

  it('does not offer anonymous sending to a user without team mailbox', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    expect(
      await screen.findByRole('switch', {
        name: 'Block remote images and third-party content'
      })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('switch', {
        name: 'Always send anonymously as a team mailbox'
      })
    ).toBe(null)
  })

  it('keeps blocking for a user who chose it before', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server, { 'display.remote.images': 'false' })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    expect(
      await screen.findByRole('switch', {
        name: 'Block remote images and third-party content'
      })
    ).toBeChecked()
  })

  it('only has the conversations without server settings', async () => {
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      {
        withJmapSession: true
      }
    )

    expect(
      await screen.findByRole('switch', { name: 'Enable thread' })
    ).toBeInTheDocument()
    // Thread, spam report and accessibility: no labels, no Drive, no
    // server settings
    expect(screen.getAllByRole('switch')).toHaveLength(3)
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBe(null)
  })

  it('turns the spam report off, kept in this browser', async () => {
    window.localStorage.removeItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable spam report'
    })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(
      JSON.parse(
        window.localStorage.getItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY) ?? ''
      )
    ).toEqual({ isEnabled: false, lastDismissedAt: 0, lastShownAt: 0 })
    window.localStorage.removeItem(SPAM_REPORT_PREFERENCE_STORAGE_KEY)
  })

  it('turns the accessibility mode on, kept in this browser', async () => {
    window.localStorage.removeItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Highlight the keyboard focus'
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).toBeChecked()
    expect(
      window.localStorage.getItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
    ).toBe('true')
    window.localStorage.removeItem(ACCESSIBILITY_PREFERENCE_STORAGE_KEY)
  })

  it('places the reading pane on desktops, kept in this browser', async () => {
    window.localStorage.removeItem(READING_PANE_PREFERENCE_STORAGE_KEY)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    const group = await screen.findByRole('radiogroup', {
      name: 'Reading pane'
    })
    expect(within(group).getByRole('radio', { name: 'No split' })).toBeChecked()
    await userEvent.click(
      within(group).getByRole('radio', { name: 'Below the inbox' })
    )
    expect(
      within(group).getByRole('radio', { name: 'Below the inbox' })
    ).toBeChecked()
    expect(
      window.localStorage.getItem(READING_PANE_PREFERENCE_STORAGE_KEY)
    ).toBe('below')
    window.localStorage.removeItem(READING_PANE_PREFERENCE_STORAGE_KEY)
  })

  it('keeps the reading pane chosen with the former switch', async () => {
    window.localStorage.setItem(READING_PANE_PREFERENCE_STORAGE_KEY, 'true')
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { withJmapSession: true }
    )

    expect(
      await screen.findByRole('radio', { name: 'Right of the inbox' })
    ).toBeChecked()
    window.localStorage.removeItem(READING_PANE_PREFERENCE_STORAGE_KEY)
  })

  it('offers the label categorisation with the AI capability only', async () => {
    const server = makeFakeJmapServer({
      capabilities: {
        ...FAKE_LINAGORA_CAPABILITIES,
        'com:linagora:params:jmap:aibot': {}
      }
    })
    const settings = installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable label categorisation'
    })
    expect(toggle).not.toBeChecked()
    // Without a scribe endpoint, no AI Scribe option
    expect(screen.queryByRole('switch', { name: 'Enable AI Scribe' })).toBe(
      null
    )
    await userEvent.click(toggle)
    await waitFor(() => {
      expect(toggle).toBeChecked()
    })
    expect(settings.settings()).toEqual({
      'ai.label-categorization.enabled': 'true'
    })
  })

  it('has no AI option without the AI capability', async () => {
    const server = makeFakeJmapServer({
      capabilities: FAKE_LINAGORA_CAPABILITIES
    })
    installFakeSettings(server)
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    await screen.findByRole('switch', { name: 'Enable thread' })
    expect(
      screen.queryByRole('switch', { name: 'Enable label categorisation' })
    ).toBe(null)
  })

  it('hides the AI assistant on request, when the server has one', async () => {
    window.localStorage.clear()
    const server = makeFakeJmapServer({
      capabilities: {
        'com:linagora:params:jmap:aibot': {
          scribeEndpoint: 'https://scribe.example.test/chat'
        }
      }
    })
    renderWithProviders(
      <PreferencesSettings section={preferencesSection()} />,
      { jmapServer: server, withJmapSession: true }
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Enable AI Scribe'
    })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(
      window.localStorage.getItem('twake-mail.preferences.ai-scribe')
    ).toBe('false')
    window.localStorage.clear()
  })
})
