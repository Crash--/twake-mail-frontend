import { useState } from 'react'

/**
 * `value`, or the one it had when `isFrozen` turned true, as long as it
 * stays true: what a hidden part of the page shows needs not follow the
 * changes it would render for nobody
 */
export function useFrozenWhile<T>(value: T, isFrozen: boolean): T {
  const [kept, setKept] = useState(value)
  if (!isFrozen && !Object.is(kept, value)) setKept(value)
  return isFrozen ? kept : value
}
