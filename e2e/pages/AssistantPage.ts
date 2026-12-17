import { expect, type Locator, type Page } from '@playwright/test'

/** The origin `ASSISTANT_API_URL` has in docker/app-env-oidc.js: no real Harness */
export const HARNESS_ORIGIN = 'https://harness.assistant.test'

export interface HarnessReply {
  answer: string
  pending_call?: { id: string; request: string }
}

/**
 * The assistant of the search row (`ASSISTANT_API_URL`, OIDC sign-in): its button, the
 * field that replaces the search, and the Allow / Refuse of an action that waits. The
 * Harness is answered by `stubHarness`, no real one in the stack.
 * No Patrol counterpart (web app only).
 */
export class AssistantPage {
  readonly page: Page
  readonly button: Locator
  readonly input: Locator
  readonly closeButton: Locator
  readonly conversation: Locator
  readonly allowButton: Locator
  readonly refuseButton: Locator
  /** The `Authorization` headers the stub saw, by path */
  readonly requests: { path: string; authorization: string }[] = []

  constructor(page: Page) {
    this.page = page
    this.button = page.getByTestId('assistant-button')
    this.input = page.getByTestId('assistant-input')
    this.closeButton = page.getByTestId('assistant-close')
    this.conversation = page.getByRole('region', {
      name: 'Conversation with the assistant'
    })
    this.allowButton = page.getByTestId('assistant-allow')
    this.refuseButton = page.getByTestId('assistant-refuse')
  }

  /** Answers the Harness: CORS preflights, `/v1/chat` and the pending call decisions */
  async stubHarness(replies: {
    chat: HarnessReply
    approve: HarnessReply
    refuse: HarnessReply
  }): Promise<void> {
    const cors = {
      'access-control-allow-origin': new URL(this.page.url() || 'about:blank')
        .origin,
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'content-type': 'application/json'
    }
    const byPath: Record<string, HarnessReply> = {
      '/v1/chat': replies.chat,
      '/v1/pending-calls/pc-1/approve': replies.approve,
      '/v1/pending-calls/pc-1/refuse': replies.refuse
    }
    await this.page.route(`${HARNESS_ORIGIN}/**`, async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      // The origin is the one of the app, which the browser sends itself
      const headers = {
        ...cors,
        'access-control-allow-origin':
          request.headers().origin ?? cors['access-control-allow-origin']
      }
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers })
        return
      }
      this.requests.push({
        path,
        authorization: request.headers().authorization ?? ''
      })
      const reply = byPath[path]
      if (reply === undefined) {
        await route.fulfill({ status: 404, headers, body: '{}' })
        return
      }
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          session_id: 'sess-1',
          model: 'twake-assistant',
          ...reply
        })
      })
    })
  }

  async open(): Promise<void> {
    await this.button.click()
    await expect(this.input).toBeFocused()
  }

  /** Types the sentence and sends it with Enter */
  async send(sentence: string): Promise<void> {
    await this.page.keyboard.type(sentence)
    await this.page.keyboard.press('Enter')
  }
}
