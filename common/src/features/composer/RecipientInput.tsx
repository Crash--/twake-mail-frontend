import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'
import {
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
  type Ref
} from 'react'
import { useNavigate } from 'react-router'

import {
  RecipientField,
  type RecipientFieldActions,
  type RecipientFieldCard,
  type RecipientFieldDnd
} from '@/ds/RecipientField/RecipientField'
import { contactName } from '@common/features/contacts/contactNames'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import type { NewRuleLocationState } from '@common/features/rules/EmailRulesSettings'
import { settingsSectionPath } from '@common/features/settings/sections'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import {
  formatRecipient,
  hasRecipient,
  mergeRecipients,
  parseRecipients,
  withTypedAddressFirst,
  type Recipient
} from './recipients'
import { recipientChips } from './recipientChips'
import { useContactSuggestions } from './useContactSuggestions'

/** A list of addresses: separators, or several `@` */
function isList(text: string): boolean {
  return /[,;\n\r\t]/.test(text) || (text.match(/@/g) ?? []).length > 1
}

export interface RecipientInputProps {
  /** `to`, `cc`, `bcc`, `reply-to`: the `data-testid` of its parts */
  field: string
  label: string
  recipients: readonly Recipient[]
  onChange: (recipients: Recipient[]) => void
  inputValue: string
  onInputChange: (value: string) => void
  endActions?: ReactNode
  onFocus?: () => void
  autoFocus?: boolean
  actions?: Ref<RecipientFieldActions>
  /** Recipients dragged to another field, emails dropped here */
  dnd?: RecipientFieldDnd
  /** The addresses the server refused to send to, flagged as invalid */
  refused?: readonly string[]
  /**
   * False: its recipients can be removed, none added nor edited (the
   * answer to a restricted email)
   */
  canAdd?: boolean
}

/**
 * One recipient field of the composer: what is typed or pasted becomes
 * recipients (`Name <address>` or addresses, invalid ones kept and shown
 * as such), contacts are suggested as the user types.
 */
export function RecipientInput({
  field,
  label,
  recipients,
  onChange,
  inputValue,
  onInputChange,
  endActions,
  onFocus,
  autoFocus,
  actions,
  dnd,
  refused = [],
  canAdd = true
}: RecipientInputProps): ReactElement {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { notify } = useNotify()
  const { session } = useJmapSession()
  const hasRules = LINAGORA_CAPABILITIES.filter in session.capabilities
  const { contacts, loadMore } = useContactSuggestions(inputValue)
  // As twake-mui's MemberAutocomplete: the recipients of this field are not
  // suggested again, and a typed address already there lists nothing
  const suggestions = useMemo(
    () =>
      withTypedAddressFirst(
        contacts.map(contact => {
          const name = contactName(contact)
          return {
            id: contact.emailAddress,
            label: name ?? contact.emailAddress,
            ...(name === null ? {} : { secondary: contact.emailAddress })
          }
        }),
        inputValue,
        email => ({ id: email, label: email }),
        email => hasRecipient(recipients, email)
      ),
    [contacts, recipients, inputValue]
  )

  const chips = recipientChips(recipients, refused)
  /** The recipient taken back into the input, and where it stood */
  const edited = useRef<{ recipient: Recipient; index: number } | null>(null)

  const handleCommit = (text: string): void => {
    edited.current = null
    onChange(mergeRecipients(recipients, parseRecipients(text)))
    onInputChange('')
  }

  const handleRemove = (id: string): void => {
    onChange(recipients.filter(recipient => recipient.email !== id))
  }

  const handleEdit = (id: string): void => {
    const index = recipients.findIndex(recipient => recipient.email === id)
    const recipient = recipients[index]
    if (!recipient) return
    edited.current = { recipient, index }
    onChange(recipients.filter(other => other !== recipient))
    onInputChange(formatRecipient(recipient))
  }

  const handleCancelEdit = (): void => {
    const previous = edited.current
    edited.current = null
    onInputChange('')
    if (
      previous === null ||
      hasRecipient(recipients, previous.recipient.email)
    ) {
      return
    }
    onChange([
      ...recipients.slice(0, previous.index),
      previous.recipient,
      ...recipients.slice(previous.index)
    ])
  }

  // tmail-flutter's card of a recipient: copy the address, edit it, or
  // create a filtering rule from it
  const card: RecipientFieldCard = {
    labels: {
      edit: t('composer.recipients.editEmail'),
      createRule: t('composer.recipients.createRule')
    },
    onCopied: () => {
      notify({ message: t('email.address.copied'), severity: 'success' })
    },
    onCreateRule: hasRules
      ? id => {
          void navigate(settingsSectionPath('email-rules'), {
            state: { newRuleFrom: id } satisfies NewRuleLocationState
          })
        }
      : null,
    testIds: {
      card: 'recipient-card',
      edit: 'recipient-card-edit-button',
      createRule: 'recipient-card-create-rule-button'
    }
  }

  const handleSelect = (id: string): void => {
    edited.current = null
    const contact = contacts.find(candidate => candidate.emailAddress === id)
    onChange(
      mergeRecipients(recipients, [
        { name: contact ? contactName(contact) : null, email: id }
      ])
    )
    onInputChange('')
  }

  return (
    <RecipientField
      labels={{
        field: label,
        suggestions: t('composer.recipients.suggestions'),
        invalid: t('composer.recipients.invalid'),
        chipHelp: [
          t(
            canAdd
              ? 'composer.recipients.chipHelp'
              : 'composer.recipients.chipHelpLocked'
          ),
          ...(dnd?.onMoveBy === undefined
            ? []
            : [t('composer.recipients.moveHelp')])
        ].join(' '),
        removed: address => t('composer.recipients.removed', { address }),
        added: addresses =>
          addresses.length === 1
            ? t('composer.recipients.added', { address: addresses[0] ?? '' })
            : t('composer.recipients.addedMany', {
                smart_count: addresses.length
              }),
        count: count => t('composer.recipients.count', { smart_count: count }),
        more: count => t('composer.recipients.others', { smart_count: count }),
        showAll: count =>
          t('composer.recipients.showAll', { smart_count: count })
      }}
      chips={chips}
      inputValue={inputValue}
      onInputChange={onInputChange}
      onCommit={handleCommit}
      onRemove={handleRemove}
      onEdit={handleEdit}
      card={card}
      onCancelEdit={handleCancelEdit}
      suggestions={suggestions}
      onLoadMore={loadMore}
      onSelectSuggestion={handleSelect}
      isList={isList}
      status={t('composer.recipients.suggestionCount', {
        smart_count: suggestions.length
      })}
      endActions={endActions}
      onFocus={onFocus}
      autoFocus={autoFocus}
      actions={actions}
      dnd={dnd}
      canAdd={canAdd}
      testIds={{
        field: `composer-${field}-field`,
        input: `composer-${field}-input`,
        chip: 'recipient-chip',
        listbox: `composer-${field}-suggestions`,
        more: `composer-${field}-more`
      }}
    />
  )
}
