import { useContext, type ReactElement, type ReactNode } from 'react'
import {
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_RouteContext as RouteContext
} from 'react-router'

import { useIsListHidden } from '@/ds/ListDetailLayout/ListDetailLayout'
import { useFrozenWhile } from '@/ds/useFrozenWhile/useFrozenWhile'

/**
 * Wraps the list of a `ListDetailLayout`. While the list is kept hidden
 * behind the open email (desktops), what is inside sees the route it had
 * when the email opened: each navigation would otherwise render the whole
 * list again, its rows reading the route (`useLocation`, `useMatch`,
 * `useNavigate`, `useHref`), for a list nobody sees. Shown again, it reads
 * the current route at once.
 *
 * React still calls the components reading the route on a navigation (it
 * does not stop at a provider whose value is the same), but finds that
 * nothing they read changed, and renders nothing below them again.
 *
 * React Router has no public way to give a part of the tree another
 * location: this provides its own contexts again, with the values they had
 * (`UNSAFE_LocationContext`, `UNSAFE_RouteContext`).
 */
export function RouteFrozenWhileHidden({
  children
}: {
  children: ReactNode
}): ReactElement {
  const isHidden = useIsListHidden()
  const location = useFrozenWhile(useContext(LocationContext), isHidden)
  const route = useFrozenWhile(useContext(RouteContext), isHidden)
  return (
    <LocationContext.Provider value={location}>
      <RouteContext.Provider value={route}>{children}</RouteContext.Provider>
    </LocationContext.Provider>
  )
}
