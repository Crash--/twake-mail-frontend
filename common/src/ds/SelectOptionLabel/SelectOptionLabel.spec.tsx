import { screen } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { SelectOptionLabel } from './SelectOptionLabel'

describe('SelectOptionLabel', () => {
  it('follows the current choice with a check', () => {
    renderDs(
      <ul>
        <li data-testid="chosen">
          <SelectOptionLabel label="All time" isSelected />
        </li>
        <li data-testid="other">
          <SelectOptionLabel label="Last 7 days" isSelected={false} />
        </li>
      </ul>
    )

    const chosen = screen.getByTestId('chosen')
    const other = screen.getByTestId('other')
    expect(chosen).toHaveTextContent('All time')
    expect(other).toHaveTextContent('Last 7 days')
    expect(chosen.querySelector('svg')).not.toBe(null)
    expect(other.querySelector('svg')).toBe(null)
  })
})
