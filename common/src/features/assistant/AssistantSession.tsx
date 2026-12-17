import { Button, Stack } from '@linagora/twake-mui'
import { useRef, type ReactElement, type ReactNode } from 'react'

import { AssistantField } from '@/ds/AssistantField/AssistantField'
import { AssistantFrame } from '@/ds/AssistantFrame/AssistantFrame'
import { AssistantMessage } from '@/ds/AssistantMessage/AssistantMessage'
import { AssistantPanel } from '@/ds/AssistantPanel/AssistantPanel'
import { useI18n } from '@common/i18n/useI18n'

import { useAssistantChat, type ChatItem } from './useAssistantChat'

export interface AssistantSessionProps {
  apiUrl: string
  /** The button that opened the assistant, which also closes it */
  button: ReactNode
  onClose: () => void
}

/** What the user wrote, or answered by refusing */
function isUser(item: ChatItem): boolean {
  return item.kind === 'user' || item.kind === 'refused'
}

/**
 * The open assistant: its field in place of the search, and under it the
 * conversation, and Allow / Refuse for an action that waits for the user. The conversation lives as long as this component:
 * closing the assistant forgets it.
 *
 * Used by: AssistantBar
 */
export function AssistantSession({
  apiUrl,
  button,
  onClose
}: AssistantSessionProps): ReactElement {
  const { t } = useI18n()
  const chat = useAssistantChat(apiUrl)
  const inputRef = useRef<HTMLInputElement>(null)

  const textOf = (item: ChatItem): string =>
    item.kind === 'refused' ? t('assistant.refused') : item.text

  // A button that goes away or is disabled drops the focus: the field gets
  // it back, where the user goes on writing
  const decide = (decision: 'approve' | 'refuse'): void => {
    inputRef.current?.focus()
    chat.decide(decision)
  }

  return (
    <AssistantFrame
      button={button}
      panel={
        <AssistantPanel
          label={t('assistant.conversation')}
          hasContent={chat.items.length > 0}
          actions={
            chat.pending === null ? null : (
              <Stack direction="row" spacing={1}>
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
              </Stack>
            )
          }
        >
          {chat.items.map((item, index) => (
            <AssistantMessage
              // The list only grows: a line keeps its place
              key={index}
              author={isUser(item) ? 'user' : 'assistant'}
              label={isUser(item) ? t('assistant.you') : t('assistant.name')}
            >
              {textOf(item)}
            </AssistantMessage>
          ))}
        </AssistantPanel>
      }
    >
      <AssistantField
        inputRef={inputRef}
        label={t('assistant.open')}
        placeholder={t('assistant.placeholder')}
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
