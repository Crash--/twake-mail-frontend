import {
  Alert,
  Button,
  Stack,
  Typography,
  useMediaQuery
} from '@linagora/twake-mui'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

import { AssistantField } from '@/ds/AssistantField/AssistantField'
import { AssistantFrame } from '@/ds/AssistantFrame/AssistantFrame'
import { AssistantMessage } from '@/ds/AssistantMessage/AssistantMessage'
import { AssistantPanel } from '@/ds/AssistantPanel/AssistantPanel'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'

import type { AssistantChat, ChatItem } from './useAssistantChat'

const EXAMPLES: readonly TranslationKey[] = [
  'assistant.examples.newsletters',
  'assistant.examples.unread',
  'assistant.examples.invoices'
]

export interface AssistantSessionProps {
  chat: AssistantChat
  /** The button that opened the assistant, which also closes it */
  button: ReactNode
  onClose: () => void
}

/** What the user wrote, or answered by refusing */
function isUser(item: ChatItem): boolean {
  return item.kind === 'user' || item.kind === 'refused'
}

/** Consecutive items of the same author, one group (one caption) each */
function groupItems(
  items: readonly ChatItem[]
): { isUser: boolean; items: ChatItem[] }[] {
  const groups: { isUser: boolean; items: ChatItem[] }[] = []
  for (const item of items) {
    const last = groups.at(-1)
    const target = last?.isUser === isUser(item) ? last : undefined
    if (target === undefined)
      groups.push({ isUser: isUser(item), items: [item] })
    else target.items.push(item)
  }
  return groups
}

/**
 * The open assistant: its field in place of the search, and under it the
 * example prompts of an empty conversation, or the conversation and
 * "New conversation". An assistant turn holds its lines, the failure that
 * stopped it and the buttons that wait for the user (Allow / Refuse, Retry).
 * The newest line scrolls to the top of the panel.
 *
 * Used by: AssistantBar
 */
export function AssistantSession({
  chat,
  button,
  onClose
}: AssistantSessionProps): ReactElement {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const lastLineRef = useRef<HTMLDivElement>(null)
  const isReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  // Synchronises the scroll of the panel with what was added to it
  useEffect(() => {
    lastLineRef.current?.scrollIntoView({
      block: 'start',
      behavior: isReducedMotion ? 'auto' : 'smooth'
    })
  }, [chat.items, chat.error, isReducedMotion])

  const textOf = (item: ChatItem): string =>
    item.kind === 'refused' ? t('assistant.refused') : item.text

  // A button that goes away or is disabled drops the focus: the field gets
  // it back, where the user goes on writing
  const decide = (decision: 'approve' | 'refuse'): void => {
    inputRef.current?.focus()
    chat.decide(decision)
  }

  const groups = groupItems(chat.items)
  // A failure speaks as the assistant, after what it said
  const lastGroup = groups.at(-1)
  if (chat.error !== null && (lastGroup === undefined || lastGroup.isUser)) {
    groups.push({ isUser: false, items: [] })
  }

  const turnActions = (
    <Stack direction="row" spacing={1}>
      {chat.pending !== null && !chat.canRetry ? (
        <>
          <Button
            variant="contained"
            disabled={chat.isBusy}
            onClick={() => {
              decide('approve')
            }}
            data-testid="assistant-allow"
          >
            {t('assistant.allow')}
          </Button>
          <Button
            variant="outlined"
            disabled={chat.isBusy}
            onClick={() => {
              decide('refuse')
            }}
            data-testid="assistant-refuse"
          >
            {t('assistant.refuse')}
          </Button>
        </>
      ) : null}
      {chat.canRetry ? (
        <Button
          variant="outlined"
          disabled={chat.isBusy}
          onClick={chat.retry}
          data-testid="assistant-retry"
        >
          {t('assistant.retry')}
        </Button>
      ) : null}
    </Stack>
  )
  const hasTurnActions =
    (chat.pending !== null && !chat.canRetry) || chat.canRetry

  const isEmpty = chat.items.length === 0 && chat.error === null

  return (
    <AssistantFrame
      button={button}
      panel={
        <AssistantPanel
          label={t('assistant.conversation')}
          hasContent
          actions={
            isEmpty ? (
              <Stack
                direction="row"
                spacing={1}
                useFlexGap
                className="u-flex-wrap"
              >
                {EXAMPLES.map(key => (
                  <Button
                    key={key}
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      chat.setDraft(t(key))
                      inputRef.current?.focus()
                    }}
                  >
                    {t(key)}
                  </Button>
                ))}
              </Stack>
            ) : (
              <Button
                size="small"
                variant="text"
                onClick={chat.reset}
                data-testid="assistant-new"
              >
                {t('assistant.newConversation')}
              </Button>
            )
          }
        >
          {groups.map((group, index) => {
            const isLast = index === groups.length - 1
            const lines: ReactNode[] = group.items.map(textOf)
            if (isLast && !group.isUser && chat.error !== null) {
              lines.push(
                <Alert severity="error">
                  {t(`assistant.error.${chat.error}`)}
                </Alert>
              )
            }
            return (
              <AssistantMessage
                // The list only grows: a turn keeps its place
                key={index}
                author={group.isUser ? 'user' : 'assistant'}
                label={group.isUser ? t('assistant.you') : t('assistant.name')}
                lastLineRef={isLast && !group.isUser ? lastLineRef : undefined}
                actions={
                  isLast && !group.isUser && hasTurnActions ? turnActions : null
                }
              >
                {lines}
              </AssistantMessage>
            )
          })}
          {chat.isBusy ? (
            <Typography variant="body2" color="text.secondary">
              {t('assistant.working')}
            </Typography>
          ) : null}
        </AssistantPanel>
      }
    >
      <AssistantField
        inputRef={inputRef}
        value={chat.draft}
        onValueChange={chat.setDraft}
        label={t('assistant.open')}
        placeholder={
          chat.isBusy
            ? t('assistant.workingPlaceholder')
            : t('assistant.placeholder')
        }
        closeLabel={t('assistant.close')}
        busyLabel={t('assistant.working')}
        isBusy={chat.isBusy}
        onSubmit={chat.send}
        onClose={onClose}
        testIds={{ input: 'assistant-input', close: 'assistant-close' }}
      />
    </AssistantFrame>
  )
}
