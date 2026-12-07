import { Button, Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { SettingsOptionGroup } from '@/ds/SettingsOption/SettingsOption'

import { useI18n } from '@common/i18n/useI18n'

export interface OtherAppsSettingsProps {
  /** Page where the user creates an application account */
  creationURL: string
}

/** Leads to the creation of an application account, for a mail client */
export function OtherAppsSettings({
  creationURL
}: OtherAppsSettingsProps): ReactElement {
  const { t } = useI18n()
  const connectLabel = t('settings.preferences.otherApps.connect')

  return (
    <SettingsOptionGroup title={t('settings.preferences.otherApps.title')}>
      <Typography
        variant="caption"
        component="p"
        color="textSecondary"
        className="u-mb-1"
      >
        {t('settings.preferences.otherApps.description')}
      </Typography>
      <Button
        variant="contained"
        component="a"
        href={creationURL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${connectLabel} (${t('common.opensInNewTab')})`}
      >
        {connectLabel}
      </Button>
    </SettingsOptionGroup>
  )
}
