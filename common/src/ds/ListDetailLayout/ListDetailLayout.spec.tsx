import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { renderDs } from '@/ds/testing/renderDs'
import { WithoutTablets } from '@/ds/useScreenSize/useScreenSize'

import { ListDetailLayout, SplitOnDesktop } from './ListDetailLayout'

/** jsdom has no PointerEvent: a mouse event that says its pointer */
function drag(
  element: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  clientX: number
): void {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(element, event)
}

function Mailbox({ initiallyOpen }: { initiallyOpen: boolean }): ReactElement {
  const [isOpen, setIsOpen] = useState(initiallyOpen)
  const handleOpen = (): void => {
    setIsOpen(true)
  }
  const handleClose = (): void => {
    setIsOpen(false)
  }
  return (
    <ListDetailLayout
      list={
        <button type="button" onClick={handleOpen}>
          Hello Alice
        </button>
      }
      detail={
        isOpen ? (
          <button type="button" onClick={handleClose}>
            Back
          </button>
        ) : null
      }
      placeholder={<p>No email selected</p>}
    />
  )
}

function SwitchableMailbox(): ReactElement {
  const [isSplit, setIsSplit] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsSplit(true)
        }}
      >
        Split
      </button>
      <SplitOnDesktop isEnabled={isSplit}>
        <Mailbox initiallyOpen />
      </SplitOnDesktop>
    </>
  )
}

describe('ListDetailLayout', () => {
  afterEach(resetViewport)

  it.each([390, 820, 1440])(
    'shows the open item instead of the list on a %i px screen',
    width => {
      mockViewport({ width })

      renderDs(<Mailbox initiallyOpen />)

      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
      expect(screen.queryByText('No email selected')).toBe(null)
    }
  )

  it.each([390, 820, 1440])(
    'shows the list alone when nothing is open on a %i px screen',
    width => {
      mockViewport({ width })

      renderDs(<Mailbox initiallyOpen={false} />)

      expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
      expect(screen.queryByText('No email selected')).toBe(null)
    }
  )

  it('shows the list beside the open item on a large tablet', () => {
    mockViewport({ width: 1024 })

    renderDs(<Mailbox initiallyOpen />)

    expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
  })

  it('fills the room beside the list with the placeholder on a large tablet', () => {
    mockViewport({ width: 1024 })

    renderDs(<Mailbox initiallyOpen={false} />)

    expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
    expect(screen.getByText('No email selected')).toBeVisible()
  })

  it('replaces the list with the open item on a large tablet without tablets', () => {
    mockViewport({ width: 1024 })

    renderDs(
      <WithoutTablets>
        <Mailbox initiallyOpen />
      </WithoutTablets>
    )

    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    expect(screen.queryByText('No email selected')).toBe(null)
  })

  it('gives the focus back to the list when the item closes beside it', async () => {
    mockViewport({ width: 1024 })
    renderDs(<Mailbox initiallyOpen={false} />)

    await userEvent.click(screen.getByRole('button', { name: 'Hello Alice' }))
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('No email selected')).toBeVisible()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Hello Alice' })).toHaveFocus()
    })
  })

  describe('with the list beside the item on desktops', () => {
    it('shows the list beside the open item on a desktop', () => {
      mockViewport({ width: 1440 })

      renderDs(
        <SplitOnDesktop isEnabled>
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
      expect(
        screen.getByRole('button', { name: 'Hello Alice' }).parentElement
      ).toHaveStyle({ width: '375px' })
    })

    it('fills the room beside the list with the placeholder', () => {
      mockViewport({ width: 1440 })

      renderDs(
        <SplitOnDesktop isEnabled>
          <Mailbox initiallyOpen={false} />
        </SplitOnDesktop>
      )

      expect(screen.getByText('No email selected')).toBeVisible()
    })

    it('gives the focus back to the list when the item closes', async () => {
      mockViewport({ width: 1440 })
      renderDs(
        <SplitOnDesktop isEnabled>
          <Mailbox initiallyOpen={false} />
        </SplitOnDesktop>
      )

      await userEvent.click(screen.getByRole('button', { name: 'Hello Alice' }))
      expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Back' }))

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: 'Hello Alice' })
        ).toHaveFocus()
      })
    })

    it('follows the choice at once, the item staying open', async () => {
      mockViewport({ width: 1440 })
      renderDs(<SwitchableMailbox />)
      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)

      await userEvent.click(screen.getByRole('button', { name: 'Split' }))

      expect(screen.getByRole('button', { name: 'Hello Alice' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
    })

    it('keeps one at a time in a frame narrower than a desktop', () => {
      mockViewport({ width: 800 })

      renderDs(
        <WithoutTablets>
          <SplitOnDesktop isEnabled>
            <Mailbox initiallyOpen />
          </SplitOnDesktop>
        </WithoutTablets>
      )

      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    })

    describe('with a list the user resizes', () => {
      function renderResizable(width: number): jest.Mock {
        const onWidthChange = jest.fn()
        renderDs(
          <SplitOnDesktop
            isEnabled
            listResizer={{
              width,
              onWidthChange,
              label: 'Resize the email list',
              'data-testid': 'list-resizer'
            }}
          >
            <Mailbox initiallyOpen />
          </SplitOnDesktop>
        )
        return onWidthChange
      }

      function listPane(): HTMLElement | null {
        return screen.getByRole('button', { name: 'Hello Alice' }).parentElement
      }

      it('shows the list at the width kept, with a separator beside it', () => {
        mockViewport({ width: 1440 })

        renderResizable(480)

        expect(listPane()).toHaveStyle({ width: '480px' })
        const separator = screen.getByRole('separator', {
          name: 'Resize the email list'
        })
        expect(separator).toHaveAttribute('aria-valuenow', '480')
        expect(separator).toHaveAttribute('aria-valuemin', '300')
        expect(separator).toHaveAttribute('aria-valuemax', '640')
        expect(separator).toHaveAttribute('aria-controls', listPane()?.id)
        expect(screen.getByTestId('list-resizer')).toBe(separator)
      })

      it('keeps the width set from the keyboard', async () => {
        mockViewport({ width: 1440 })
        const onWidthChange = renderResizable(375)

        screen.getByRole('separator').focus()
        await userEvent.keyboard('{ArrowRight}')

        expect(onWidthChange).toHaveBeenCalledWith(391)
      })

      it('follows the drag, and keeps the width where it is let go', () => {
        mockViewport({ width: 1440 })
        const onWidthChange = renderResizable(375)
        const separator = screen.getByRole('separator')

        drag(separator, 'pointerdown', 400)
        drag(separator, 'pointermove', 500)

        expect(listPane()).toHaveStyle({ width: '475px' })
        expect(onWidthChange).not.toHaveBeenCalled()

        drag(separator, 'pointerup', 500)

        expect(onWidthChange).toHaveBeenCalledWith(475)
      })

      it('follows the width kept again once a drag is cancelled', async () => {
        mockViewport({ width: 1440 })
        function ChangingWidth(): ReactElement {
          const [width, setWidth] = useState(375)
          return (
            <>
              <button
                type="button"
                onClick={() => {
                  setWidth(520)
                }}
              >
                Use 520 px
              </button>
              <SplitOnDesktop
                isEnabled
                listResizer={{
                  width,
                  onWidthChange: setWidth,
                  label: 'Resize the email list'
                }}
              >
                <Mailbox initiallyOpen />
              </SplitOnDesktop>
            </>
          )
        }
        renderDs(<ChangingWidth />)
        const separator = screen.getByRole('separator')

        drag(separator, 'pointerdown', 400)
        drag(separator, 'pointermove', 500)
        drag(separator, 'pointercancel', 0)
        await userEvent.click(
          screen.getByRole('button', { name: 'Use 520 px' })
        )

        expect(listPane()).toHaveStyle({ width: '520px' })
      })

      it('keeps the list at 375 px without a separator on a large tablet', () => {
        mockViewport({ width: 1024 })

        renderResizable(480)

        expect(listPane()).toHaveStyle({ width: '375px' })
        expect(screen.queryByRole('separator')).toBe(null)
      })
    })

    it.each([390, 820])('keeps one at a time on a %i px screen', width => {
      mockViewport({ width })

      renderDs(
        <SplitOnDesktop isEnabled>
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    })
  })

  it.each([
    [390, 'list-detail-pane'],
    [1024, 'list-detail-item'],
    [1440, 'list-detail-pane']
  ])(
    'names what slides in a view transition on a %i px screen',
    (width, name) => {
      mockViewport({ width })

      renderDs(<Mailbox initiallyOpen />)

      const pane = screen.getByRole('button', { name: 'Back' }).parentElement
      expect(pane).toHaveStyle({ viewTransitionName: name })
    }
  )
})
