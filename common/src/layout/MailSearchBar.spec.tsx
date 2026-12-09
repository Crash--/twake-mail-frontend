import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'

import { MailboxPickerProvider } from '@common/features/mailbox/MailboxPickerProvider'
import type { ListFilter } from '@common/features/thread/listFilter'
import {
  ListFilterProvider,
  useReportListFilter
} from '@common/features/thread/ListFilterProvider'
import { makeFakeJmapServer } from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import { MailSearchBar } from './MailSearchBar'

function FilteredList({ filter }: { filter: ListFilter }): null {
  useReportListFilter(filter)
  return null
}

async function renderBar(listFilter: ListFilter | null): Promise<void> {
  const list: ReactElement | null =
    listFilter === null ? null : <FilteredList filter={listFilter} />
  renderWithProviders(
    <MailboxPickerProvider>
      <ListFilterProvider>
        {list}
        <MailSearchBar />
      </ListFilterProvider>
    </MailboxPickerProvider>,
    {
      route: '/mailbox/mailbox-inbox',
      path: '*',
      withJmapSession: true,
      jmapServer: makeFakeJmapServer({ emails: [] })
    }
  )
  await screen.findByRole('combobox', { name: 'Search emails' })
}

jest.setTimeout(15_000)

describe('MailSearchBar', () => {
  it('starts with the filter of the list on screen picked', async () => {
    await renderBar('attachments')

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Search emails' })
    )

    expect(
      screen.getByRole('button', { name: 'Has attachment' })
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens the advanced search with the filter of the list checked', async () => {
    await renderBar('unread')

    await userEvent.click(screen.getByTestId('advanced-search-button'))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('checkbox', { name: 'Unread' })
    ).toBeChecked()
  })

  it('starts with nothing picked over an unfiltered list', async () => {
    await renderBar(null)

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Search emails' })
    )

    expect(
      screen.getByRole('button', { name: 'Has attachment' })
    ).toHaveAttribute('aria-pressed', 'false')
  })
})
