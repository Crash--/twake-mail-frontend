import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from 'react'

import type { SpaceBridge } from './spaceBridge'

/** `SpaceBridge.watchScroll` in a frame of TwakeSpace, null elsewhere */
export const SpaceScrollContext = createContext<
  SpaceBridge['watchScroll'] | null
>(null)

/**
 * The ref to give the box a view of the facade scrolls in: while it is
 * mounted, TwakeSpace hears whether it left its top. Takes a window too, as
 * virtuoso's `scrollerRef` does, and ignores it.
 */
export function useSpaceScrollRef(): (
  node: HTMLElement | Window | null
) => void {
  const watchScroll = useContext(SpaceScrollContext)
  const [scroller, setScroller] = useState<HTMLElement | null>(null)

  useEffect(
    () =>
      scroller === null || watchScroll === null
        ? undefined
        : watchScroll(scroller),
    [scroller, watchScroll]
  )

  // Outside a frame the view would render again for nothing
  return useCallback(
    (node: HTMLElement | Window | null): void => {
      if (watchScroll !== null) {
        setScroller(node instanceof HTMLElement ? node : null)
      }
    },
    [watchScroll]
  )
}
