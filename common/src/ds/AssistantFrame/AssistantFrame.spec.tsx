import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantFrame } from './AssistantFrame'

describe('AssistantFrame', () => {
  it('shows the button, the field and the panel', () => {
    renderDs(
      <AssistantFrame
        button={<button type="button">Ask the assistant</button>}
        panel={<p>The panel</p>}
      >
        <input aria-label="Search emails" />
      </AssistantFrame>
    )

    expect(
      screen.getByRole('button', { name: 'Ask the assistant' })
    ).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Search emails' })).toBeVisible()
    expect(screen.getByText('The panel')).toBeVisible()
  })

  it('puts the button before the field, in the tab order too', async () => {
    renderDs(
      <AssistantFrame button={<button type="button">Ask the assistant</button>}>
        <input aria-label="Search emails" />
      </AssistantFrame>
    )

    await userEvent.tab()
    expect(
      screen.getByRole('button', { name: 'Ask the assistant' })
    ).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('textbox', { name: 'Search emails' })).toHaveFocus()
  })

  it('needs no panel', () => {
    renderDs(
      <AssistantFrame button={<button type="button">Ask</button>}>
        <input aria-label="Search emails" />
      </AssistantFrame>
    )

    expect(screen.getByRole('textbox', { name: 'Search emails' })).toBeVisible()
  })
})
