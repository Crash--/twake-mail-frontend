import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantPanel } from './AssistantPanel'

describe('AssistantPanel', () => {
  it('keeps an empty live region while there is nothing to announce', () => {
    renderDs(<AssistantPanel label="Conversation" hasContent={false} />)

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.queryByRole('region')).toBe(null)
  })

  it('announces what it is given in its live region, and only that', () => {
    renderDs(
      <AssistantPanel
        label="Conversation"
        hasContent
        announcement="Found 2 emails"
      >
        <p>Older line</p>
      </AssistantPanel>
    )

    const region = screen.getByRole('region', { name: 'Conversation' })
    const status = within(region).getByRole('status')
    expect(status).toHaveTextContent(/^Found 2 emails$/)
    expect(status).not.toHaveTextContent('Older line')
  })

  it('shows the content in the region, outside of any live region', () => {
    renderDs(
      <AssistantPanel label="Conversation" hasContent announcement="Hi">
        <p>Archive them?</p>
      </AssistantPanel>
    )

    const line = screen.getByText('Archive them?')
    expect(
      screen.getByRole('region', { name: 'Conversation' })
    ).toContainElement(line)
    expect(line.closest('[role="status"], [aria-live]')).toBe(null)
  })

  it('shows the actions outside of the live region', () => {
    renderDs(
      <AssistantPanel
        label="Conversation"
        hasContent
        announcement="Archive them?"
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
