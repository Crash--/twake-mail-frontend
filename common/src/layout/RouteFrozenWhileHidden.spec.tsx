import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { Link, Route, useLocation, useOutlet } from 'react-router'

import { ListDetailLayout } from '@/ds/ListDetailLayout/ListDetailLayout'
import { mockViewport, resetViewport } from '@/ds/testing/mockViewport'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { RouteFrozenWhileHidden } from './RouteFrozenWhileHidden'

/** The paths the rows of the list were rendered for */
const rowRenders: string[] = []

function Rows({ pathname }: { pathname: string }): ReactElement {
  rowRenders.push(pathname)
  return (
    <div>
      <p>{`List at ${pathname}`}</p>
      <Link to="/inbox/email/1">Email 1</Link>
    </div>
  )
}

function List(): ReactElement {
  const { pathname } = useLocation()
  return <Rows pathname={pathname} />
}

function Email(): ReactElement {
  return (
    <div>
      <Link to="/inbox/email/2">Next email</Link>
      <Link to="/inbox">Back</Link>
    </div>
  )
}

function InboxPage(): ReactElement {
  const email = useOutlet()
  return (
    <ListDetailLayout
      list={
        <RouteFrozenWhileHidden>
          <List />
        </RouteFrozenWhileHidden>
      }
      detail={email}
      placeholder={<p>No email selected</p>}
    />
  )
}

function renderInbox(): void {
  renderWithProviders(<InboxPage />, {
    route: '/inbox',
    path: '/inbox',
    childRoutes: <Route path="email/:emailId" element={<Email />} />
  })
}

describe('RouteFrozenWhileHidden', () => {
  beforeEach(() => {
    rowRenders.length = 0
  })
  afterEach(resetViewport)

  it('renders nothing of the list again while an email hides it', async () => {
    mockViewport({ width: 1440 })
    renderInbox()
    const rendersBeforeOpening = rowRenders.length

    await userEvent.click(screen.getByRole('link', { name: 'Email 1' }))
    await userEvent.click(screen.getByRole('link', { name: 'Next email' }))

    expect(rowRenders.length).toBe(rendersBeforeOpening)
    expect(screen.getByText('List at /inbox')).not.toBeVisible()
  })

  it('follows the route again once the list shows', async () => {
    mockViewport({ width: 1440 })
    renderInbox()

    await userEvent.click(screen.getByRole('link', { name: 'Email 1' }))
    await userEvent.click(screen.getByRole('link', { name: 'Back' }))

    expect(screen.getByText('List at /inbox')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Email 1' })).toBeVisible()
  })

  it('follows the route beside the open email', async () => {
    mockViewport({ width: 1024 })
    renderInbox()

    await userEvent.click(screen.getByRole('link', { name: 'Email 1' }))

    expect(screen.getByText('List at /inbox/email/1')).toBeVisible()
  })
})
