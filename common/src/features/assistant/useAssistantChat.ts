import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuthService } from '@common/features/auth/AuthProvider'
import { emailKeys } from '@common/features/email/queries'
import { mailboxKeys } from '@common/features/mailbox/queries'
import { searchKeys } from '@common/features/search/queries'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import {
  answerPendingCall,
  sendAssistantMessage,
  type AssistantError,
  type AssistantResult,
  type AssistantTurn,
  type PendingCall
} from './harnessApi'

/**
 * A line of the conversation: what the user wrote (`user`), what the
 * assistant answered (`answer`), what it asks the user to allow (`request`),
 * or that the user refused it (`refused`, no text)
 */
export interface ChatItem {
  kind: 'user' | 'answer' | 'request' | 'refused'
  text: string
}

interface ChatState {
  items: readonly ChatItem[]
  /** The session of the last answer, null before it */
  sessionId: string | null
  /** The action that waits for the user, if any */
  pending: PendingCall | null
  isBusy: boolean
}

const INITIAL_STATE: ChatState = {
  items: [],
  sessionId: null,
  pending: null,
  isBusy: false
}

function startTurn(state: ChatState, item: ChatItem | null): ChatState {
  return {
    ...state,
    items: item === null ? state.items : [...state.items, item],
    isBusy: true
  }
}

function withTurn(state: ChatState, turn: AssistantTurn): ChatState {
  const request = turn.pendingCall?.request ?? null
  return {
    items: [
      ...state.items,
      { kind: 'answer', text: turn.answer },
      ...(request === null ? [] : [{ kind: 'request' as const, text: request }])
    ],
    sessionId: turn.sessionId,
    pending: turn.pendingCall,
    isBusy: false
  }
}

/** The state after an answer, a refusal (no turn) or a failure */
function settle(
  state: ChatState,
  result: AssistantResult<AssistantTurn | null>
): ChatState {
  if (!result.ok) return withFailure(state, result.error)
  return result.value === null
    ? withRefusal(state)
    : withTurn(state, result.value)
}

function withRefusal(state: ChatState): ChatState {
  return {
    ...state,
    items: [...state.items, { kind: 'refused', text: '' }],
    pending: null,
    isBusy: false
  }
}

/** A request that was answered or expired cannot be answered any more */
function withFailure(state: ChatState, error: AssistantError): ChatState {
  return {
    ...state,
    pending: error === 'closed' ? null : state.pending,
    isBusy: false
  }
}

export interface AssistantChat extends ChatState {
  send: (message: string) => void
  decide: (decision: 'approve' | 'refuse') => void
}

function logError(error: unknown): void {
  console.error('[assistant] Cannot reach the assistant', error)
}

/**
 * The conversation with the assistant of the Harness at `apiUrl`, as long as
 * the component that calls it stays mounted: closing the bar drops it. A
 * failure is announced as a notification (`role="alert"`). Each call carries the authorization header of the auth service. Once an
 * approved action has answered, the emails, the mailboxes and the search results are fetched
 * again, as the assistant may have moved or deleted some.
 *
 * Used by: AssistantSession
 */
export function useAssistantChat(apiUrl: string): AssistantChat {
  const auth = useAuthService()
  const queryClient = useQueryClient()
  const { t } = useI18n()
  const { notify } = useNotify()
  const { accountId } = useJmapSession()
  const [state, setState] = useState(INITIAL_STATE)

  /** Tells a failure through the live region of the app, as an alert */
  const settleWith = (result: AssistantResult<AssistantTurn | null>): void => {
    if (!result.ok) {
      notify({
        message: t(`assistant.error.${result.error}`),
        severity: 'error'
      })
    }
    setState(current => settle(current, result))
  }

  /** Marks the chat busy, then calls the Harness with the user's token */
  const call = async (
    start: ChatItem | null,
    request: (
      authorization: string
    ) => Promise<AssistantResult<AssistantTurn | null>>
  ): Promise<AssistantResult<AssistantTurn | null>> => {
    setState(current => startTurn(current, start))
    try {
      const authorization = await auth.getAuthorizationHeader()
      return authorization === null
        ? { ok: false, error: 'failed' }
        : await request(authorization)
    } catch (error) {
      logError(error)
      return { ok: false, error: 'failed' }
    }
  }

  const send = (message: string): void => {
    call({ kind: 'user', text: message }, authorization =>
      sendAssistantMessage(apiUrl, authorization, {
        message,
        sessionId: state.sessionId
      })
    )
      .then(settleWith)
      .catch(logError)
  }

  const decide = (decision: 'approve' | 'refuse'): void => {
    const pending = state.pending
    if (pending === null) return
    call(null, authorization =>
      answerPendingCall(apiUrl, authorization, pending.id, decision)
    )
      .then(result => {
        // An answer after an approval: the action ran, the lists may differ
        if (result.ok && result.value !== null) {
          queryClient
            .invalidateQueries({ queryKey: emailKeys.all(accountId) })
            .catch(logError)
          queryClient
            .invalidateQueries({ queryKey: mailboxKeys.all(accountId) })
            .catch(logError)
          queryClient
            .invalidateQueries({ queryKey: searchKeys.all(accountId) })
            .catch(logError)
        }
        settleWith(result)
      })
      .catch(logError)
  }

  return { ...state, send, decide }
}
