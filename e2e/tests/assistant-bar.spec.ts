import type { Page } from '@playwright/test'

import { AssistantPage, LoginPage } from '../pages'
import { expectNoA11yViolations } from '../support/a11y'
import { expect, test } from '../support/fixtures'

/**
 * The assistant of the search row, against a Harness stubbed in the browser
 * (`page.route`): the `oidc` suite (support/suites.ts), where `ASSISTANT_API_URL` is set
 * (docker/app-env-oidc.js) and the sign-in gives the bearer token the Harness expects.
 *
 *   E2E_OIDC=1 E2E_APP_ENV=docker/app-env-oidc.js ./scripts/start.sh
 *   E2E_SUITE=oidc npx playwright test tests/assistant-bar.spec.ts
 */

const SENTENCE = 'Move this week newsletters to Newsletters'
const PENDING = { id: 'pc-1', request: 'Move 4 emails to Newsletters?' }

async function openAssistant(page: Page): Promise<AssistantPage> {
  const assistant = new AssistantPage(page)
  // The app origin is known once a page is loaded: sign in first, then stub
  await new LoginPage(page).loginWithDex()
  await assistant.stubHarness({
    chat: {
      answer: 'I found 4 newsletters. Move them?',
      pending_call: PENDING
    },
    approve: { answer: 'Done: 4 emails moved to Newsletters.' },
    refuse: { answer: 'Fine, nothing was moved.' }
  })
  return assistant
}

test.describe('ASSIST the assistant of the search row', () => {
  test('ASSIST-01 the button opens the assistant in place of the search, Escape brings the search back with the focus on the button', async ({
    page
  }) => {
    const assistant = await openAssistant(page)

    await expect(assistant.button).toHaveAccessibleName('Ask the assistant')
    await expect(assistant.button).toHaveAttribute('aria-expanded', 'false')
    await assistant.open()
    await expect(assistant.button).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')

    await expect(assistant.input).toHaveCount(0)
    await expect(assistant.button).toBeFocused()
    await expect(assistant.button).toHaveAttribute('aria-expanded', 'false')
  })

  test('ASSIST-02 a sentence sent with the keyboard shows the answer and, for an action that waits, Allow and Refuse', async ({
    page
  }) => {
    const assistant = await openAssistant(page)
    await assistant.open()

    await assistant.send(SENTENCE)

    await expect(
      assistant.conversation.getByRole('group', { name: 'You' })
    ).toContainText(SENTENCE)
    // The answer then the action that waits for the user, in one group
    const reply = assistant.conversation.getByRole('group', {
      name: 'Assistant'
    })
    await expect(reply).toContainText('I found 4 newsletters')
    await expect(reply).toContainText(PENDING.request)
    await expect(assistant.allowButton).toBeVisible()
    await expect(assistant.refuseButton).toBeVisible()
    expect(assistant.requests).toEqual([
      { path: '/v1/chat', authorization: expect.stringMatching(/^Bearer .+/) }
    ])
  })

  test('ASSIST-03 Allow approves the action and shows the final answer', async ({
    page
  }) => {
    const assistant = await openAssistant(page)
    await assistant.open()
    await assistant.send(SENTENCE)

    await assistant.allowButton.click()

    await expect(assistant.conversation).toContainText(
      'Done: 4 emails moved to Newsletters.'
    )
    await expect(assistant.allowButton).toHaveCount(0)
    expect(assistant.requests.map(request => request.path)).toEqual([
      '/v1/chat',
      '/v1/pending-calls/pc-1/approve'
    ])
  })

  test('ASSIST-04 axe on the open assistant with its panel and its actions', async ({
    page
  }) => {
    const assistant = await openAssistant(page)
    await assistant.open()
    await assistant.send(SENTENCE)
    await expect(assistant.allowButton).toBeVisible()

    await expectNoA11yViolations(page)
  })
})
