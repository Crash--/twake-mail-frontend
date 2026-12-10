import type { Sdk } from '@linagora/twake-sdk'
import { useEffect, useRef, type ReactElement } from 'react'

import { FramedDialog } from '@/ds/FramedDialog/FramedDialog'
import { htmlToText } from '@common/features/composer/emailHtml'
import { useDriveIntentDialog } from '@common/features/drive/useDrivePicker'
import type { EmailDetail } from '@common/features/email/queries'
import {
  useNotify,
  type Notification
} from '@common/features/notifications/NotificationsProvider'
import { useWorkplaceApp } from '@common/features/platform/useWorkplaceApp'
import { useI18n } from '@common/i18n/useI18n'

import {
  CHAT_SLUG,
  excerptOf,
  readChatUrl,
  type MailShare
} from './chatIntent'

/**
 * The client of the Twake Workplace of the user when Twake Chat is installed
 * there, null otherwise (no Workplace, or another app of slug `chat`).
 */
export function useChatSdk(): Sdk | null {
  return useWorkplaceApp(CHAT_SLUG)
}

/** The plain text of the body of an email: HTML parts turned into text */
function bodyText(email: EmailDetail): string {
  return email.htmlBody
    .map(part => {
      const value =
        part.partId === null ? undefined : email.bodyValues[part.partId]?.value
      if (value === undefined) return ''
      return part.type === 'text/html' ? htmlToText(value) : value
    })
    .join('\n')
}

/** What Chat is sent about an open email */
function shareOf(email: EmailDetail, mailUrl: string): MailShare {
  const [from] = email.from ?? []
  return {
    subject: email.subject ?? '',
    from: {
      ...(from?.name ? { name: from.name } : {}),
      email: from?.email ?? ''
    },
    date: new Date(email.receivedAt).toISOString(),
    excerpt: excerptOf(bodyText(email)),
    mailUrl
  }
}

export interface DiscussInChat {
  /** Twake Chat is installed on the Workplace of the user */
  isAvailable: boolean
  /** Shares the open email in Chat, in the dialog of `dialog` */
  discuss: (email: EmailDetail, mailboxId: string | null) => void
  /** The dialog the intent of Chat is shown in: render it once, anywhere */
  dialog: ReactElement
}

/**
 * "Discuss in Chat": the `SHARE io.cozy.mails` intent of Twake Chat in a
 * dialog (the same machinery as the Drive intents). Chat asks where to post;
 * when it is done a toast says so, with "Open in Chat" to see the message,
 * when the user cancels nothing shows, and when the intent cannot open or
 * Chat reports an error, a toast says it failed.
 *
 * Used by: EmailActionsMenu, the "More" menu of an open email.
 */
export function useDiscussInChat(): DiscussInChat {
  const { t } = useI18n()
  const { notify } = useNotify()
  const sdk = useChatSdk()
  const intent = useDriveIntentDialog(sdk, t('email.chat.frameTitle'))
  const { state, open, close } = intent

  // The toast with "Open in Chat" shown while the dialog fades out would be
  // drawn inside it, then moved under the pointer: it waits for the dialog
  // to be gone
  const pendingRef = useRef<Notification | null>(null)
  const handleExited = (): void => {
    if (pendingRef.current !== null) notify(pendingRef.current)
    pendingRef.current = null
  }

  // The intent reports its failure in its state: tell it and close the dialog
  useEffect(() => {
    if (state.status !== 'failed') return
    close()
    notify({ message: t('email.chat.failed'), severity: 'error' })
  }, [state.status, close, notify, t])

  const discuss = (email: EmailDetail, mailboxId: string | null): void => {
    const path =
      mailboxId === null
        ? `/search/email/${encodeURIComponent(email.id)}`
        : `/mailbox/${encodeURIComponent(mailboxId)}/email/${encodeURIComponent(email.id)}`
    open({
      action: 'SHARE',
      type: 'io.cozy.mails',
      data: { ...shareOf(email, `${window.location.origin}${path}`) },
      onDocument: document => {
        const url = readChatUrl(document)
        pendingRef.current = {
          message: t('email.chat.shared'),
          severity: 'success',
          action:
            url === null
              ? null
              : {
                  label: t('email.chat.open'),
                  onClick: () => {
                    window.open(url, '_blank', 'noopener,noreferrer')
                  }
                }
        }
      }
    })
  }

  const dialog = (
    <FramedDialog
      open={state.status === 'opening' || state.status === 'open'}
      title={t('email.chat.frameTitle')}
      frameContainerRef={intent.frameContainerRef}
      isReady={state.status === 'open' && state.isReady}
      loadingLabel={t('email.chat.loading')}
      closeLabel={t('common.close')}
      onClose={close}
      onExited={handleExited}
      showCloseButton={false}
      isClosable={state.status !== 'open' || state.isClosable}
      data-testid="discuss-in-chat-dialog"
      frameTestId="discuss-in-chat-frame"
    />
  )

  return { isAvailable: sdk !== null, discuss, dialog }
}
