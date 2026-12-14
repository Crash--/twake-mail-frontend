import { useQueryClient } from '@tanstack/react-query'
import {
  JmapPushNotSupportedError,
  type WebSocketConstructor
} from '@linagora/jmap-client-ts'
import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

import { DEFAULT_STALE_TIME } from '@common/app/queryClient'
import { emailKeys } from '@common/features/email/queries'
import { syncLabels } from '@common/features/labels/queries'
import { quotaKeys } from '@common/features/quota/quota'
import {
  mailboxKeys,
  type MailboxListData,
  type MailboxSummary
} from '@common/features/mailbox/queries'
import { createNewMailWatcher } from '@common/features/newMail/newMailWatcher'
import {
  describeNewEmail,
  useNewMailAlert
} from '@common/features/newMail/useNewMailAlert'
import type { SpaceBridge } from '@common/features/teamMailboxEmbed/spaceBridge'
import {
  findTeamInboxIds,
  findTeamRootOf
} from '@common/features/teamMailboxEmbed/teamMailbox'
import { threadKeys } from '@common/features/thread/queries'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'
import { reloadSession } from '@common/jmap/queries'

import { fetchCurrentStates } from './fetchChanges'
import { createPushSync, SYNCED_TYPES } from './pushSync'

/** Keeps idle connections open through proxies that close silent sockets */
const PING_INTERVAL_MS = 30_000

/**
 * How often a mailbox delegated to the user catches up with its changes:
 * the push channel only tells about the user's own account
 */
export const DELEGATED_POLL_INTERVAL_MS = 30_000

/**
 * How often the session is read again: its accounts change (a delegation
 * granted or taken back) with no response nor push telling it
 */
export const SESSION_POLL_INTERVAL_MS = 30_000

/**
 * How often the current states are read while the push channel is not open
 * (a server without push, or a channel down)
 */
export const STATES_POLL_INTERVAL_MS = 5 * 60_000

export interface PushProviderProps {
  children: ReactNode
  /** WebSocket implementation, the browser's by default (tests) */
  WebSocket?: WebSocketConstructor
  /**
   * Plays the sound and shows the notifications of the emails reaching the
   * Inbox, as the user chose (`useNewMailAlert`)
   */
  alertsNewEmails?: boolean
  /**
   * In a frame of TwakeSpace: the new emails of the user's team mailboxes go
   * to TwakeSpace, which shows them and opens the space of the mailbox
   */
  spaceBridge?: SpaceBridge | null
}

/**
 * Listens to the JMAP push channel (WebSocket) of the session and brings the
 * cached mailboxes and emails up to the states the server pushes, from their
 * changes (`pushSync`). While the channel is open they never go stale; once
 * it drops they do after `DEFAULT_STALE_TIME` again. When it first opens,
 * the changes made since the first loads are caught up, as after a
 * reconnection those made while it was down, as when the browser comes back
 * online (no refetch of everything: the changes are caught up). While the
 * channel is not open (a server without push, a channel down), the current
 * states are read every `STATES_POLL_INTERVAL_MS` and when the page comes
 * back to the front, and the cache catches up from them as from a push. The
 * channel closes when the session ends, as this provider unmounts with the
 * signed-in screens.
 *
 * The same states tell about the new emails (`createNewMailWatcher`), of the
 * user's own account only: never those of a mailbox delegated to them.
 */
export function PushProvider({
  children,
  WebSocket,
  alertsNewEmails = false,
  spaceBridge = null
}: PushProviderProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const { accountId, ownAccountId } = useJmapSession()
  const queryClient = useQueryClient()
  const isDelegated = accountId !== ownAccountId
  const pollNewMail = useRef<(() => Promise<boolean>) | null>(null)
  const alert = useNewMailAlert(
    alertsNewEmails || spaceBridge !== null,
    spaceBridge === null ? 'page' : 'space',
    pollNewMail
  )
  // Read by the push channel, which must not reopen when they change
  const alertRef = useRef(alert)
  const tRef = useRef(t)
  useEffect(() => {
    alertRef.current = alert
    tRef.current = t
  })

  // In every view: tmail-backend keeps the same session state when its
  // accounts change, so a delegation granted or taken back shows only once
  // the session is read again, regularly, back online, and when the page
  // comes back to the front
  useEffect(() => {
    const reload = (): void => {
      reloadSession(client, queryClient).catch((error: unknown) => {
        console.error('[push] Cannot read the session again', error)
      })
    }
    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') reload()
    }
    const timer = window.setInterval(reload, SESSION_POLL_INTERVAL_MS)
    window.addEventListener('online', reload)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', reload)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [client, queryClient])

  // A delegated mailbox: no push (the channel is scoped to the user's own
  // account), its changes are caught up regularly, back online, and when
  // the page comes back to the front
  useEffect(() => {
    if (!isDelegated) return
    const sync = createPushSync(queryClient, client, accountId)
    const catchUp = (): void => {
      sync.catchUp()
    }
    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') catchUp()
    }
    const timer = window.setInterval(catchUp, DELEGATED_POLL_INTERVAL_MS)
    window.addEventListener('online', catchUp)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', catchUp)
      document.removeEventListener('visibilitychange', handleVisibility)
      sync.close()
    }
  }, [isDelegated, client, accountId, queryClient])

  useEffect(() => {
    if (isDelegated) return
    const sync = createPushSync(queryClient, client, accountId)
    const mailboxes = (): readonly MailboxSummary[] =>
      queryClient.getQueryData<MailboxListData>(mailboxKeys.list(accountId))
        ?.list ?? []
    const newMail =
      spaceBridge !== null
        ? createNewMailWatcher(
            client,
            accountId,
            () => findTeamInboxIds(mailboxes()),
            emails => {
              const list = mailboxes()
              for (const email of emails) {
                const root = findTeamRootOf(list, email.inboxId)
                if (root === null) continue
                spaceBridge.notify({
                  tag: `mail:${email.id}`,
                  ...describeNewEmail(email, tRef.current),
                  resourceId: root
                })
              }
            },
            // One frame of the account asks, and only with team mailboxes
            () =>
              alertRef.current.isLeader() &&
              findTeamInboxIds(mailboxes()).length > 0
          )
        : alertsNewEmails
          ? createNewMailWatcher(
              client,
              accountId,
              () =>
                mailboxes()
                  .filter(mailbox => mailbox.role === 'inbox')
                  .map(mailbox => mailbox.id),
              emails => alertRef.current.alert(emails),
              () => alertRef.current.isWanted()
            )
          : null
    // A web push reached the worker: this page reads the new emails
    pollNewMail.current =
      newMail !== null && alertsNewEmails ? () => newMail.poll() : null
    const hasLabels = client.hasCapability(LINAGORA_CAPABILITIES.labels)
    const push = client.connectWebSocket({
      dataTypes: hasLabels ? [...SYNCED_TYPES, 'Label'] : [...SYNCED_TYPES],
      ping: { intervalMs: PING_INTERVAL_MS },
      ...(WebSocket ? { WebSocket } : {})
    })
    // While the channel is open, push keeps the mailboxes, the lists and
    // the open emails up to date: no refetch when they show again
    let isOpen = false
    const staleTime = (): number => (isOpen ? Infinity : DEFAULT_STALE_TIME)
    const syncedKeys = [
      mailboxKeys.all(accountId),
      threadKeys.all(accountId),
      emailKeys.all(accountId)
    ]
    // Back online, the channel is not open yet and the lists would count as
    // stale: TanStack would then refetch all of them. The changes made while
    // offline are caught up from the cache states instead (`catchUp`)
    for (const queryKey of syncedKeys) {
      queryClient.setQueryDefaults(queryKey, {
        staleTime,
        refetchOnReconnect: false
      })
    }
    // The reopening of the channel asks for it too: requests made while a
    // synchronization runs are merged (`pushSync`)
    const handleOnline = (): void => {
      sync.catchUp()
      if (hasLabels) void syncLabels(client, queryClient, accountId, null)
    }
    window.addEventListener('online', handleOnline)
    // Changes made between the first loads and the first opening of the
    // channel are pushed to nobody: the current states tell whether the
    // cache is behind, as a push would, and the lists landing after them
    // catch up (`pushSync`). A reopening catches up from the cache states
    let hasBeenOpen = false
    // Emails in or out: the storage used changed
    let emailState: string | null = null
    const invalidateQuota = (): void => {
      void queryClient.invalidateQueries({
        queryKey: quotaKeys.all(accountId)
      })
    }
    const readStates = (tellNewMail: (emailState: string) => void): void => {
      fetchCurrentStates(client, accountId)
        .then(states => {
          tellNewMail(states.Email)
          sync.stateChanged({ ...states })
          if (emailState !== null && states.Email !== emailState) {
            invalidateQuota()
          }
          emailState = states.Email
        })
        .catch((error: unknown) => {
          console.warn('[push] Cannot read the current states', error)
        })
    }
    const startNewMail = (state: string): void => {
      newMail?.reset(state)
    }
    const unsubscribers = [
      push.on('stateChange', change => {
        const states = change.changed[accountId]
        if (states) sync.stateChanged(states)
        if (states?.Email !== undefined) {
          emailState = states.Email
          invalidateQuota()
          newMail?.pushed(states.Email)
        }
        const labelState = states?.Label
        if (labelState !== undefined) {
          void syncLabels(client, queryClient, accountId, labelState)
        }
      }),
      push.on('status', status => {
        isOpen = status === 'open'
        if (status !== 'open') return
        // What arrived before the channel (re)opened is not new: the
        // watcher starts from the current state
        newMail?.reset(null)
        if (hasBeenOpen) {
          sync.catchUp()
          if (newMail !== null) {
            fetchCurrentStates(client, accountId)
              .then(states => {
                startNewMail(states.Email)
              })
              .catch((error: unknown) => {
                console.warn('[push] Cannot read the current states', error)
              })
          }
          if (hasLabels) void syncLabels(client, queryClient, accountId, null)
        } else {
          readStates(startNewMail)
        }
        hasBeenOpen = true
      }),
      push.on('error', error => {
        if (error instanceof JmapPushNotSupportedError) {
          console.info('[push] No push from this server', error.message)
        } else {
          console.warn('[push] Push channel error', error)
        }
      })
    ]
    // Without an open channel nothing tells the client the server moved on
    const pollStates = (): void => {
      if (isOpen) return
      readStates(state => {
        // Opened meanwhile: the watcher starts from a newer state
        if (!isOpen) newMail?.polled(state)
      })
    }
    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') pollStates()
    }
    const timer = window.setInterval(pollStates, STATES_POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('online', handleOnline)
      pollNewMail.current = null
      unsubscribers.forEach(unsubscribe => {
        unsubscribe()
      })
      push.close()
      sync.close()
      newMail?.close()
      for (const queryKey of syncedKeys) {
        queryClient.setQueryDefaults(queryKey, {
          staleTime: DEFAULT_STALE_TIME,
          refetchOnReconnect: true
        })
      }
    }
  }, [
    isDelegated,
    client,
    accountId,
    queryClient,
    WebSocket,
    alertsNewEmails,
    spaceBridge
  ])

  return <>{children}</>
}
