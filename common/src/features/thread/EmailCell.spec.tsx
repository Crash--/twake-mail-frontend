import { screen } from '@testing-library/react'
import type { ComponentProps } from 'react'

import {
  addressAvatar,
  formatAddressNames
} from '@common/features/email/addresses'
import type * as Addresses from '@common/features/email/addresses'
import { makeEmail } from '@common/testing/fakeJmapServer'
import { renderWithProviders } from '@common/testing/renderWithProviders'

import type { ScreenSize } from '@/ds/useScreenSize/useScreenSize'

import { EmailCell, type EmailColumnId } from './EmailCell'

jest.mock('@common/features/email/addresses', () => {
  const actual = jest.requireActual<typeof Addresses>(
    '@common/features/email/addresses'
  )
  return {
    ...actual,
    addressAvatar: jest.fn(actual.addressAvatar),
    formatAddressNames: jest.fn(actual.formatAddressNames)
  }
})

const row = { ...makeEmail({ id: 'email-1' }), snippet: null, thread: null }

function renderCell(
  column: EmailColumnId,
  {
    screenSize = 'desktop',
    cellRow = row
  }: {
    screenSize?: ScreenSize
    cellRow?: ComponentProps<typeof EmailCell>['row']
  } = {}
): void {
  renderWithProviders(
    <div data-testid={`cell-${column}`}>
      <EmailCell
        getEmailPath={id => `/mailbox/inbox/email/${id}`}
        showRecipients={false}
        onToggleStar={jest.fn()}
        onToggleSeen={jest.fn()}
        onRemove={jest.fn()}
        deletesForever={false}
        onOpenMenu={jest.fn()}
        onMove={jest.fn()}
        openEmailId={null}
        screenSize={screenSize}
        isHandheld={false}
        row={cellRow}
        column={{ id: column, label: column }}
      />
    </div>,
    { withJmapSession: true }
  )
}

describe('EmailCell', () => {
  afterEach(() => {
    jest.clearAllMocks()
  })

  // A table renders the cell once per column: 4 times for a wide row, 2 for
  // a compact one, 3 with its checkbox
  it.each<[EmailColumnId, boolean, boolean]>([
    ['lead', false, false],
    ['sender', true, true],
    ['subject', false, true],
    ['trailing', false, false],
    ['select', true, false],
    ['message', false, true],
    // The avatar of a compact row with a checkbox, in a list wide enough
    ['avatar', true, false]
  ])(
    'builds in the %s column only what it shows (avatar %s, names %s)',
    async (column, hasAvatar, hasNames) => {
      renderCell(column)

      expect(await screen.findByTestId(`cell-${column}`)).toBeInTheDocument()
      expect(jest.mocked(addressAvatar).mock.calls.length > 0).toBe(hasAvatar)
      expect(jest.mocked(formatAddressNames).mock.calls.length > 0).toBe(
        hasNames
      )
    }
  )

  // The compact row of a desktop split view, as a tablet
  it.each<[ScreenSize, string]>([
    ['desktop', '8px'],
    ['tablet', '8px'],
    ['mobile', '4px']
  ])(
    'leaves room before the subject of a compact row on a %s (%s)',
    async (screenSize, gap) => {
      renderCell('message', {
        screenSize,
        cellRow: {
          ...row,
          'header:Importance:asText': 'high',
          snippet: null,
          thread: null
        }
      })

      expect(await screen.findByTestId('important-flag-icon')).toHaveStyle({
        marginRight: gap
      })
    }
  )
})
