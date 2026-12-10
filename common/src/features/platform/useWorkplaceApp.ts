import type { Sdk } from '@linagora/twake-sdk'
import { useEffect, useState } from 'react'

import { useWorkplaceSdk } from './PlatformProvider'

/**
 * The client of the Twake Workplace of the user when the app of `slug` is
 * installed there (`GET /apps/`), null while that is unknown, without a
 * Workplace, or when `isEnabled` is false. Used by `useDriveSdk` and
 * `useChatSdk`.
 */
export function useWorkplaceApp(slug: string, isEnabled = true): Sdk | null {
  const workplaceSdk = useWorkplaceSdk()
  const sdk = isEnabled ? workplaceSdk : null
  // The client the apps were read from, when the app is one of them
  const [appSdk, setAppSdk] = useState<Sdk | null>(null)
  useEffect(() => {
    if (sdk === null) return
    let isCurrent = true
    // The client keeps the apps for the page, the platform bar asks for them too
    sdk
      .getAllApps()
      .then(apps => {
        if (isCurrent) {
          setAppSdk(apps.some(app => app.slug === slug) ? sdk : null)
        }
      })
      .catch((error: unknown) => {
        console.warn(`[${slug}] Cannot read the apps of the Workplace`, error)
      })
    return () => {
      isCurrent = false
    }
  }, [sdk, slug])
  return appSdk !== null && appSdk === sdk ? sdk : null
}
