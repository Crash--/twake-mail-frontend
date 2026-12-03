import { useEffect, type ReactElement } from 'react'

import { OtherAppsSettings } from './OtherAppsSettings'
import { useAppAccountsCreationURL } from './useAppAccountsCreationURL'

/** "Use your mail in other apps", when the Workplace offers application accounts */
export function OtherAppsSettingsWrapper(): ReactElement | null {
  const { data: creationURL, error } = useAppAccountsCreationURL()

  useEffect(() => {
    if (error !== null) {
      console.warn('[settings] Cannot read the application accounts', error)
    }
  }, [error])

  if (creationURL === undefined || creationURL === null) return null

  return <OtherAppsSettings creationURL={creationURL} />
}
