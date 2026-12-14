import { LoginPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { expect, test } from '../support/fixtures'
import type { JmapClient } from '../support/jmap'

/** The `Sender` of the email `subject` that `jmap`'s user received, null when it has none */
async function receivedSender(
  jmap: JmapClient,
  subject: string
): Promise<unknown> {
  const email = await jmap.waitForEmail({ subject })
  const got = await jmap.call('Email/get', {
    ids: [email.id],
    properties: ['from', 'sender']
  })
  const [received] = got.list as { sender: unknown }[]
  return received?.sender ?? null
}

test.describe('SND the Sender header of the messages of a team mailbox', () => {
  test('SND-01 a message sent as a team mailbox names its writer in Sender, shown under From', async ({
    page,
    user,
    users,
    jmapFor
  }) => {
    const bob = await users.create({ prefix: 'bob' })
    const team = await users.createTeamMailbox({ members: [user] })

    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    // From the user's own address: no Sent by line, no anonymous sending
    await expect(composer.root.getByTestId('composer-sent-by')).toBeHidden()
    await composer.chooseIdentity(team.email)
    const sentBy = composer.root.getByRole('status', { name: 'Sent by' })
    await expect(sentBy).toContainText(user.email)
    await expectNoA11yViolations(page)
    await composer.fill({
      to: [bob.email],
      subject: 'Signed by the writer',
      body: 'Hi'
    })
    await composer.send()

    await expect(mailbox.toast).toContainText(
      'Message has been sent successfully'
    )
    expect(await receivedSender(jmapFor(bob), 'Signed by the writer')).toEqual([
      expect.objectContaining({ email: user.email })
    ])
  })

  test('SND-02 "Send anonymously" in the More menu hides the Sent by line and leaves Sender out', async ({
    page,
    user,
    users,
    jmapFor
  }) => {
    const bob = await users.create({ prefix: 'bob' })
    const team = await users.createTeamMailbox({ members: [user] })

    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    // Offered as a team mailbox only
    const ownItems = await composer.openMoreMenu()
    await expect(ownItems.filter({ hasText: 'Send anonymously' })).toHaveCount(
      0
    )
    await page.keyboard.press('Escape')
    await composer.chooseIdentity(team.email)
    await composer.fill({
      to: [bob.email],
      subject: 'Anonymous from the menu',
      body: 'Hi'
    })
    await composer.openMoreMenu()
    const item = page.getByTestId('composer-send-anonymously-item')
    await expect(item).toHaveAttribute('aria-checked', 'false')
    await item.click()

    await expect(mailbox.toast).toContainText('Send anonymously is enabled')
    await expect(composer.root.getByTestId('composer-sent-by')).toBeHidden()
    await composer.send()
    expect(await receivedSender(jmapFor(bob), 'Anonymous from the menu')).toBe(
      null
    )
  })

  test('SND-03 the cross of the Sent by line sends anonymously, the focus on the More button', async ({
    page,
    user,
    users,
    jmapFor
  }) => {
    const bob = await users.create({ prefix: 'bob' })
    const team = await users.createTeamMailbox({ members: [user] })

    const mailbox = await new LoginPage(page).loginAs(user)
    const composer = await mailbox.compose()
    await composer.chooseIdentity(team.email)
    await composer.fill({
      to: [bob.email],
      subject: 'Anonymous from the cross',
      body: 'Hi'
    })
    const cross = composer.root.getByTestId('composer-hide-sent-by-button')
    await expect(cross).toHaveAccessibleName('Send anonymously')
    await cross.click()

    await expect(composer.root.getByTestId('composer-sent-by')).toBeHidden()
    await expect(composer.moreButton).toBeFocused()
    await composer.openMoreMenu()
    await expect(
      page.getByTestId('composer-send-anonymously-item')
    ).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')
    await composer.send()
    expect(await receivedSender(jmapFor(bob), 'Anonymous from the cross')).toBe(
      null
    )
  })

  test('SND-04 "Always send anonymously as a team mailbox" makes a new team message anonymous', async ({
    page,
    user,
    users,
    jmap,
    jmapFor
  }) => {
    const bob = await users.create({ prefix: 'bob' })
    const team = await users.createTeamMailbox({ members: [user] })

    const mailbox = await new LoginPage(page).loginAs(user)
    const settings = await mailbox.openSettings()
    await settings.open('preferences')
    const toggle = page
      .getByTestId('anonymous-team-setting-toggle')
      .getByRole('switch')
    await expect(toggle).not.toBeChecked()
    await toggle.click()
    // Checked at once and kept, never greyed: no blink while it is saved
    await expect(toggle).toBeChecked()
    await expect(toggle).toBeEnabled()
    await expect
      .poll(
        async () =>
          (
            await jmap.call('Settings/get', { ids: null }, [
              'com:linagora:params:jmap:settings'
            ])
          ).list
      )
      .toEqual([
        expect.objectContaining({
          settings: expect.objectContaining({
            'team-mailbox.send.anonymously': 'true'
          })
        })
      ])
    await expect(toggle).toBeChecked()
    await expectNoA11yViolations(page)
    await settings.backToMail()

    const composer = await mailbox.compose()
    await composer.chooseIdentity(team.email)
    await expect(composer.root.getByTestId('composer-sent-by')).toBeHidden()
    await composer.fill({
      to: [bob.email],
      subject: 'Anonymous by default',
      body: 'Hi'
    })
    await composer.send()
    expect(await receivedSender(jmapFor(bob), 'Anonymous by default')).toBe(
      null
    )
  })

  test('SND-05 the reading view names who sent an email for its author, and no one else', async ({
    page,
    user,
    jmap
  }) => {
    const eml = (subject: string, sender: string): Buffer =>
      Buffer.from(
        [
          'From: Communication <communication@example.com>',
          `Sender: ${sender}`,
          `To: ${user.email}`,
          `Subject: ${subject}`,
          'Date: Thu, 03 Dec 2026 10:00:00 +0000',
          `Message-ID: <${subject.replaceAll(' ', '-')}@example.com>`,
          'Content-Type: text/plain; charset=utf-8',
          '',
          'Hello'
        ].join('\r\n')
      )
    await jmap.importEmlContent(
      eml('Press briefing', 'Carol Petit <carol@example.com>')
    )
    await jmap.importEmlContent(eml('Own words', 'communication@example.com'))

    const mailbox = await new LoginPage(page).loginAs(user)
    await mailbox.emailRow('Press briefing').click()
    await expect(
      page.getByTestId('conversation-message-sender-header')
    ).toHaveText(/^Sent by:\s*Carol Petit <carol@example.com>$/)
    await expectNoA11yViolations(page)

    await page.goBack()
    await mailbox.emailRow('Own words').click()
    await expect(page.getByTestId('conversation-message-sender')).toBeVisible()
    await expect(
      page.getByTestId('conversation-message-sender-header')
    ).toBeHidden()
  })
})
