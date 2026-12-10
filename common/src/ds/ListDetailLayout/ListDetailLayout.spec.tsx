import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'

import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { renderDs } from '@/ds/testing/renderDs'
import { WithoutTablets } from '@/ds/useScreenSize/useScreenSize'

import {
  ListDetailLayout,
  ResizableList,
  SplitOnDesktop
} from './ListDetailLayout'
import {
  maxSplitListHeight,
  maxSplitListWidth,
  MIN_SPLIT_ITEM_HEIGHT,
  MIN_SPLIT_ITEM_WIDTH,
  MIN_SPLIT_LIST_HEIGHT,
  MIN_SPLIT_LIST_WIDTH,
  SPLIT_LIST_HEIGHT
} from './SplitListPane'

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

function ResizableMailbox({
  onResize
}: {
  onResize: (width: number) => void
}): ReactElement {
  const [width, setWidth] = useState(420)
  const handleResize = (next: number): void => {
    setWidth(next)
    onResize(next)
  }
  return (
    <ResizableList width={width} label="Resize" onResize={handleResize}>
      <Mailbox initiallyOpen />
    </ResizableList>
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
      <SplitOnDesktop position={isSplit ? 'beside' : null}>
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
        <SplitOnDesktop position="beside">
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
        <SplitOnDesktop position="beside">
          <Mailbox initiallyOpen={false} />
        </SplitOnDesktop>
      )

      expect(screen.getByText('No email selected')).toBeVisible()
    })

    it('gives the focus back to the list when the item closes', async () => {
      mockViewport({ width: 1440 })
      renderDs(
        <SplitOnDesktop position="beside">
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
          <SplitOnDesktop position="beside">
            <Mailbox initiallyOpen />
          </SplitOnDesktop>
        </WithoutTablets>
      )

      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    })

    it.each([390, 820])('keeps one at a time on a %i px screen', width => {
      mockViewport({ width })

      renderDs(
        <SplitOnDesktop position="beside">
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    })
  })

  describe('with the item below the list on desktops', () => {
    it('shows the open item under the list on a desktop', () => {
      mockViewport({ width: 1440 })

      renderDs(
        <SplitOnDesktop position="below">
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      const list = screen.getByRole('button', {
        name: 'Hello Alice'
      }).parentElement
      expect(list).toHaveStyle({ height: `${SPLIT_LIST_HEIGHT}px` })
      expect(list?.parentElement).toHaveClass('u-flex-column')
      expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
    })

    it('fills the room under the list with the placeholder', () => {
      mockViewport({ width: 1440 })

      renderDs(
        <SplitOnDesktop position="below">
          <Mailbox initiallyOpen={false} />
        </SplitOnDesktop>
      )

      expect(screen.getByText('No email selected')).toBeVisible()
    })

    it('keeps the item beside the list on a large tablet', () => {
      mockViewport({ width: 1024 })

      renderDs(
        <SplitOnDesktop position="below">
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      const list = screen.getByRole('button', {
        name: 'Hello Alice'
      }).parentElement
      expect(list?.parentElement).not.toHaveClass('u-flex-column')
    })

    it.each([390, 820])('keeps one at a time on a %i px screen', width => {
      mockViewport({ width })

      renderDs(
        <SplitOnDesktop position="below">
          <Mailbox initiallyOpen />
        </SplitOnDesktop>
      )

      expect(screen.queryByRole('button', { name: 'Hello Alice' })).toBe(null)
    })

    it('is as tall as chosen, and resized with the separator', async () => {
      mockViewport({ width: 1440 })
      const handleResizeHeight = jest.fn()
      renderDs(
        <SplitOnDesktop position="below">
          <ResizableList
            width={420}
            height={300}
            label="Resize"
            onResize={jest.fn()}
            onResizeHeight={handleResizeHeight}
          >
            <Mailbox initiallyOpen />
          </ResizableList>
        </SplitOnDesktop>
      )
      const list = screen.getByRole('button', {
        name: 'Hello Alice'
      }).parentElement
      expect(list).toHaveStyle({ height: '300px' })
      const separator = screen.getByRole('separator', { name: 'Resize' })
      expect(separator).toHaveAttribute('aria-orientation', 'horizontal')

      separator.focus()
      await userEvent.keyboard('{ArrowDown}')

      expect(handleResizeHeight).toHaveBeenCalledWith(316)
    })

    it('leaves the item its shortest height', () => {
      expect(maxSplitListHeight(800)).toBe(800 - MIN_SPLIT_ITEM_HEIGHT)
      expect(maxSplitListHeight(300)).toBe(MIN_SPLIT_LIST_HEIGHT)
    })
  })

  describe('with a resizable list', () => {
    it('has no separator without it', () => {
      mockViewport({ width: 1024 })

      renderDs(<Mailbox initiallyOpen />)

      expect(screen.queryByRole('separator')).toBe(null)
    })

    it('is as wide as chosen, and resized with the separator', async () => {
      mockViewport({ width: 1024 })
      const handleResize = jest.fn()
      renderDs(<ResizableMailbox onResize={handleResize} />)
      const list = screen.getByRole('button', {
        name: 'Hello Alice'
      }).parentElement
      expect(list).toHaveStyle({ width: '420px' })

      screen.getByRole('separator', { name: 'Resize' }).focus()
      await userEvent.keyboard('{ArrowRight}')

      expect(list).toHaveStyle({ width: '436px' })
      expect(handleResize).toHaveBeenCalledWith(436)
    })

    it('keeps the list at its narrowest width', () => {
      mockViewport({ width: 1024 })

      renderDs(
        <ResizableList width={100} label="Resize" onResize={jest.fn()}>
          <Mailbox initiallyOpen />
        </ResizableList>
      )

      expect(screen.getByRole('separator', { name: 'Resize' })).toHaveAttribute(
        'aria-valuenow',
        String(MIN_SPLIT_LIST_WIDTH)
      )
    })

    it('leaves the item its narrowest width', () => {
      expect(maxSplitListWidth(1000)).toBe(1000 - MIN_SPLIT_ITEM_WIDTH)
      expect(maxSplitListWidth(500)).toBe(MIN_SPLIT_LIST_WIDTH)
    })

    it('has no separator when the item replaces the list', () => {
      mockViewport({ width: 390 })

      renderDs(
        <ResizableList width={420} label="Resize" onResize={jest.fn()}>
          <Mailbox initiallyOpen />
        </ResizableList>
      )

      expect(screen.queryByRole('separator')).toBe(null)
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
