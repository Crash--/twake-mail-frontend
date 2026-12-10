import type { Locator, Page } from '@playwright/test'

import { LoginPage, type MailboxPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { expect, test } from '../support/fixtures'

/** Widths in CSS pixels: no horizontal scrolling of the page nor of its main content */
async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('[data-testid="main-content"]')
    return {
      page:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      main: main === null ? 0 : main.scrollWidth - main.clientWidth
    }
  })
  expect(overflow).toEqual({ page: 0, main: 0 })
}

/** Settings > Preferences > Reading pane, then back to the mail */
async function setReadingPane(
  page: Page,
  mailbox: MailboxPage,
  position: 'none' | 'right' | 'below'
): Promise<void> {
  const settings = await mailbox.openSettings()
  await settings.open('preferences')
  const choice = page.getByTestId(`reading-pane-setting-${position}`)
  await choice.click()
  await expect(choice).toBeChecked()
  await settings.backToMail()
}

const LONG_SUBJECT =
  'Quarterly report about the budget review and the planning of the next release cycle with a supercalifragilisticexpialidocious word'

test.describe('RESP responsive layout', () => {
  // The reading view of a single email: the "Thread" setting off
  test.use({ emailsOneByOne: true })

  for (const viewport of [
    { width: 320, height: 640 },
    { width: 640, height: 400 }
  ]) {
    test.describe(`at ${viewport.width} px`, () => {
      test.use({ viewport })

      test(`RESP-01 the screens reflow at ${viewport.width} px without horizontal scrolling`, { tag: '@desktop-only' }, async ({
        page,
        user,
        jmap
      }) => {
        // A browser window zoomed to 400 % (320 px) or 200 % (640 px): the
        // phone and tablet projects have their own screens
        await jmap.sendEmail({
          to: user.email,
          subject: LONG_SUBJECT,
          text: 'Hello'
        })
        // The memory backend does not find long subjects: wait for a short one
        await jmap.sendEmail({
          to: user.email,
          subject: 'marker',
          text: 'Hello'
        })
        await jmap.waitForEmail({ subject: 'marker' })

        const login = await new LoginPage(page).goto()
        await expectNoHorizontalScroll(page)
        const mailbox = await login.loginAs(user)

        await expect(mailbox.emailRow(LONG_SUBJECT)).toBeVisible()
        await expectNoHorizontalScroll(page)
        await expectNoA11yViolations(page)

        await mailbox.showFolders()
        await expectNoHorizontalScroll(page)
        await mailbox.hideFolders()

        const email = await mailbox.openEmail(LONG_SUBJECT)
        await expect(email.from).toContainText(user.email)
        // The tooltip of the menu button, focused when the drawer closed,
        // fades out: axe would measure it half transparent
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        await expectNoHorizontalScroll(page)
        await expectNoA11yViolations(page)
      })
    })
  }

  test('RESP-02 the folder drawer keeps the focus and gives it back', { tag: '@touch-only' }, async ({
    page,
    user
  }) => {
    const mailbox = await new LoginPage(page).loginAs(user)
    const drawerHasFocus = (): Promise<boolean> =>
      page.evaluate(
        () =>
          document
            .querySelector('[data-testid="mailbox-drawer"]')
            ?.contains(document.activeElement) ?? false
      )

    await mailbox.folderMenuButton.click()
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
    await expect.poll(drawerHasFocus).toBe(true)
    await expectNoA11yViolations(page)
    for (let presses = 0; presses < 15; presses += 1) {
      await page.keyboard.press('Tab')
      expect(await drawerHasFocus()).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(mailbox.folderDrawer).toBeHidden()
    await expect(mailbox.folderMenuButton).toBeFocused()

    await mailbox.folderMenuButton.click()
    await page.getByTestId('mailbox-drawer-close-button').click()
    await expect(mailbox.folderDrawer).toBeHidden()
    await expect(mailbox.folderMenuButton).toBeFocused()
  })

  test('RESP-03 the search sits under the bar of a phone, as tmail-flutter', { tag: '@phone-only' }, async ({
    page,
    user
  }) => {
    await new LoginPage(page).loginAs(user)

    const input = page.getByTestId('search-input')
    const bar = await page.getByTestId('top-bar').boundingBox()
    const field = await input.boundingBox()
    if (bar === null || field === null) throw new Error('No bar nor search')
    expect(field.y).toBeGreaterThan(bar.y + 40)
    await input.click()
    await expect(input).toBeFocused()
    await expectNoA11yViolations(page)

    // Escape closes the suggestions (the quick filters alone under an
    // empty field), the field keeps the focus
    const quickFilters = page.getByTestId('quick-search-filters')
    await expect(quickFilters).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(quickFilters).toBeHidden()
    await expect(input).toBeFocused()
  })

  // twake-mui's inputs are 16 px under `md` (769 px) and 14 px from it,
  // whatever the pointer: a tablet or a phone held sideways stay at 14 px
  test('RESP-07 on a phone the fields are 16 px, so that iOS Safari does not zoom into them', { tag: '@phone-only' }, async ({
    page,
    user
  }) => {
    const fontSize = async (locator: Locator): Promise<number> =>
      Number.parseFloat(
        await locator.evaluate(element => getComputedStyle(element).fontSize)
      )
    const mailbox = await new LoginPage(page).loginAs(user)
    // A field of twake-mui that Mail does not size itself
    expect(await fontSize(page.getByTestId('search-input'))).toBeGreaterThanOrEqual(16)
    // The folder search of the drawer, whose theme has wide-screen breakpoints
    await page.getByTestId('mobile-mailbox-menu-button').click()
    await page.getByTestId('mailbox-search-button').click()
    expect(
      await fontSize(page.getByTestId('mailbox-search-input'))
    ).toBeGreaterThanOrEqual(16)
    // The first Escape closes the folder search, the second the drawer
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mailbox-drawer')).toBeHidden()

    const composer = await mailbox.compose()
    await expect(composer.editor).toBeVisible()
    // The editor is the editable node itself, the one iOS looks at
    await expect(composer.editor).toHaveAttribute('contenteditable', 'true')
    for (const field of [
      composer.editor,
      composer.recipientInput('to'),
      composer.subjectInput
    ]) {
      expect(await fontSize(field)).toBeGreaterThanOrEqual(16)
    }

    await composer.editor.click()
    await page.keyboard.press('Control+K')
    const dialog = page.getByRole('dialog', { name: 'Insert link' })
    await expect(dialog).toBeVisible()
    for (const testId of ['link-dialog-text-input', 'link-dialog-url-input']) {
      expect(await fontSize(dialog.getByTestId(testId))).toBeGreaterThanOrEqual(16)
    }
  })

  test('RESP-09 the Compose button folds to its icon while the list scrolls, and unfolds once it stops', { tag: '@touch-only' }, async ({
    page,
    user,
    jmap
  }) => {
    for (let index = 1; index <= 20; index += 1) {
      await jmap.createEmailIn((await jmap.findMailboxByRole('inbox')).id, {
        subject: `Row ${index}`
      })
    }
    const mailbox = await new LoginPage(page).loginAs(user)
    await expect(mailbox.emailRow('Row 20')).toBeVisible()
    const button = mailbox.composeButton
    const widthOverHeight = async (): Promise<number> => {
      const box = await button.boundingBox()
      return Math.round((box?.width ?? 0) - (box?.height ?? 0))
    }
    // Extended: the label is beside the icon
    await expect.poll(widthOverHeight).toBeGreaterThan(20)

    const row = await mailbox.emailRow('Row 18').boundingBox()
    await page.mouse.move(100, (row?.y ?? 300) + 10)
    // One step every 100 ms, under the idle delay: the button stays folded
    // while the steps go on, and is measured then, once the fold is drawn.
    // The wait is the cadence of the scrolling itself, not a wait for a state
    let folded = Number.NaN
    let foldedHeight = Number.NaN
    for (let step = 0; step < 10; step += 1) {
      await page.mouse.wheel(0, 30)
      await page.waitForTimeout(100)
      if (step === 7) {
        await expect(button).toHaveAccessibleName('Compose')
        folded = await widthOverHeight()
        foldedHeight = Math.round((await button.boundingBox())?.height ?? 0)
      }
    }
    // The label has slid away: the button is a 48 px square
    expect(folded).toBe(0)
    expect(foldedHeight).toBe(48)
    await expect.poll(widthOverHeight).toBeGreaterThan(20)

    // Back from an email, the list scrolls back to where it was: that is
    // no scrolling by the user, the button never folds
    const email = await mailbox.openEmail('Row 10')
    await page.evaluate(() => {
      const seen = { folded: false }
      Object.assign(window, { e2eFabFolds: seen })
      const watch = (): void => {
        const box = document
          .querySelector('[data-testid="compose-email-button"]')
          ?.getBoundingClientRect()
        if (box !== undefined && box.width - box.height < 20) {
          seen.folded = true
        }
        requestAnimationFrame(watch)
      }
      requestAnimationFrame(watch)
    })
    await email.back()
    await expect(mailbox.emailRow('Row 10')).toBeVisible()
    // An absence has no state to wait for: the watch lasts long enough for a
    // late restore of the scroll, twice the idle delay
    await page.waitForTimeout(600)
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { e2eFabFolds: { folded: boolean } })
            .e2eFabFolds.folded
      )
    ).toBe(false)
  })

  test.describe('on a large tablet', () => {
    test.use({ viewport: { width: 1024, height: 768 } })

    test('RESP-04 the list stays beside the email being read', { tag: '@desktop-only' }, async ({
      page,
      user,
      jmap
    }) => {
      await jmap.sendEmail({ to: user.email, subject: 'first', text: 'one' })
      await jmap.waitForEmail({ subject: 'first' })
      await jmap.sendEmail({ to: user.email, subject: 'second', text: 'two' })
      await jmap.waitForEmail({ subject: 'second' })
      const mailbox = await new LoginPage(page).loginAs(user)
      await expect(page.getByTestId('email-view-empty')).toBeVisible()

      const email = await mailbox.openEmail('first')

      await expect(mailbox.emailRow('second')).toBeVisible()
      await expect(mailbox.emailRow('first').getByRole('link')).toHaveAttribute(
        'aria-current',
        'true'
      )
      await expectNoA11yViolations(page)

      await email.backButton.click()
      await expect(email.root).toBeHidden()
      await expect(page.getByTestId('email-view-empty')).toBeVisible()
      await expect(mailbox.emailRow('first').getByRole('link')).toBeFocused()
    })
  })

  test.describe('on a phone held sideways', () => {
    test.use({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true
    })

    test('RESP-05 the list and the email work in landscape', { tag: '@desktop-only' }, async ({
      page,
      user,
      jmap
    }) => {
      await jmap.sendEmail({
        to: user.email,
        subject: 'sideways',
        text: 'Hello'
      })
      await jmap.waitForEmail({ subject: 'sideways' })
      const mailbox = await new LoginPage(page).loginAs(user)

      const email = await mailbox.openEmail('sideways')
      await expect(email.body()).toContainText('Hello')
      await expectNoHorizontalScroll(page)
      await email.back()
      await expect(mailbox.emailRow('sideways')).toBeVisible()
    })

    test('RESP-08 past md on a touch screen, the fields of the composer stay 16 px, so that iOS Safari does not zoom into them', { tag: '@desktop-only' }, async ({
      page,
      user
    }) => {
      const mailbox = await new LoginPage(page).loginAs(user)
      expect(
        await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
      ).toBe(true)
      const composer = await mailbox.compose()
      await expect(composer.editor).toBeVisible()
      for (const field of [
        composer.editor,
        composer.recipientInput('to'),
        composer.subjectInput
      ]) {
        const fontSize = await field.evaluate(
          element => getComputedStyle(element).fontSize
        )
        expect(Number.parseFloat(fontSize)).toBeGreaterThanOrEqual(16)
      }
    })
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 789 } })

    test('RESP-10 on the right of the inbox, the list stays beside the email being read, and goes away again without a reload', { tag: '@desktop-only' }, async ({
      page,
      user,
      jmap
    }) => {
      await jmap.sendEmail({ to: user.email, subject: 'first', text: 'one' })
      await jmap.waitForEmail({ subject: 'first' })
      await jmap.sendEmail({ to: user.email, subject: 'second', text: 'two' })
      await jmap.waitForEmail({ subject: 'second' })
      const mailbox = await new LoginPage(page).loginAs(user)

      // No reading pane by default: the email takes the place of the list
      let email = await mailbox.openEmail('first')
      await expect(mailbox.emailRow('second')).toBeHidden()
      await email.back()

      await setReadingPane(page, mailbox, 'right')
      await expect(page.getByTestId('email-view-empty')).toBeVisible()
      email = await mailbox.openEmail('first')
      await expect(mailbox.emailRow('second')).toBeVisible()
      await expect(mailbox.emailRow('first').getByRole('link')).toHaveAttribute(
        'aria-current',
        'true'
      )
      const row = await mailbox.emailRow('second').boundingBox()
      expect(row?.width).toBeLessThanOrEqual(375)
      await expectNoA11yViolations(page)

      await email.backButton.click()
      await expect(email.root).toBeHidden()
      await expect(page.getByTestId('email-view-empty')).toBeVisible()
      await expect(mailbox.emailRow('first').getByRole('link')).toBeFocused()

      await setReadingPane(page, mailbox, 'none')
      await mailbox.openEmail('second')
      await expect(mailbox.emailRow('first')).toBeHidden()
    })

    test('RESP-11 below the inbox, the list keeps the whole width above the email being read, and stays so after a reload', { tag: '@desktop-only' }, async ({
      page,
      user,
      jmap
    }) => {
      await jmap.sendEmail({ to: user.email, subject: 'first', text: 'one' })
      await jmap.waitForEmail({ subject: 'first' })
      await jmap.sendEmail({ to: user.email, subject: 'second', text: 'two' })
      await jmap.waitForEmail({ subject: 'second' })
      const mailbox = await new LoginPage(page).loginAs(user)

      await setReadingPane(page, mailbox, 'below')
      const email = await mailbox.openEmail('second')
      await expect(mailbox.emailRow('first')).toBeVisible()
      const listRow = await mailbox.emailRow('first').boundingBox()
      const separator = await page
        .getByTestId('list-pane-separator')
        .boundingBox()
      const reading = await email.root.boundingBox()
      if (!listRow || !separator || !reading) {
        throw new Error('The list, the separator or the email is not shown')
      }
      expect(listRow.width).toBeGreaterThan(375)
      expect(separator.width).toBeGreaterThan(separator.height)
      expect(reading.y).toBeGreaterThanOrEqual(separator.y)
      await expectNoA11yViolations(page)

      // The choice stays in this browser: a reload asks the password again
      // (basic mode keeps it in memory), then opens the same layout
      await page.reload()
      await new LoginPage(page).loginAfterReload(user)
      await expect(mailbox.emailRow('first')).toBeVisible()
      await expect(email.root).toBeVisible()
      await expect(page.getByTestId('list-pane-separator')).toBeVisible()
    })

    test('RESP-06 without the platform, the bar of tmail-flutter holds the logotype and the account, the search starts the page under it', { tag: '@desktop-only' }, async ({
      page,
      user
    }) => {
      const mailbox = await new LoginPage(page).loginAs(user)

      const bar = await page.getByTestId('twake-bar').boundingBox()
      const search = await page.getByTestId('search-bar').boundingBox()
      const toolbar = await page.getByTestId('list-toolbar').boundingBox()
      const account = await page
        .getByTestId('account-menu-button')
        .boundingBox()
      const sidebar = await page.getByTestId('mailbox-tree').boundingBox()

      if (!bar || !search || !toolbar || !account || !sidebar) {
        throw new Error('A part of the top of the page is not shown')
      }
      // Full width above the sidebar and the body, 48 px high
      expect(bar.x).toBe(0)
      expect(bar.width).toBe(1440)
      expect(Math.abs(bar.height - 48)).toBeLessThanOrEqual(1)
      expect(sidebar.y).toBeGreaterThanOrEqual(bar.y + bar.height)
      // The initial of the user is in the bar, the search in the page under it
      expect(
        Math.abs(account.y + account.height / 2 - (bar.y + bar.height / 2))
      ).toBeLessThan(8)
      expect(search.y).toBeGreaterThanOrEqual(bar.y + bar.height)
      expect(search.width).toBeLessThanOrEqual(820)
      // The list toolbar is under the search
      expect(toolbar.y).toBeGreaterThanOrEqual(search.y + search.height)
      await expect(mailbox.selectionToolbar).toBeHidden()
      await expectNoA11yViolations(page)
    })
  })
})
