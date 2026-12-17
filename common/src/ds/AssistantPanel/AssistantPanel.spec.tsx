import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantPanel } from './AssistantPanel'

describe('AssistantPanel', () => {
  it('keeps an empty live region, and no region, while there is nothing to show', () => {
    renderDs(<AssistantPanel label="Conversation" hasContent={false} />)

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.queryByRole('region')).toBe(null)
  })

  it('is a named region with what is said in its live region', () => {
    renderDs(
      <AssistantPanel label="Conversation" hasContent>
        <p>Found 2 emails</p>
      </AssistantPanel>
    )

    const region = screen.getByRole('region', { name: 'Conversation' })
    expect(
      within(within(region).getByRole('status')).getByText('Found 2 emails')
    ).toBeVisible()
  })

  it('shows the actions outside of the live region', () => {
    renderDs(
      <AssistantPanel
        label="Conversation"
        hasContent
        actions={<button type="button">Allow</button>}
      >
        <p>Archive them?</p>
      </AssistantPanel>
    )

    const allow = screen.getByRole('button', { name: 'Allow' })
    expect(
      screen.getByRole('region', { name: 'Conversation' })
    ).toContainElement(allow)
    expect(screen.getByRole('status')).not.toContainElement(allow)
  })

  it('is reached with the keyboard once it has content, so that a long answer scrolls', async () => {
    renderDs(
      <AssistantPanel label="Conversation" hasContent>
        <p>A long answer</p>
      </AssistantPanel>
    )

    await userEvent.tab()

    expect(screen.getByRole('region', { name: 'Conversation' })).toHaveFocus()
  })

  it('passes its test id to the panel', () => {
    renderDs(
      <AssistantPanel
        label="Conversation"
        hasContent
        data-testid="assistant-panel"
      >
        <p>Hi</p>
      </AssistantPanel>
    )

    expect(screen.getByTestId('assistant-panel')).toBe(
      screen.getByRole('region', { name: 'Conversation' })
    )
  })
})
