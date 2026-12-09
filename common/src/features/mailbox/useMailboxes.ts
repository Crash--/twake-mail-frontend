import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { withoutPartialTeamMailboxes } from './mailboxTree'
import {
  mailboxesQueryOptions,
  type MailboxListData,
  type MailboxSummary
} from './queries'

function selectShown(data: MailboxListData): MailboxSummary[] {
  return withoutPartialTeamMailboxes(data.list)
}

function selectAll(data: MailboxListData): MailboxSummary[] {
  return data.list
}

/**
 * The mailboxes of the signed-in user, as the app shows them: without the
 * team mailboxes the user sees only part of (`withoutPartialTeamMailboxes`)
 */
export function useMailboxes(): UseQueryResult<MailboxSummary[]> {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  return useQuery({
    ...mailboxesQueryOptions(client, accountId),
    select: selectShown
  })
}

/**
 * Every mailbox the server gives the signed-in user, the team mailboxes seen
 * only in part included: for what depends on rights rather than display, as
 * the address of a team mailbox an extra sender writes from
 */
export function useAllMailboxes(): UseQueryResult<MailboxSummary[]> {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  return useQuery({
    ...mailboxesQueryOptions(client, accountId),
    select: selectAll
  })
}
