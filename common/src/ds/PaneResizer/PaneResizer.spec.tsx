import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { PaneResizer } from './PaneResizer'

/** jsdom has no PointerEvent: a mouse event that says its pointer */
function pointer(
  element: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  clientX: number
): void {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(element, event)
}

function renderResizer(value = 375): {
  onChange: jest.Mock
  onChangeCommitted: jest.Mock
} {
  const onChange = jest.fn()
  const onChangeCommitted = jest.fn()
  renderDs(
    <PaneResizer
      value={value}
      min={300}
      max={640}
      defaultValue={375}
      label="Resize the email list"
      controls="email-list"
      onChange={onChange}
      onChangeCommitted={onChangeCommitted}
      data-testid="list-resizer"
    />
  )
  return { onChange, onChangeCommitted }
}

describe('PaneResizer', () => {
  it('is a focusable vertical separator giving its width and bounds', () => {
    renderResizer(420)

    const separator = screen.getByRole('separator', {
      name: 'Resize the email list'
    })
    expect(separator).toHaveAttribute('aria-orientation', 'vertical')
    expect(separator).toHaveAttribute('aria-valuenow', '420')
    expect(separator).toHaveAttribute('aria-valuemin', '300')
    expect(separator).toHaveAttribute('aria-valuemax', '640')
    expect(separator).toHaveAttribute('aria-controls', 'email-list')
    expect(separator).toHaveAttribute('tabindex', '0')
    expect(screen.getByTestId('list-resizer')).toBe(separator)
  })

  it.each([
    ['{ArrowRight}', 375, 391],
    ['{ArrowLeft}', 375, 359],
    ['{ArrowRight}', 630, 640],
    ['{ArrowLeft}', 310, 300],
    ['{Home}', 420, 300],
    ['{End}', 420, 640]
  ])('with %s from %i px, sets %i px', async (key, value, expected) => {
    const { onChangeCommitted } = renderResizer(value)

    screen.getByRole('separator').focus()
    await userEvent.keyboard(key)

    expect(onChangeCommitted).toHaveBeenCalledWith(expected)
  })

  it('goes back to the default width on a double click', async () => {
    const { onChangeCommitted } = renderResizer(520)

    await userEvent.dblClick(screen.getByRole('separator'))

    expect(onChangeCommitted).toHaveBeenLastCalledWith(375)
  })

  it('follows the pointer while dragged and commits where it is let go', () => {
    const { onChange, onChangeCommitted } = renderResizer(375)
    const separator = screen.getByRole('separator')

    pointer(separator, 'pointerdown', 400)
    pointer(separator, 'pointermove', 460)
    expect(onChange).toHaveBeenLastCalledWith(435)
    expect(onChangeCommitted).not.toHaveBeenCalled()

    pointer(separator, 'pointermove', 1400)
    expect(onChange).toHaveBeenLastCalledWith(640)

    pointer(separator, 'pointerup', 500)
    expect(onChangeCommitted).toHaveBeenCalledWith(475)
  })

  it('keeps the width on a click without a move', () => {
    const { onChange, onChangeCommitted } = renderResizer(375)
    const separator = screen.getByRole('separator')

    pointer(separator, 'pointerdown', 400)
    pointer(separator, 'pointerup', 400)

    expect(onChange).not.toHaveBeenCalled()
    expect(onChangeCommitted).not.toHaveBeenCalled()
  })

  it('drops the dragged width when the drag is cancelled', () => {
    const { onChange, onChangeCommitted } = renderResizer(375)
    const separator = screen.getByRole('separator')

    pointer(separator, 'pointerdown', 400)
    pointer(separator, 'pointermove', 460)
    pointer(separator, 'pointercancel', 0)

    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(onChangeCommitted).not.toHaveBeenCalled()
  })

  it('ignores the pointer moving over it without a drag', () => {
    const { onChange } = renderResizer(375)

    pointer(screen.getByRole('separator'), 'pointermove', 460)

    expect(onChange).not.toHaveBeenCalled()
  })
})
