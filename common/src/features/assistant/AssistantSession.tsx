import { Button, useMediaQuery } from '@linagora/twake-mui'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

import { AssistantField } from '@/ds/AssistantField/AssistantField'
import { AssistantFrame } from '@/ds/AssistantFrame/AssistantFrame'
import { AssistantPanel } from '@/ds/AssistantPanel/AssistantPanel'
import { useI18n } from '@common/i18n/useI18n'

import { AssistantExamples } from './AssistantExamples'
import { AssistantTurns } from './AssistantTurns'
import type { AssistantChat } from './useAssistantChat'

/**
 * What the live region says: "Working…" while the assistant works, else the
 * latest answer (with the request that follows it); nothing for a failure,
 * which is an alert of its own
 */
function announcementOf(chat: AssistantChat, working: string): string {
  if (chat.isBusy) return working
  if (chat.error !== null) return ''
  const [latest, before] = chat.items.slice(-2).reverse()
  if (latest === undefined || latest.kind === 'user') return ''
  if (latest.kind === 'refused') return ''
  return latest.kind === 'request' && before
    ? `${before.text} ${latest.text}`
    : latest.text
}

export interface AssistantSessionProps {
  chat: AssistantChat
  /** The button that opened the assistant, which also closes it */
  button: ReactNode
  onClose: () => void
}

/**
 * The open assistant: its field in place of the search, and under it the
 * example prompts of an empty conversation, or the conversation and
 * "New conversation". The newest line scrolls to the top of the panel.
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

  // A button that goes away or is disabled drops the focus: the field gets
  // it back, where the user goes on writing
  const decide = (decision: 'approve' | 'refuse'): void => {
    inputRef.current?.focus()
    chat.decide(decision)
  }

  const isEmpty = chat.items.length === 0 && chat.error === null

  return (
    <AssistantFrame
      button={button}
      panel={
        <AssistantPanel
          label={t('assistant.conversation')}
          hasContent
          announcement={announcementOf(chat, t('assistant.working'))}
          actions={
            isEmpty ? (
              <AssistantExamples
                onPick={prompt => {
                  chat.setDraft(prompt)
                  inputRef.current?.focus()
                }}
              />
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
          <AssistantTurns
            chat={chat}
            lastLineRef={lastLineRef}
            onDecide={decide}
          />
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
