import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useState, type RefObject } from 'react'

import { useAuthService } from '@common/features/auth/AuthProvider'
import type { AuthService } from '@common/features/auth/types'
import { emailKeys } from '@common/features/email/queries'
import { mailboxKeys } from '@common/features/mailbox/queries'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { searchKeys } from '@common/features/search/queries'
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

/** What a failed call was, to send it again */
type ChatAction =
  | { kind: 'send'; message: string }
  | { kind: 'decide'; decision: 'approve' | 'refuse' }

interface ChatFailure {
  error: AssistantError
  action: ChatAction
}

interface ChatState {
  items: readonly ChatItem[]
  /** The session of the last answer, null before it */
  sessionId: string | null
  /** The action that waits for the user, if any */
  pending: PendingCall | null
  isBusy: boolean
  failure: ChatFailure | null
  /** What is written in the field, kept over a close */
  draft: string
}

const INITIAL_STATE: ChatState = {
  items: [],
  sessionId: null,
  pending: null,
  isBusy: false,
  failure: null,
  draft: ''
}

function startTurn(state: ChatState, item: ChatItem | null): ChatState {
  return {
    ...state,
    items: item === null ? state.items : [...state.items, item],
    isBusy: true,
    failure: null,
    draft: item === null ? state.draft : ''
  }
}

function withTurn(state: ChatState, turn: AssistantTurn): ChatState {
  const request = turn.pendingCall?.request ?? null
  return {
    ...state,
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

function withRefusal(state: ChatState): ChatState {
  return {
    ...state,
    items: [...state.items, { kind: 'refused', text: '' }],
    pending: null,
    isBusy: false
  }
}

/**
 * A failed send gives its text back to the field and drops it from the
 * list; a request that was answered or expired cannot be answered any more
 */
function withFailure(
  state: ChatState,
  error: AssistantError,
  action: ChatAction
): ChatState {
  const isSend = action.kind === 'send'
  return {
    ...state,
    items: isSend ? state.items.slice(0, -1) : state.items,
    draft: isSend ? action.message : state.draft,
    pending: error === 'closed' ? null : state.pending,
    isBusy: false,
    failure: { error, action }
  }
}

/** The state after an answer, a refusal (no turn) or a failure */
function settle(
  state: ChatState,
  result: AssistantResult<AssistantTurn | null>,
  action: ChatAction
): ChatState {
  if (!result.ok) return withFailure(state, result.error, action)
  return result.value === null
    ? withRefusal(state)
    : withTurn(state, result.value)
}

export interface AssistantChat {
  items: readonly ChatItem[]
  pending: PendingCall | null
  isBusy: boolean
  /** Why the last call failed, null when it did not */
  error: AssistantError | null
  /** The failed call can be sent again (not a request that is closed) */
  canRetry: boolean
  draft: string
  setDraft: (draft: string) => void
  send: (message: string) => void
  decide: (decision: 'approve' | 'refuse') => void
  retry: () => void
  /** Forgets the exchange and the session */
  reset: () => void
}

function logError(error: unknown): void {
  console.error('[assistant] Cannot reach the assistant', error)
}

/** Why the last call failed, and whether sending it again can help */
function describeFailure(failure: ChatFailure | null): {
  error: AssistantError | null
  canRetry: boolean
} {
  if (failure === null) return { error: null, canRetry: false }
  return { error: failure.error, canRetry: failure.error !== 'closed' }
}

/** What an action of the assistant may have changed */
function refreshMail(queryClient: QueryClient, accountId: string): void {
  for (const queryKey of [
    emailKeys.all(accountId),
    mailboxKeys.all(accountId),
    searchKeys.all(accountId)
  ]) {
    queryClient.invalidateQueries({ queryKey }).catch(logError)
  }
}

/** Calls the Harness with the user's token, a failure as a result */
async function callHarness(
  auth: AuthService,
  request: (
    authorization: string
  ) => Promise<AssistantResult<AssistantTurn | null>>
): Promise<AssistantResult<AssistantTurn | null>> {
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

/**
 * The conversation with the assistant of the Harness at `apiUrl`. It lives
 * as long as the component that calls it, which stays mounted while the bar
 * is closed: the exchange and its session survive a close, until `reset`. Each
 * call carries the authorization header of the auth service. Once an
 * approved action has answered, the emails, the mailboxes and the search
 * results are fetched again, as the assistant may have moved or deleted some.
 * An outcome that comes while the bar is closed is told by a notification.
 *
 * Used by: AssistantBar
 */
export function useAssistantChat(
  apiUrl: string,
  isOpenRef: RefObject<boolean>
): AssistantChat {
  const auth = useAuthService()
  const queryClient = useQueryClient()
  const { t } = useI18n()
  const { notify } = useNotify()
  const { accountId } = useJmapSession()
  const [state, setState] = useState(INITIAL_STATE)

  /** Marks the chat busy, then calls the Harness with the user's token */
  const call = async (
    start: ChatItem | null,
    request: (
      authorization: string
    ) => Promise<AssistantResult<AssistantTurn | null>>
  ): Promise<AssistantResult<AssistantTurn | null>> => {
    setState(current => startTurn(current, start))
    return callHarness(auth, request)
  }

  const settleWith = (
    result: AssistantResult<AssistantTurn | null>,
    action: ChatAction
  ): void => {
    if (!isOpenRef.current) {
      notify({ message: t('assistant.answeredWhileClosed') })
    }
    setState(current => settle(current, result, action))
  }

  const send = (message: string): void => {
    const action: ChatAction = { kind: 'send', message }
    call({ kind: 'user', text: message }, authorization =>
      sendAssistantMessage(apiUrl, authorization, {
        message,
        sessionId: state.sessionId
      })
    )
      .then(result => {
        settleWith(result, action)
      })
      .catch(logError)
  }

  const decide = (decision: 'approve' | 'refuse'): void => {
    const pending = state.pending
    if (pending === null) return
    const action: ChatAction = { kind: 'decide', decision }
    call(null, authorization =>
      answerPendingCall(apiUrl, authorization, pending.id, decision)
    )
      .then(result => {
        // An answer after an approval: the action ran, the lists may differ
        if (result.ok && result.value !== null) {
          refreshMail(queryClient, accountId)
        }
        settleWith(result, action)
      })
      .catch(logError)
  }

  const failure = state.failure
  const retry = (): void => {
    if (failure === null) return
    if (failure.action.kind === 'send') send(failure.action.message)
    else decide(failure.action.decision)
  }

  return {
    items: state.items,
    pending: state.pending,
    isBusy: state.isBusy,
    ...describeFailure(failure),
    draft: state.draft,
    setDraft: draft => {
      setState(current => ({ ...current, draft }))
    },
    send,
    decide,
    retry,
    reset: () => {
      setState(INITIAL_STATE)
    }
  }
}
