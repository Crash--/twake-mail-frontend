import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderDs } from '@/ds/testing/renderDs'

import { AssistantField, type AssistantFieldProps } from './AssistantField'

function renderField(props: Partial<AssistantFieldProps> = {}): {
  onSubmit: jest.Mock
  onClose: jest.Mock
} {
  const onSubmit = jest.fn()
  const onClose = jest.fn()
  renderDs(
    <AssistantField
      label="Ask the assistant"
      placeholder="Sort, find, file your emails…"
      closeLabel="Close the assistant"
      busyLabel="The assistant is working…"
      isBusy={false}
      onSubmit={onSubmit}
      onClose={onClose}
      {...props}
    />
  )
  return { onSubmit, onClose }
}

describe('AssistantField', () => {
  it('is a text field named by its label, with its placeholder, and takes the focus', () => {
    renderField()

    const input = screen.getByRole('textbox', { name: 'Ask the assistant' })
    expect(input).toHaveAttribute(
      'placeholder',
      'Sort, find, file your emails…'
    )
    expect(input).toHaveFocus()
  })

  it('draws no assistant icon of its own: the close button holds its only icon', () => {
    renderField()

    const icons = Array.from(document.querySelectorAll('svg'))
    const closeButton = screen.getByRole('button', {
      name: 'Close the assistant'
    })
    expect(icons.length).toBeGreaterThan(0)
    for (const icon of icons) expect(closeButton).toContainElement(icon)
  })

  it('sends the trimmed text on Enter, and empties the field', async () => {
    const { onSubmit } = renderField()

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Ask the assistant' }),
      '  find the invoices  {Enter}'
    )

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith('find the invoices')
    expect(screen.getByRole('textbox')).toHaveValue('')
  })

  it('sends nothing for an empty text or spaces only', async () => {
    const { onSubmit } = renderField()

    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('   {Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('is busy while the assistant works: a named progress, no sending, the text stays', async () => {
    const { onSubmit } = renderField({ isBusy: true })

    const input = screen.getByRole('textbox', { name: 'Ask the assistant' })
    expect(input).toHaveAttribute('aria-busy', 'true')
    expect(
      screen.getByRole('progressbar', { name: 'The assistant is working…' })
    ).toBeVisible()
    await userEvent.type(input, 'one more{Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
    expect(input).toHaveValue('one more')
  })

  it('shows no progress and is not busy otherwise', () => {
    renderField()

    expect(screen.queryByRole('progressbar')).toBe(null)
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-busy', 'true')
  })

  it('closes on Escape, from the keyboard', async () => {
    const { onClose } = renderField()

    await userEvent.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes with its button, which has a name and a tooltip', async () => {
    const { onClose } = renderField()
    const button = screen.getByRole('button', { name: 'Close the assistant' })

    await userEvent.hover(button)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Close the assistant'
    )
    await userEvent.click(button)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('reaches the close button with Tab, and closes it with Enter', async () => {
    const { onClose } = renderField()

    await userEvent.tab()
    expect(
      screen.getByRole('button', { name: 'Close the assistant' })
    ).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('carries the test ids it is given', () => {
    renderField({
      testIds: { input: 'assistant-input', close: 'assistant-close' }
    })

    expect(screen.getByTestId('assistant-input')).toBe(
      screen.getByRole('textbox')
    )
    expect(screen.getByTestId('assistant-close')).toBe(
      screen.getByRole('button', { name: 'Close the assistant' })
    )
  })
})
