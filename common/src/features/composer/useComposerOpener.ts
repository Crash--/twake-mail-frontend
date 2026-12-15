import { useCallback, useEffect, useRef } from 'react'

/** A menu, or its sheet: its items go away as soon as one is chosen */
const MENU_SELECTOR = '[role="menu"]'

/** The guards of a focus trap (MUI): they hand the focus on at once */
const FOCUS_GUARD_SELECTOR =
  '[data-testid="sentinelStart"], [data-testid="sentinelEnd"]'

const isInMenu = (element: Element): boolean =>
  element.closest(MENU_SELECTOR) !== null

/**
 * What opens a composer, the element to give the focus back to once it
 * closes. A menu item does not last (the menu closes as the composer opens,
 * issue #1141): the opener is then what had the focus before the menu, the
 * button that opened it (its "More" button, the ⋮ of a row) or the row.
 */
export function useComposerOpener(): () => Element | null {
  const beforeMenu = useRef<Element | null>(null)

  useEffect(() => {
    const keep = (event: FocusEvent): void => {
      const { target } = event
      if (!(target instanceof Element)) return
      if (isInMenu(target) || target.matches(FOCUS_GUARD_SELECTOR)) return
      beforeMenu.current = target
    }
    document.addEventListener('focusin', keep, true)
    return (): void => {
      document.removeEventListener('focusin', keep, true)
    }
  }, [])

  return useCallback((): Element | null => {
    const focused = document.activeElement
    if (focused === null || !isInMenu(focused)) return focused
    return beforeMenu.current
  }, [])
}
