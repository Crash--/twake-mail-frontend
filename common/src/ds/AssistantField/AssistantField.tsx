// Upstream to twake-ui: yes. twake-mui's `SearchBar` searches; there is no
// field to talk to an assistant: one line the Enter key sends, a progress
// while the assistant works and a close button. It draws no assistant icon:
// the button that opens it stays beside it, and two icons back to back read
// as a mistake.
import { Icon, Cross } from '@linagora/twake-icons'
import {
  Box,
  CircularProgress,
  IconButton,
  InputBase,
  Tooltip
} from '@linagora/twake-mui'
import {
  useState,
  type KeyboardEvent,
  type ReactElement,
  type Ref
} from 'react'

const FIELD_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  height: 40,
  pl: 2,
  pr: 0.5,
  borderRadius: '20px',
  border: 1,
  borderColor: 'primary.main',
  bgcolor: 'background.paper'
} as const

const INPUT_SX = { flex: 1, minWidth: 0 } as const

/** The text of the field: the caller's when it gives one, else its own */
function useFieldText(
  value: string | undefined,
  onValueChange: ((value: string) => void) | undefined
): [string, (next: string) => void] {
  const [ownText, setOwnText] = useState('')
  return [
    value ?? ownText,
    next => {
      onValueChange?.(next)
      if (value === undefined) setOwnText(next)
    }
  ]
}

export interface AssistantFieldProps {
  /** Accessible name of the field ("Ask the assistant") */
  label: string
  placeholder: string
  /** Name and tooltip of the close button */
  closeLabel: string
  /** Accessible name of the progress shown while the assistant works */
  busyLabel: string
  /** The assistant is working: a progress shows, nothing more is sent */
  isBusy: boolean
  /** What the user wrote, trimmed, once Enter is pressed on some text */
  onSubmit: (message: string) => void
  /** Escape, or the close button */
  onClose: () => void
  /** The text, when the caller keeps it (with `onValueChange`); else kept here */
  value?: string
  onValueChange?: (value: string) => void
  /** Reaches the input, to give it the focus back */
  inputRef?: Ref<HTMLInputElement>
  testIds?: { input?: string; close?: string }
}

/**
 * The field of an assistant: Enter sends what is written and empties the
 * field (nothing goes while the assistant is busy, the text stays), Escape
 * closes it. It takes the focus when it shows, which is where the focus
 * should be once the user asked to talk to the assistant.
 */
export function AssistantField({
  label,
  placeholder,
  closeLabel,
  busyLabel,
  isBusy,
  onSubmit,
  onClose,
  value,
  onValueChange,
  inputRef,
  testIds
}: AssistantFieldProps): ReactElement {
  const ids = testIds ?? {}
  const [text, setText] = useFieldText(value, onValueChange)

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      onClose()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const message = text.trim()
      if (message === '' || isBusy) return
      onSubmit(message)
      setText('')
    }
  }

  return (
    <Box sx={FIELD_SX}>
      <InputBase
        autoFocus
        inputRef={inputRef}
        value={text}
        placeholder={placeholder}
        onChange={event => {
          setText(event.target.value)
        }}
        onKeyDown={handleKeyDown}
        sx={INPUT_SX}
        inputProps={{
          'aria-label': label,
          'aria-busy': isBusy,
          'data-testid': ids.input
        }}
      />
      {isBusy ? <CircularProgress size={20} aria-label={busyLabel} /> : null}
      <Tooltip title={closeLabel}>
        <IconButton
          size="small"
          aria-label={closeLabel}
          onClick={onClose}
          data-testid={ids.close}
        >
          <Icon icon={Cross} size={20} />
        </IconButton>
      </Tooltip>
    </Box>
  )
}
