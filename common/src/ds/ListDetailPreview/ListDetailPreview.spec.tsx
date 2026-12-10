import { screen, within } from '@testing-library/react'

import { renderDs } from '@/ds/testing/renderDs'

import { ListDetailPreview } from './ListDetailPreview'

describe('ListDetailPreview', () => {
  it.each([
    ['single', 'row'],
    ['beside', 'row'],
    ['below', 'column']
  ] as const)('draws the %s layout, hidden', (layout, direction) => {
    renderDs(<ListDetailPreview layout={layout} data-testid="preview" />)

    const preview = screen.getByTestId('preview')
    expect(preview).toHaveAttribute('aria-hidden', 'true')
    expect(preview).toHaveAttribute('data-layout', layout)
    expect(preview).toHaveStyle({ flexDirection: direction })
  })

  it('draws the list alone, its rows with their avatar, for a single view', () => {
    renderDs(<ListDetailPreview layout="single" data-testid="preview" />)

    const preview = screen.getByTestId('preview')
    expect(within(preview).getByText('Marc Petit')).toBeInTheDocument()
    expect(within(preview).getByText('MP')).toBeInTheDocument()
    expect(within(preview).getByText('Mon')).toBeInTheDocument()
    expect(screen.queryByTestId('list-detail-preview-item')).toBe(null)
  })

  it('opens the first email beside the list, without the times of the rows', () => {
    renderDs(<ListDetailPreview layout="beside" data-testid="preview" />)

    const item = screen.getByTestId('list-detail-preview-item')
    expect(within(item).getByText('Mockups for the demo')).toBeInTheDocument()
    expect(within(item).getByText(/new screens/)).toBeInTheDocument()
    expect(within(screen.getByTestId('preview')).queryByText('10:34')).toBe(
      null
    )
  })

  it('opens the first email below two rows of the list', () => {
    renderDs(<ListDetailPreview layout="below" data-testid="preview" />)

    const preview = screen.getByTestId('preview')
    expect(within(preview).queryByText('Marc Petit')).toBe(null)
    expect(
      within(screen.getByTestId('list-detail-preview-item')).getByText(
        'Sophie Martin'
      )
    ).toBeInTheDocument()
  })

  it('draws only spans, to sit in the label of a radio', () => {
    renderDs(<ListDetailPreview layout="beside" data-testid="preview" />)

    const preview = screen.getByTestId('preview')
    const tags = new Set(
      [preview, ...preview.querySelectorAll('*')].map(node => node.tagName)
    )
    expect([...tags]).toEqual(['SPAN'])
  })
})
