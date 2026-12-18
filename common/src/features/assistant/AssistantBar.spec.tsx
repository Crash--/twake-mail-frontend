import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { AuthService } from '@common/features/auth/types'
import { makeFakeOidcAuthService } from '@common/testing/makeFakeAuthService'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { AssistantBar } from './AssistantBar'

const API = 'https://assistant.example.com'

const PENDING_CALL = {
  id: 'call-1',
  tool: 'mail_archive',
  contract: 'mail.archive',
  domain: 'mail',
  level: 'write',
  reasons: ['moves emails'],
  request: 'Archive the 3 emails from Bob?',
  created_at: '2026-12-17T10:00:00Z',
  expires_at: '2026-12-17T10:10:00Z'
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function answer(text: string, extra: Record<string, unknown> = {}): Response {
  return json({ session_id: 's1', answer: text, model: 'm', ...extra })
}

interface HarnessCall {
  url: string
  init: RequestInit
}

const originalFetch = globalThis.fetch

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

/** The harness at the boundary: answers in order, whatever is asked */
function mockHarness(...responses: (Response | Error)[]): {
  calls: HarnessCall[]
} {
  const calls: HarnessCall[] = []
  const queue = [...responses]
  globalThis.fetch = jest.fn((input, init) => {
    calls.push({ url: urlOf(input), init: init ?? {} })
    const next = queue.shift()
    if (next === undefined) return Promise.reject(new Error('unexpected'))
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next)
  })
  return { calls }
}

function bodyOf(call: HarnessCall | undefined): unknown {
  const body = call?.init.body
  return typeof body === 'string' ? JSON.parse(body) : undefined
}

function renderBar(
  authService: AuthService = makeFakeOidcAuthService()
): ReturnType<typeof renderWithProviders> {
  return renderWithProviders(
    <AssistantBar apiUrl={API}>
      <input aria-label="Search emails" role="combobox" />
    </AssistantBar>,
    { authService, withJmapSession: true }
  )
}

async function openBar(): Promise<void> {
  await userEvent.click(await screen.findByTestId('assistant-button'))
}

async function ask(text: string): Promise<void> {
  await userEvent.type(screen.getByTestId('assistant-input'), `${text}{Enter}`)
}

/** jsdom lays nothing out and has no scrollIntoView: the call is what we can see */
const scrollIntoView = jest.fn()

beforeEach(() => {
  scrollIntoView.mockClear()
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  globalThis.fetch = originalFetch
})

type Release = (response: Response | Error) => Promise<void>

/** A harness that answers the next call only when told to, to act while it works */
function mockPendingHarness(): { calls: HarnessCall[]; release: Release } {
  const calls: HarnessCall[] = []
  const resolvers: ((response: Response | Error) => void)[] = []
  globalThis.fetch = jest.fn((input, init) => {
    calls.push({ url: urlOf(input), init: init ?? {} })
    return new Promise<Response>((resolve, reject) => {
      resolvers.push(next =>
        next instanceof Error ? reject(next) : resolve(next)
      )
    })
  })
  const release: Release = async response => {
    await act(async () => {
      resolvers.shift()?.(response)
      await Promise.resolve()
    })
  }
  return { calls, release }
}

function panel(): HTMLElement {
  return screen.getByRole('region', {
    name: 'Conversation with the assistant'
  })
}

/**
 * The text as the visible conversation shows it: the hidden announcer repeats
 * the latest answer, so what the status says is left out
 */
function visibleMatches(text: string | RegExp): HTMLElement[] {
  return within(panel())
    .queryAllByText(text)
    .filter(element => element.closest('[role="status"]') === null)
}

function visibleText(text: string | RegExp): Promise<HTMLElement> {
  return waitFor(() => {
    const [only, ...others] = visibleMatches(text)
    if (only === undefined || others.length > 0) {
      throw new Error(`Expected one visible "${String(text)}"`)
    }
    return only
  })
}

function visibleTextNow(text: string | RegExp): HTMLElement {
  const [only, ...others] = visibleMatches(text)
  if (only === undefined || others.length > 0) {
    throw new Error(`Expected one visible "${String(text)}"`)
  }
  return only
}

/** The element the last scrollIntoView call was made on */
function lastScrolled(): unknown {
  return scrollIntoView.mock.contexts.at(-1)
}

describe('AssistantBar: opening and closing', () => {
  it('offers the assistant next to the search, with a name and a tooltip', async () => {
    renderBar()

    const button = await screen.findByRole('button', {
      name: 'Ask the assistant'
    })
    expect(button).toBe(screen.getByTestId('assistant-button'))
    expect(
      screen.getByRole('combobox', { name: 'Search emails' })
    ).toBeVisible()

    await userEvent.hover(button)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Ask the assistant'
    )
  })

  it('shows its button active while open (primary tint and icon) and as before when closed', async () => {
    renderBar()
    const closed = getComputedStyle(
      await screen.findByTestId('assistant-button')
    )
    const closedBackground = closed.backgroundColor
    const closedColor = closed.color
    expect(closedBackground).not.toMatch(/primary/)
    expect(closedColor).not.toMatch(/primary/)

    await openBar()
    const open = getComputedStyle(screen.getByTestId('assistant-button'))
    expect(open.backgroundColor).toMatch(/primary/)
    expect(open.color).toMatch(/primary/)

    await userEvent.click(screen.getByTestId('assistant-close'))
    const back = getComputedStyle(screen.getByTestId('assistant-button'))
    expect(back.backgroundColor).toBe(closedBackground)
    expect(back.color).toBe(closedColor)
  })

  it('replaces the search with the assistant field, which takes the focus', async () => {
    renderBar()
    await openBar()

    const input = screen.getByRole('textbox', { name: 'Ask the assistant' })
    expect(input).toBe(screen.getByTestId('assistant-input'))
    expect(input).toHaveAttribute('placeholder', 'Sort and find emails…')
    expect(input).toHaveFocus()
    expect(screen.queryByRole('combobox', { name: 'Search emails' })).toBe(null)
  })

  it('brings the search back with the close button, and the focus to the assistant button', async () => {
    renderBar()
    await openBar()

    expect(screen.getByTestId('assistant-close')).toBe(
      screen.getByRole('button', { name: 'Close the assistant' })
    )
    await userEvent.click(screen.getByTestId('assistant-close'))

    expect(screen.queryByTestId('assistant-input')).toBe(null)
    expect(
      screen.getByRole('combobox', { name: 'Search emails' })
    ).toBeVisible()
    expect(screen.getByTestId('assistant-button')).toHaveFocus()
  })

  it('brings the search back with Escape, and the focus to the assistant button', async () => {
    renderBar()
    await openBar()

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByTestId('assistant-input')).toBe(null)
    expect(
      screen.getByRole('combobox', { name: 'Search emails' })
    ).toBeVisible()
    expect(screen.getByTestId('assistant-button')).toHaveFocus()
  })
})

describe('AssistantBar: a message', () => {
  it('posts the first message to /v1/chat with the authorization of the auth service', async () => {
    const { calls } = mockHarness(answer('Found 2 emails'))
    renderBar()
    await openBar()

    await ask('find the invoices')

    await visibleText('Found 2 emails')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe(`${API}/v1/chat`)
    expect(calls[0]?.init.method).toBe('POST')
    const headers = new Headers(calls[0]?.init.headers)
    expect(headers.get('Authorization')).toBe('Bearer token')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(bodyOf(calls[0])).toEqual({ message: 'find the invoices' })
  })

  it('sends nothing for an empty message', async () => {
    const { calls } = mockHarness(answer('never'))
    renderBar()
    await openBar()

    await userEvent.type(screen.getByTestId('assistant-input'), '   {Enter}')

    expect(calls).toHaveLength(0)
  })

  it('keeps the session of the last answer for the next messages', async () => {
    const { calls } = mockHarness(
      answer('One', { session_id: 's1' }),
      answer('Two', { session_id: 's2' }),
      answer('Three', { session_id: 's3' })
    )
    renderBar()
    await openBar()

    await ask('a')
    await visibleText('One')
    await ask('b')
    await visibleText('Two')
    await ask('c')
    await visibleText('Three')

    expect(bodyOf(calls[1])).toEqual({ message: 'b', session_id: 's1' })
    expect(bodyOf(calls[2])).toEqual({ message: 'c', session_id: 's2' })
  })

  it('shows a busy field and a progress while waiting, and empties the field when sent', async () => {
    let release: (response: Response) => void = () => undefined
    globalThis.fetch = jest.fn(
      () =>
        new Promise<Response>(resolve => {
          release = resolve
        })
    )
    renderBar()
    await openBar()

    await ask('sort my mail')

    const input = screen.getByTestId('assistant-input')
    expect(input).toHaveAttribute('aria-busy', 'true')
    expect(input).toHaveValue('')
    expect(screen.getByRole('progressbar')).toBeVisible()

    await act(async () => {
      release(answer('Sorted'))
      await Promise.resolve()
    })
    expect(await visibleText('Sorted')).toBeVisible()
    expect(screen.queryByRole('progressbar')).toBe(null)
    expect(screen.getByTestId('assistant-input')).not.toHaveAttribute(
      'aria-busy',
      'true'
    )
  })

  it('lists the exchange, the message of the user then the answer, and announces the answer', async () => {
    mockHarness(answer('Here are your invoices'))
    renderBar()
    await openBar()

    await ask('find the invoices')

    const reply = await visibleText('Here are your invoices')
    const message = visibleTextNow('find the invoices')
    expect(
      message.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const panel = screen.getByRole('region', {
      name: 'Conversation with the assistant'
    })
    expect(
      within(within(panel).getByRole('status')).getByText(
        'Here are your invoices'
      )
    ).toBeVisible()
  })
})

describe('AssistantBar: an action to approve', () => {
  it('shows the request of the pending call with Allow and Refuse', async () => {
    mockHarness(answer('I need your OK', { pending_call: PENDING_CALL }))
    renderBar()
    await openBar()

    await ask('archive Bob')

    expect(await visibleText(PENDING_CALL.request)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Allow' })).toBe(
      screen.getByTestId('assistant-allow')
    )
    expect(screen.getByRole('button', { name: 'Refuse' })).toBe(
      screen.getByTestId('assistant-refuse')
    )
  })

  it('falls back to the answer when the pending call has no request text', async () => {
    mockHarness(
      answer('Shall I archive them?', {
        pending_call: { ...PENDING_CALL, request: null }
      })
    )
    renderBar()
    await openBar()

    await ask('archive Bob')

    expect(await visibleText('Shall I archive them?')).toBeVisible()
    expect(screen.getByTestId('assistant-allow')).toBeVisible()
  })

  it('approves: posts to approve and shows the new answer', async () => {
    const { calls } = mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      answer('Done, 3 emails archived')
    )
    renderBar()
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-allow'))

    expect(await visibleText('Done, 3 emails archived')).toBeVisible()
    expect(calls[1]?.url).toBe(`${API}/v1/pending-calls/call-1/approve`)
    expect(calls[1]?.init.method).toBe('POST')
    expect(new Headers(calls[1]?.init.headers).get('Authorization')).toBe(
      'Bearer token'
    )
    expect(bodyOf(calls[1]) ?? {}).toEqual({})
    expect(screen.queryByTestId('assistant-allow')).toBe(null)
    expect(screen.queryByTestId('assistant-refuse')).toBe(null)
  })

  it('asks again when the approval raises another pending call', async () => {
    const { calls } = mockHarness(
      answer('first', { pending_call: PENDING_CALL }),
      answer('second', {
        pending_call: {
          ...PENDING_CALL,
          id: 'call-2',
          request: 'Trash them too?'
        }
      }),
      answer('All done')
    )
    renderBar()
    await openBar()
    await ask('go')
    await userEvent.click(await screen.findByTestId('assistant-allow'))

    expect(await visibleText('Trash them too?')).toBeVisible()
    await userEvent.click(screen.getByTestId('assistant-allow'))

    expect(await visibleText('All done')).toBeVisible()
    expect(calls[2]?.url).toBe(`${API}/v1/pending-calls/call-2/approve`)
  })

  it('refuses: posts {} to refuse, removes the buttons and notes the refusal', async () => {
    const { calls } = mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      json({ status: 'refused' })
    )
    renderBar()
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-refuse'))

    expect(await visibleText('Refused')).toBeVisible()
    expect(calls[1]?.url).toBe(`${API}/v1/pending-calls/call-1/refuse`)
    expect(bodyOf(calls[1])).toEqual({})
    expect(screen.queryByTestId('assistant-allow')).toBe(null)
    expect(screen.queryByTestId('assistant-refuse')).toBe(null)
  })

  it.each(['assistant-allow', 'assistant-refuse'])(
    'says the request is already answered or expired (409) on %s, and drops the buttons',
    async testId => {
      mockHarness(
        answer('I need your OK', { pending_call: PENDING_CALL }),
        json({}, 409)
      )
      renderBar()
      await openBar()
      await ask('archive Bob')
      await userEvent.click(await screen.findByTestId(testId))

      expect(await within(panel()).findByRole('alert')).toHaveTextContent(
        'This request was already answered or expired.'
      )
      expect(screen.queryByTestId('assistant-allow')).toBe(null)
      expect(screen.queryByTestId('assistant-refuse')).toBe(null)
    }
  )

  it('refreshes the emails and the mailboxes after an approved action answers, and the search results', async () => {
    mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      answer('Done')
    )
    const { queryClient } = renderBar()
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-allow'))
    await visibleText('Done')

    await waitFor(() => {
      const roots = invalidate.mock.calls.map(
        ([filters]) => filters?.queryKey?.[0]
      )
      expect(roots).toEqual(
        expect.arrayContaining(['email', 'mailbox', 'search'])
      )
    })
  })

  it('is no longer busy after a refusal: the user can write again', async () => {
    const { calls } = mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      json({ status: 'refused' }),
      answer('Sure')
    )
    renderBar()
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-refuse'))
    await visibleText('Refused')

    const input = screen.getByTestId('assistant-input')
    expect(input).not.toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('progressbar')).toBe(null)
    await ask('something else')
    expect(await visibleText('Sure')).toBeVisible()
    expect(calls).toHaveLength(3)
  })

  it('does not refresh the mail after a plain answer or a refusal', async () => {
    mockHarness(
      answer('Nothing to do'),
      answer('I need your OK', { pending_call: PENDING_CALL }),
      json({ status: 'refused' })
    )
    const { queryClient } = renderBar()
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
    await openBar()
    await ask('hello')
    await visibleText('Nothing to do')
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-refuse'))
    await visibleText('Refused')

    expect(invalidate).not.toHaveBeenCalled()
  })
})

describe('AssistantBar: errors', () => {
  it.each([
    [429, 'The assistant is busy, try again later.'],
    [403, 'Your assistant is not available for your account.'],
    [401, 'The assistant did not answer. Try again.'],
    [500, 'The assistant did not answer. Try again.']
  ])('announces %s as an alert', async (status, message) => {
    mockHarness(json({}, status))
    renderBar()
    await openBar()

    await ask('hello')

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByTestId('assistant-input')).not.toHaveAttribute(
      'aria-busy',
      'true'
    )
  })

  it('announces a network error as an alert, and lets the user try again', async () => {
    mockHarness(new TypeError('Failed to fetch'), answer('Back online'))
    renderBar()
    await openBar()

    await ask('hello')
    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'The assistant did not answer. Try again.'
    )

    await ask('hello again')
    expect(await visibleText('Back online')).toBeVisible()
  })

  it('sends nothing and shows the generic error when the user has no token', async () => {
    const authService = makeFakeOidcAuthService()
    const { calls } = mockHarness(answer('never'))
    renderBar(authService)
    await openBar()
    jest.mocked(authService.getAuthorizationHeader).mockResolvedValueOnce(null)

    await ask('hello')

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'The assistant did not answer. Try again.'
    )
    expect(calls).toHaveLength(0)
    expect(screen.getByTestId('assistant-input')).not.toHaveAttribute(
      'aria-busy',
      'true'
    )
  })

  it('shows the generic error when the auth service throws', async () => {
    const authService = makeFakeOidcAuthService()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const { calls } = mockHarness(answer('never'))
    renderBar(authService)
    await openBar()
    jest
      .mocked(authService.getAuthorizationHeader)
      .mockRejectedValueOnce(new Error('refresh failed'))

    await ask('hello')

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'The assistant did not answer. Try again.'
    )
    expect(calls).toHaveLength(0)
  })

  it('shows the same error when approving fails', async () => {
    mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      json({}, 429)
    )
    renderBar()
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-allow'))

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'The assistant is busy, try again later.'
    )
  })
})

describe('AssistantBar: new content scrolls into view', () => {
  it('scrolls to the start of the newest assistant item when an answer comes', async () => {
    mockHarness(answer('Here are your invoices'))
    renderBar()
    await openBar()

    await ask('find the invoices')
    await visibleText('Here are your invoices')

    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: 'start' })
    )
    expect(lastScrolled()).toBeInstanceOf(HTMLElement)
    expect(lastScrolled()).toHaveTextContent('Here are your invoices')
    expect(lastScrolled()).not.toHaveTextContent('find the invoices')
  })

  it('scrolls to the start of the approval request, with Allow and Refuse in the panel', async () => {
    mockHarness(answer('I need your OK', { pending_call: PENDING_CALL }))
    renderBar()
    await openBar()

    await ask('archive Bob')
    await screen.findByTestId('assistant-allow')

    expect(scrollIntoView).toHaveBeenLastCalledWith(
      expect.objectContaining({ block: 'start' })
    )
    expect(lastScrolled()).toHaveTextContent(PENDING_CALL.request)
    expect(panel()).toContainElement(screen.getByTestId('assistant-allow'))
    expect(panel()).toContainElement(screen.getByTestId('assistant-refuse'))
  })

  it('scrolls again to the answer that follows an approval', async () => {
    mockHarness(
      answer('I need your OK', { pending_call: PENDING_CALL }),
      answer('Done, 3 emails archived')
    )
    renderBar()
    await openBar()
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-allow'))
    await visibleText('Done, 3 emails archived')

    expect(lastScrolled()).toHaveTextContent('Done, 3 emails archived')
  })
})

describe('AssistantBar: closing keeps the conversation', () => {
  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    [
      'the close button',
      () => userEvent.click(screen.getByTestId('assistant-close'))
    ]
  ])(
    'shows the exchange again once reopened after %s',
    async (_name, close) => {
      mockHarness(answer('One'))
      renderBar()
      await openBar()
      await ask('first')
      await visibleText('One')

      await close()
      expect(screen.queryByTestId('assistant-input')).toBe(null)
      await openBar()

      expect(visibleTextNow('first')).toBeVisible()
      expect(visibleTextNow('One')).toBeVisible()
    }
  )

  it('continues the same session with the next message after reopening', async () => {
    const { calls } = mockHarness(answer('One'), answer('Two'))
    renderBar()
    await openBar()
    await ask('first')
    await visibleText('One')

    await userEvent.keyboard('{Escape}')
    await openBar()
    await ask('second')
    await visibleText('Two')

    expect(bodyOf(calls[1])).toEqual({ message: 'second', session_id: 's1' })
  })

  it('keeps a request that waits for the user over a close', async () => {
    mockHarness(answer('I need your OK', { pending_call: PENDING_CALL }))
    renderBar()
    await openBar()
    await ask('archive Bob')
    await screen.findByTestId('assistant-allow')

    await userEvent.keyboard('{Escape}')
    await openBar()

    expect(visibleTextNow(PENDING_CALL.request)).toBeVisible()
    expect(screen.getByTestId('assistant-allow')).toBeVisible()
  })

  it('starts over with "New conversation": the exchange and the session are cleared', async () => {
    const { calls } = mockHarness(answer('One'), answer('Fresh'))
    renderBar()
    await openBar()
    await ask('first')
    await visibleText('One')

    const button = within(panel()).getByRole('button', {
      name: 'New conversation'
    })
    expect(button).toBe(screen.getByTestId('assistant-new'))
    await userEvent.click(button)

    expect(visibleMatches('One')).toHaveLength(0)
    expect(visibleMatches('first')).toHaveLength(0)
    await ask('second')
    await visibleText('Fresh')
    expect(bodyOf(calls[1])).toEqual({ message: 'second' })
  })

  it('says "The assistant answered" when the answer comes while the bar is closed, and shows it once reopened', async () => {
    const { release } = mockPendingHarness()
    renderBar()
    await openBar()
    await ask('find the invoices')
    await userEvent.keyboard('{Escape}')

    await release(answer('Here are your invoices'))

    expect(
      (await screen.findAllByText('The assistant answered')).length
    ).toBeGreaterThanOrEqual(1)
    await openBar()
    expect(visibleTextNow('Here are your invoices')).toBeVisible()
  })

  it('says it too when the outcome of an Allow comes while the bar is closed', async () => {
    const { calls, release } = mockPendingHarness()
    renderBar()
    await openBar()
    await ask('archive Bob')
    await release(answer('I need your OK', { pending_call: PENDING_CALL }))
    await userEvent.click(await screen.findByTestId('assistant-allow'))
    await userEvent.keyboard('{Escape}')
    expect(calls).toHaveLength(2)

    await release(answer('Done, 3 emails archived'))

    expect(
      (await screen.findAllByText('The assistant answered')).length
    ).toBeGreaterThanOrEqual(1)
    await openBar()
    expect(visibleTextNow('Done, 3 emails archived')).toBeVisible()
  })

  it('says nothing of the sort while the bar is open', async () => {
    mockHarness(answer('One'))
    renderBar()
    await openBar()
    await ask('first')
    await visibleText('One')

    expect(screen.queryAllByText('The assistant answered')).toHaveLength(0)
  })
})

describe('AssistantBar: errors in the panel', () => {
  it('shows the error as an alert item of the assistant in the panel', async () => {
    mockHarness(json({}, 429))
    renderBar()
    await openBar()

    await ask('hello')

    const alert = await within(panel()).findByRole('alert')
    expect(alert).toHaveTextContent('The assistant is busy, try again later.')
    expect(
      within(panel()).getAllByRole('group', { name: 'Assistant' })
    ).not.toHaveLength(0)
  })

  it('gives the text back to the field after a failed send', async () => {
    mockHarness(new TypeError('Failed to fetch'))
    renderBar()
    await openBar()

    await ask('find the invoices')
    await within(panel()).findByRole('alert')

    expect(screen.getByTestId('assistant-input')).toHaveValue(
      'find the invoices'
    )
  })

  it('"Retry" sends the failed message again', async () => {
    const { calls } = mockHarness(
      new TypeError('Failed to fetch'),
      answer('Back online')
    )
    renderBar()
    await openBar()
    await ask('hello')
    await within(panel()).findByRole('alert')

    const retry = screen.getByRole('button', { name: 'Retry' })
    expect(retry).toBe(screen.getByTestId('assistant-retry'))
    await userEvent.click(retry)

    expect(await visibleText('Back online')).toBeVisible()
    expect(bodyOf(calls[1])).toEqual({ message: 'hello' })
    expect(within(panel()).queryByRole('alert')).toBe(null)
    expect(screen.queryByTestId('assistant-retry')).toBe(null)
  })

  it.each([
    ['assistant-allow', 'approve', answer('Done'), 'Done'],
    ['assistant-refuse', 'refuse', json({ status: 'refused' }), 'Refused']
  ])(
    '"Retry" sends the failed %s decision again',
    async (testId, path, outcome, text) => {
      const { calls } = mockHarness(
        answer('I need your OK', { pending_call: PENDING_CALL }),
        json({}, 500),
        outcome
      )
      renderBar()
      await openBar()
      await ask('archive Bob')
      await userEvent.click(await screen.findByTestId(testId))
      await within(panel()).findByRole('alert')

      await userEvent.click(screen.getByTestId('assistant-retry'))

      expect(await visibleText(text)).toBeVisible()
      expect(calls[2]?.url).toBe(`${API}/v1/pending-calls/call-1/${path}`)
    }
  )

  it('shows no toast besides the alert of the panel', async () => {
    mockHarness(json({}, 500))
    renderBar()
    await openBar()

    await ask('hello')

    await within(panel()).findByRole('alert')
    // The app toast region keeps an empty alert of its own: none says anything
    expect(
      screen.getAllByRole('alert').filter(alert => alert.textContent !== '')
    ).toHaveLength(1)
  })
})

describe('AssistantBar: while the assistant works', () => {
  it('says "Working…" in the live region of the panel, and changes the placeholder', async () => {
    const { release } = mockPendingHarness()
    renderBar()
    await openBar()

    await ask('sort my mail')

    expect(within(panel()).getByRole('status')).toHaveTextContent('Working…')
    expect(screen.getByTestId('assistant-input')).toHaveAttribute(
      'placeholder',
      'The assistant is working…'
    )

    await release(answer('Sorted'))
    await visibleText('Sorted')
    expect(within(panel()).getByRole('status')).not.toHaveTextContent(
      'Working…'
    )
    expect(screen.getByTestId('assistant-input')).toHaveAttribute(
      'placeholder',
      'Sort and find emails…'
    )
  })

  it('does nothing on Enter and keeps the text', async () => {
    const { calls } = mockPendingHarness()
    renderBar()
    await openBar()
    await ask('first')

    await userEvent.type(screen.getByTestId('assistant-input'), 'second{Enter}')

    expect(calls).toHaveLength(1)
    expect(screen.getByTestId('assistant-input')).toHaveValue('second')
  })
})

describe('AssistantBar: the empty panel', () => {
  const EXAMPLES = [
    "Move this week's newsletters to a folder",
    'Find the unread emails from my manager',
    'Label the invoices of this month'
  ]

  it('offers three example prompts as buttons', async () => {
    renderBar()
    await openBar()

    for (const name of EXAMPLES) {
      expect(screen.getByRole('button', { name })).toBeVisible()
    }
  })

  it.each(EXAMPLES)(
    'puts "%s" in the field and focuses it, without sending',
    async name => {
      const { calls } = mockHarness(answer('never'))
      renderBar()
      await openBar()
      await userEvent.click(screen.getByTestId('assistant-input'))

      await userEvent.click(screen.getByRole('button', { name }))

      expect(screen.getByTestId('assistant-input')).toHaveValue(name)
      expect(screen.getByTestId('assistant-input')).toHaveFocus()
      expect(calls).toHaveLength(0)
    }
  )

  it('hides them once there is an exchange, and shows them again after "New conversation"', async () => {
    mockHarness(answer('One'))
    renderBar()
    await openBar()
    await ask('first')
    await visibleText('One')

    expect(screen.queryByRole('button', { name: EXAMPLES[1] })).toBe(null)

    await userEvent.click(screen.getByTestId('assistant-new'))
    expect(screen.getByRole('button', { name: EXAMPLES[1] })).toBeVisible()
  })
})

describe('AssistantBar: one Assistant group for consecutive items', () => {
  it('holds the answer, the request and Allow / Refuse in one group', async () => {
    mockHarness(answer('I found 3 emails', { pending_call: PENDING_CALL }))
    renderBar()
    await openBar()

    await ask('archive Bob')
    await screen.findByTestId('assistant-allow')

    const groups = within(panel()).getAllByRole('group', { name: 'Assistant' })
    expect(groups).toHaveLength(1)
    const [group] = groups
    expect(group).toHaveTextContent('I found 3 emails')
    expect(group).toHaveTextContent(PENDING_CALL.request)
    expect(group).toContainElement(screen.getByTestId('assistant-allow'))
    expect(group).toContainElement(screen.getByTestId('assistant-refuse'))
    expect(screen.getAllByText('Assistant')).toHaveLength(1)
  })

  it('still separates the user from the assistant', async () => {
    mockHarness(answer('One'))
    renderBar()
    await openBar()

    await ask('first')
    await visibleText('One')

    expect(
      within(panel())
        .getAllByRole('group')
        .map(group => group.getAttribute('aria-label'))
    ).toEqual(['You', 'Assistant'])
  })
})

describe('AssistantBar: line breaks', () => {
  it('keeps the line breaks of the answer', async () => {
    mockHarness(answer('First line\nSecond line'))
    renderBar()
    await openBar()

    await ask('list')

    const text = await visibleText(/First line/)
    expect(text.textContent).toBe('First line\nSecond line')
    // jsdom lays nothing out: the white-space style is what shows it
    expect(getComputedStyle(text).whiteSpace).toMatch(/^pre-(wrap|line)$/)
  })
})

describe('AssistantBar: live regions (RGAA)', () => {
  const LIVE = '[role="status"], [role="alert"], [aria-live]'

  /** The buttons of the panel that sit inside a live region */
  function buttonsInALiveRegion(): HTMLElement[] {
    return within(panel())
      .getAllByRole('button')
      .filter(button => button.closest(LIVE) !== null)
  }

  it('keeps Allow, Refuse and New conversation out of any live region', async () => {
    mockHarness(answer('I need your OK', { pending_call: PENDING_CALL }))
    renderBar()
    await openBar()

    await ask('archive Bob')
    await screen.findByTestId('assistant-allow')

    expect(buttonsInALiveRegion()).toEqual([])
  })

  it('keeps Retry out of any live region, and next to a text-only alert', async () => {
    mockHarness(json({}, 500))
    renderBar()
    await openBar()

    await ask('hello')

    const alert = await within(panel()).findByRole('alert')
    const retry = screen.getByTestId('assistant-retry')
    expect(alert).toHaveTextContent('The assistant did not answer. Try again.')
    expect(alert).not.toContainElement(retry)
    expect(buttonsInALiveRegion()).toEqual([])
  })

  it('keeps the example prompts out of any live region', async () => {
    renderBar()
    await openBar()

    expect(buttonsInALiveRegion()).toEqual([])
  })

  it('announces only the latest answer, once, in the status of the panel', async () => {
    mockHarness(answer('One'), answer('Two'))
    renderBar()
    await openBar()

    await ask('a')
    await visibleText('One')
    expect(within(panel()).getByRole('status')).toHaveTextContent(/^One$/)

    await ask('b')
    await visibleText('Two')
    expect(within(panel()).getByRole('status')).toHaveTextContent(/^Two$/)
  })

  it('announces "Working…" while busy, and none of the conversation', async () => {
    const { release } = mockPendingHarness()
    renderBar()
    await openBar()

    await ask('sort my mail')

    const status = within(panel()).getByRole('status')
    expect(status).toHaveTextContent(/^Working…$/)
    expect(status).not.toHaveTextContent('sort my mail')
    await release(answer('Sorted'))
    await visibleText('Sorted')
  })

  it('keeps the visible conversation outside the status', async () => {
    mockHarness(answer('One'))
    renderBar()
    await openBar()

    await ask('first')
    await visibleText('One')

    const status = within(panel()).getByRole('status')
    for (const group of within(panel()).getAllByRole('group')) {
      expect(status).not.toContainElement(group)
      expect(group.closest(LIVE)).toBe(null)
    }
  })
})

describe('AssistantBar: the draft and the exchange over a decision or a failure', () => {
  function conversationText(): string[] {
    return within(panel())
      .getAllByRole('group')
      .map(group => group.textContent)
  }

  it.each([
    ['assistant-allow', answer('Done')],
    ['assistant-refuse', json({ status: 'refused' })]
  ])(
    'keeps what the user is writing when they decide with %s',
    async (testId, outcome) => {
      mockHarness(
        answer('I need your OK', { pending_call: PENDING_CALL }),
        outcome
      )
      renderBar()
      await openBar()
      await ask('archive Bob')
      await screen.findByTestId(testId)
      await userEvent.type(screen.getByTestId('assistant-input'), 'and then')

      await userEvent.click(screen.getByTestId(testId))
      await waitFor(() => {
        expect(screen.queryByTestId(testId)).toBe(null)
      })

      expect(screen.getByTestId('assistant-input')).toHaveValue('and then')
    }
  )

  it('keeps the earlier exchange when a later message fails, and only gives that message back', async () => {
    mockHarness(answer('One'), json({}, 500))
    renderBar()
    await openBar()
    await ask('first')
    await visibleText('One')
    const before = conversationText()

    await ask('second')
    await within(panel()).findByRole('alert')

    expect(visibleMatches('first')).toHaveLength(1)
    expect(visibleMatches('One')).toHaveLength(1)
    expect(visibleMatches('second')).toHaveLength(0)
    expect(screen.getByTestId('assistant-input')).toHaveValue('second')
    expect(conversationText().slice(0, before.length - 1)).toEqual(
      before.slice(0, -1)
    )
  })

  it.each(['assistant-allow', 'assistant-refuse'])(
    'leaves the exchange as it was when %s fails',
    async testId => {
      mockHarness(
        answer('I need your OK', { pending_call: PENDING_CALL }),
        json({}, 500)
      )
      renderBar()
      await openBar()
      await ask('archive Bob')
      await screen.findByTestId(testId)
      const before = conversationText()

      await userEvent.click(screen.getByTestId(testId))
      await within(panel()).findByRole('alert')

      const after = conversationText()
      expect(after[0]).toBe(before[0])
      expect(visibleMatches('archive Bob')).toHaveLength(1)
      expect(visibleMatches('I need your OK')).toHaveLength(1)
      expect(visibleMatches(PENDING_CALL.request)).toHaveLength(1)
    }
  )
})
