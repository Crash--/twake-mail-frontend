import { MenuItem, TextField } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { SettingsOptionGroup } from '@/ds/SettingsOption/SettingsOption'
import { SecondaryText } from '@/ds/SecondaryText/SecondaryText'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'

import {
  isListQuickActionId,
  LIST_QUICK_ACTION_IDS,
  MAX_LIST_QUICK_ACTIONS,
  type ListQuickActionId
} from './listQuickActions'

/** The value of an empty slot ("None") */
const NONE = 'none'

// The names of the menus where they exist; the toggles say both ways
const ACTION_LABELS: Record<ListQuickActionId, TranslationKey> = {
  'open-in-new-tab': 'thread.row.openInNewTab',
  'toggle-seen': 'settings.preferences.quickActions.toggleSeen',
  'toggle-star': 'settings.preferences.quickActions.toggleStar',
  archive: 'emailActions.menu.archive',
  move: 'emailActions.menu.moveMessage',
  remove: 'settings.preferences.quickActions.remove',
  spam: 'settings.preferences.quickActions.spam',
  'label-as': 'labels.labelAs'
}

export interface ListQuickActionsSettingProps {
  value: readonly ListQuickActionId[]
  isDisabled?: boolean
  onChange: (value: readonly ListQuickActionId[]) => void
}

/**
 * Settings > Preferences: the buttons a row of the email list shows on
 * hover before "More", one list of choices per button, in their order. An
 * action picked for a button is not offered to the others; "None" empties
 * a button, the next ones move up.
 */
export function ListQuickActionsSetting({
  value,
  isDisabled = false,
  onChange
}: ListQuickActionsSettingProps): ReactElement {
  const { t } = useI18n()
  const slots = Array.from(
    { length: MAX_LIST_QUICK_ACTIONS },
    (_, index) => value[index] ?? null
  )

  const handleChange = (index: number, picked: string): void => {
    const next = slots.map((id, slot) =>
      slot !== index ? id : isListQuickActionId(picked) ? picked : null
    )
    onChange(next.filter(id => id !== null))
  }

  return (
    <SettingsOptionGroup title={t('settings.preferences.groups.quickActions')}>
      <SecondaryText component="p" className="u-mb-1">
        {t('settings.preferences.quickActionsDescription', {
          count: MAX_LIST_QUICK_ACTIONS,
          more: t('emailActions.menu.label')
        })}
      </SecondaryText>
      {slots.map((id, index) => (
        <TextField
          // The buttons are numbered: a key per position
          key={`slot-${index + 1}`}
          select
          fullWidth
          size="small"
          className="u-mb-1"
          label={t('settings.preferences.quickActionSlot', {
            number: index + 1
          })}
          value={id ?? NONE}
          disabled={isDisabled}
          onChange={event => {
            handleChange(index, event.target.value)
          }}
          data-testid={`list-quick-action-${index + 1}`}
        >
          <MenuItem value={NONE} data-testid="list-quick-action-option-none">
            {t('settings.preferences.quickActionNone')}
          </MenuItem>
          {LIST_QUICK_ACTION_IDS.map(option => (
            <MenuItem
              key={option}
              value={option}
              // Already the action of another button
              disabled={option !== id && slots.includes(option)}
              data-testid={`list-quick-action-option-${option}`}
            >
              {t(ACTION_LABELS[option])}
            </MenuItem>
          ))}
        </TextField>
      ))}
    </SettingsOptionGroup>
  )
}
