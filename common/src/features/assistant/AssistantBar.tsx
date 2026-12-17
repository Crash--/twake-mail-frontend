import { Icon, Assistant } from '@linagora/twake-icons'
import { IconButton, Tooltip } from '@linagora/twake-mui'
import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { AssistantFrame } from '@/ds/AssistantFrame/AssistantFrame'
import { useI18n } from '@common/i18n/useI18n'

import { AssistantSession } from './AssistantSession'

export interface AssistantBarProps {
  /** The Twake Harness, an https URL */
  apiUrl: string
  /** The search field, which the assistant replaces while it is open */
  children: ReactNode
}

/**
 * The assistant button left of the search field. Clicking it replaces the
 * search with the field of the assistant; Escape, the close button or the
 * button again bring the search back and give the focus to the button.
 *
 * Used by: MailSearchBar
 */
export function AssistantBar({
  apiUrl,
  children
}: AssistantBarProps): ReactElement {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  // Controlled: the tooltip must not stay over the panel once the bar opens
  const [isTipShown, setIsTipShown] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const close = (): void => {
    // The button is drawn again with the search: wait for it to focus it
    flushSync(() => {
      setIsOpen(false)
    })
    buttonRef.current?.focus()
  }

  const button = (
    <Tooltip
      title={t('assistant.open')}
      open={isTipShown && !isOpen}
      onOpen={() => {
        setIsTipShown(true)
      }}
      onClose={() => {
        setIsTipShown(false)
      }}
    >
      <IconButton
        ref={buttonRef}
        size="small"
        aria-label={t('assistant.open')}
        aria-expanded={isOpen}
        onClick={
          isOpen
            ? close
            : () => {
                setIsOpen(true)
              }
        }
        data-testid="assistant-button"
      >
        <Icon icon={Assistant} size={24} />
      </IconButton>
    </Tooltip>
  )

  return isOpen ? (
    <AssistantSession apiUrl={apiUrl} button={button} onClose={close} />
  ) : (
    <AssistantFrame button={button}>{children}</AssistantFrame>
  )
}
