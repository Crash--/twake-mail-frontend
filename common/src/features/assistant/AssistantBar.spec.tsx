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

afterEach(() => {
  globalThis.fetch = originalFetch
})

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

  it('replaces the search with the assistant field, which takes the focus', async () => {
    renderBar()
    await openBar()

    const input = screen.getByRole('textbox', { name: 'Ask the assistant' })
    expect(input).toBe(screen.getByTestId('assistant-input'))
    expect(input).toHaveAttribute(
      'placeholder',
      'Sort, find, file your emails…'
    )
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

  it('forgets the session when closed: the next message starts a new one', async () => {
    const { calls } = mockHarness(answer('One'), answer('Two'))
    renderBar()
    await openBar()
    await ask('first')
    await screen.findByText('One')

    await userEvent.keyboard('{Escape}')
    await openBar()
    await ask('second')
    await screen.findByText('Two')

    expect(bodyOf(calls[1])).toEqual({ message: 'second' })
  })
})

describe('AssistantBar: a message', () => {
  it('posts the first message to /v1/chat with the authorization of the auth service', async () => {
    const { calls } = mockHarness(answer('Found 2 emails'))
    renderBar()
    await openBar()

    await ask('find the invoices')

    await screen.findByText('Found 2 emails')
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
    await screen.findByText('One')
    await ask('b')
    await screen.findByText('Two')
    await ask('c')
    await screen.findByText('Three')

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
    expect(await screen.findByText('Sorted')).toBeVisible()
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

    const reply = await screen.findByText('Here are your invoices')
    const message = screen.getByText('find the invoices')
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

    expect(await screen.findByText(PENDING_CALL.request)).toBeVisible()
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

    expect(await screen.findByText('Shall I archive them?')).toBeVisible()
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

    expect(await screen.findByText('Done, 3 emails archived')).toBeVisible()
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

    expect(await screen.findByText('Trash them too?')).toBeVisible()
    await userEvent.click(screen.getByTestId('assistant-allow'))

    expect(await screen.findByText('All done')).toBeVisible()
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

    expect(await screen.findByText('Refused')).toBeVisible()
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

      expect(await screen.findByRole('alert')).toHaveTextContent(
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
    await screen.findByText('Done')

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
    await screen.findByText('Refused')

    const input = screen.getByTestId('assistant-input')
    expect(input).not.toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('progressbar')).toBe(null)
    await ask('something else')
    expect(await screen.findByText('Sure')).toBeVisible()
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
    await screen.findByText('Nothing to do')
    await ask('archive Bob')
    await userEvent.click(await screen.findByTestId('assistant-refuse'))
    await screen.findByText('Refused')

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

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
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
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The assistant did not answer. Try again.'
    )

    await ask('hello again')
    expect(await screen.findByText('Back online')).toBeVisible()
  })

  it('sends nothing and shows the generic error when the user has no token', async () => {
    const authService = makeFakeOidcAuthService()
    const { calls } = mockHarness(answer('never'))
    renderBar(authService)
    await openBar()
    jest.mocked(authService.getAuthorizationHeader).mockResolvedValueOnce(null)

    await ask('hello')

    expect(await screen.findByRole('alert')).toHaveTextContent(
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

    expect(await screen.findByRole('alert')).toHaveTextContent(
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

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The assistant is busy, try again later.'
    )
  })
})
