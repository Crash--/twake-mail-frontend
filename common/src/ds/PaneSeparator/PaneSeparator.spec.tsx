import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { renderDs } from '@/ds/testing/renderDs'

import { PaneSeparator, type PaneSeparatorOrientation } from './PaneSeparator'

function Panes({
  orientation,
  onCommit
}: {
  orientation?: PaneSeparatorOrientation
  onCommit: (value: number) => void
}): ReactElement {
  const [width, setWidth] = useState(400)
  return (
    <PaneSeparator
      label="Resize the list"
      value={width}
      min={300}
      max={600}
      orientation={orientation}
      onChange={setWidth}
      onChangeCommitted={onCommit}
    />
  )
}

function renderPanes(orientation?: PaneSeparatorOrientation): {
  onCommit: jest.Mock
  separator: HTMLElement
} {
  const onCommit = jest.fn()
  renderDs(<Panes orientation={orientation} onCommit={onCommit} />)
  return {
    onCommit,
    separator: screen.getByRole('separator', { name: 'Resize the list' })
  }
}

/** jsdom has no PointerEvent: a mouse event of the pointer type */
function firePointer(
  target: HTMLElement,
  type: string,
  clientX: number,
  clientY = 0
): void {
  fireEvent(
    target,
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX,
      clientY
    })
  )
}

describe('PaneSeparator', () => {
  it('tells its orientation, value and bounds', () => {
    const { separator } = renderPanes()

    expect(separator).toHaveAttribute('aria-orientation', 'vertical')
    expect(separator).toHaveAttribute('aria-valuenow', '400')
    expect(separator).toHaveAttribute('aria-valuemin', '300')
    expect(separator).toHaveAttribute('aria-valuemax', '600')
  })

  it('moves with the arrow keys, further with Shift', async () => {
    const { separator, onCommit } = renderPanes()
    await userEvent.tab()
    expect(separator).toHaveFocus()

    await userEvent.keyboard('{ArrowRight}')
    expect(separator).toHaveAttribute('aria-valuenow', '416')
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(separator).toHaveAttribute('aria-valuenow', '352')
    expect(onCommit).toHaveBeenLastCalledWith(352)
  })

  it('goes to its bounds with Home and End, and never past them', async () => {
    const { separator } = renderPanes()
    await userEvent.tab()

    await userEvent.keyboard('{End}')
    expect(separator).toHaveAttribute('aria-valuenow', '600')
    await userEvent.keyboard('{ArrowRight}')
    expect(separator).toHaveAttribute('aria-valuenow', '600')
    await userEvent.keyboard('{Home}')
    expect(separator).toHaveAttribute('aria-valuenow', '300')
  })

  it('follows the pointer, and keeps the width where it is dropped', () => {
    const { separator, onCommit } = renderPanes()

    firePointer(separator, 'pointerdown', 100)
    firePointer(separator, 'pointermove', 150)
    expect(separator).toHaveAttribute('aria-valuenow', '450')
    expect(onCommit).not.toHaveBeenCalled()

    firePointer(separator, 'pointermove', 1000)
    firePointer(separator, 'pointerup', 1000)
    expect(separator).toHaveAttribute('aria-valuenow', '600')
    expect(onCommit).toHaveBeenCalledWith(600)
  })

  it('commits nothing on a click without a move', () => {
    const { separator, onCommit } = renderPanes()

    firePointer(separator, 'pointerdown', 100)
    firePointer(separator, 'pointermove', 100)
    firePointer(separator, 'pointerup', 100)

    expect(onCommit).not.toHaveBeenCalled()
  })

  it('does not move with the pointer before it is pressed', () => {
    const { separator } = renderPanes()

    firePointer(separator, 'pointermove', 150)

    expect(separator).toHaveAttribute('aria-valuenow', '400')
  })

  describe('between stacked panes', () => {
    it('tells its orientation', () => {
      const { separator } = renderPanes('horizontal')

      expect(separator).toHaveAttribute('aria-orientation', 'horizontal')
    })

    it('moves with the up and down arrows only', async () => {
      const { separator, onCommit } = renderPanes('horizontal')
      await userEvent.tab()

      await userEvent.keyboard('{ArrowDown}')
      expect(separator).toHaveAttribute('aria-valuenow', '416')
      await userEvent.keyboard('{ArrowRight}')
      expect(separator).toHaveAttribute('aria-valuenow', '416')
      await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')
      expect(separator).toHaveAttribute('aria-valuenow', '352')
      expect(onCommit).toHaveBeenLastCalledWith(352)
    })

    it('follows the pointer up and down', () => {
      const { separator, onCommit } = renderPanes('horizontal')

      firePointer(separator, 'pointerdown', 0, 100)
      firePointer(separator, 'pointermove', 500, 160)
      firePointer(separator, 'pointerup', 500, 160)

      expect(separator).toHaveAttribute('aria-valuenow', '460')
      expect(onCommit).toHaveBeenCalledWith(460)
    })
  })
})
