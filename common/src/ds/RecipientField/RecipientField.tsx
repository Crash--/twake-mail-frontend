// Upstream to twake-ui: yes. twake-mui has no field of chips with
// suggestions; Mail (recipients), Calendar (attendees) and Drive (sharing)
// all need one. The ARIA 1.2 combobox of `SearchCombobox`, with the chips
// of what was already entered before the input.
import { Icon, Warning, CrossSmall } from '@linagora/twake-icons'
import {
  Box,
  Chip,
  InputBase,
  List,
  Paper,
  Popper,
  radius,
  Typography,
  type PopperProps,
  type Theme
} from '@linagora/twake-mui'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref
} from 'react'

import { FIELD_LABEL_SX, FIELD_LINE_SX } from '@/ds/FieldLine/FieldLine'
import { ContactCard } from '@/ds/ContactCard/ContactCard'

import { RecipientAvatar } from './RecipientAvatar'
import {
  currentRecipientDrag,
  endRecipientDrag,
  focusMovedRecipient,
  lastRecipientMove,
  noteRecipientMove,
  readRecipientDrag,
  RECIPIENT_DRAG_TYPE,
  registerRecipientField,
  startRecipientDrag
} from './recipientDrag'
import { SuggestionOption } from './SuggestionOption'

const POPUP_SX = { zIndex: 'modal' } as const
/**
 * Fixed, and turned above the field by the room the window leaves, not the
 * room left by what scrolls around the field (a dialog's content): the
 * suggestions show whole
 */
function popperOptionsIn(root: HTMLElement): PopperProps['popperOptions'] {
  const options = { boundary: root }
  return {
    strategy: 'fixed',
    modifiers: [
      { name: 'flip', options },
      { name: 'preventOverflow', options }
    ]
  }
}
/** The suggestions: as wide as the chips and the input, at most 300 px high */
const PAPER_SX = { mt: 0.5, maxHeight: 300, overflowY: 'auto' } as const
/** How close to the end of the suggestions scrolling asks for more, in px */
const LOAD_MORE_THRESHOLD = 60
/**
 * The line keeps its end actions on the first row: the label, chips and
 * input wrap in a box of their own
 */
const LINE_SX = {
  ...FIELD_LINE_SX,
  flexWrap: 'nowrap',
  alignItems: 'flex-start'
} as const
/**
 * The label stands beside the chips, not in their wrapping row: a chip as
 * wide as the field keeps the label company on the first row instead of
 * leaving it alone above
 */
const LABEL_SX = {
  ...FIELD_LABEL_SX,
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  height: 28,
  // tmail-flutter writes "To:"; the colon is not part of the name (empty
  // alternative text of the generated content)
  '&::after': { content: '":" / ""' }
} as const
/**
 * The input follows the last chip on its row while `INPUT_MIN_WIDTH` is
 * left, and only then goes to the next row
 */
/** Beside 32 px chips, the 28 px label stays centred on the first row */
const CHIPS_LABEL_SX = { ...LABEL_SX, mt: '2px' } as const
const INPUT_MIN_WIDTH = 56
const INPUT_SX = { flex: `1 1 ${INPUT_MIN_WIDTH}px`, minWidth: INPUT_MIN_WIDTH }
/** Rows of chips shown before the field scrolls (32 px chips, 4 px apart) */
const MAX_CHIP_ROWS = 3
const CHIP_HEIGHT = 32
const CHIP_GAP = 4
const CONTENT_SX = {
  minWidth: 0,
  // With hundreds of recipients the field keeps its place in the window: it
  // scrolls inside, and the focused chip or the input scrolls into view
  maxHeight: MAX_CHIP_ROWS * CHIP_HEIGHT + (MAX_CHIP_ROWS - 1) * CHIP_GAP,
  overflowY: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: `${CHIP_GAP}px`,
  rowGap: `${CHIP_GAP}px`,
  minHeight: 28
} as const
/** Room kept for the "+N" chip of the folded rows ("+299"), in px */
const MORE_CHIP_WIDTH = 64
/** Once all the chips show and scroll, a fade while more follow */
const MORE_BELOW_SX = {
  maskImage: 'linear-gradient(to bottom, #000 calc(100% - 24px), transparent)'
} as const
const ACTIONS_SX = { gap: '7px', height: 28, flexShrink: 0 } as const
// From `md`, two per row at least: the actions beside the field leave a
// composer window room for one address and a half. A phone keeps whole
// addresses, one per row
const CHIP_SX = {
  maxWidth: { xs: 267, md: `min(267px, calc(50% - ${CHIP_GAP / 2}px))` }
} as const
/** Tags that can be dragged show it (tmail-flutter's `grab` cursor) */
const GRAB_SX = { cursor: 'grab' } as const
/** A field a dragged tag (or email) may land in: a 1 px primary border, drawn inside so nothing moves */
const DROP_OVER_SX = {
  borderRadius: radius.md,
  boxShadow: (theme: Theme) =>
    `inset 0 0 0 1px ${theme.vars.palette.primary.main}`
} as const
/**
 * The outlined field of addresses (advanced search): 40 px high at least,
 * a 1 px border (primary while it has the focus or a tag is dragged over
 * it), the chips 4 px apart
 */
const OUTLINED_SX = {
  display: 'flex',
  alignItems: 'flex-start',
  minHeight: 40,
  boxSizing: 'border-box',
  px: '12px',
  py: '3px',
  border: 1,
  borderColor: 'border.main',
  borderRadius: radius.md,
  bgcolor: 'background.paper',
  '&:focus-within': { borderColor: 'primary.main' },
  // The row of a form outlines its inputs: not the one inside the field
  '&& .MuiInputBase-root': {
    border: 'none',
    minHeight: 32,
    p: 0,
    bgcolor: 'transparent'
  },
  '&& .MuiInputBase-input': { p: 0, height: '24px' }
} as const
const OUTLINED_OVER_SX = {
  ...OUTLINED_SX,
  borderColor: 'primary.main'
} as const
const OUTLINED_CONTENT_SX = { ...CONTENT_SX, minHeight: 32 } as const
/** An outlined field refused by its form: the border says it in red */
const OUTLINED_ERROR_SX = {
  borderColor: 'error.main',
  '&:focus-within': { borderColor: 'error.main' }
} as const

/** Something already entered in the field */
export interface RecipientFieldChip {
  id: string
  /** What the chip shows (a name, or the address) */
  label: string
  /** The full text, shown on hover (`Name <address>`) */
  title?: string
  /** Not usable as is: shown in red, with an icon, and said in its name */
  isInvalid: boolean
  /** Shows a decorative avatar of this name before the label */
  avatar?: string
  /** Picks the colours of the avatar, e.g. the address */
  avatarKey?: string
  /** What its card shows: the name, if any, and the address */
  name?: string | null
  address?: string
}

/** The card a tag opens (tmail-flutter's), and what its actions do */
export interface RecipientFieldCard {
  labels: {
    edit: string
    createRule: string
  }
  /** Called once the address is in the clipboard */
  onCopied: () => void
  /** None without filtering rules */
  onCreateRule: ((id: string) => void) | null
  testIds?: { card?: string; edit?: string; createRule?: string }
}

/** A suggestion of the list under the field */
export interface RecipientFieldSuggestion {
  id: string
  label: string
  secondary?: string
}

export interface RecipientFieldLabels {
  /** Visible label of the field ("To") */
  field: string
  /** Name of the list of suggestions */
  suggestions: string
  /** Appended to the name of an invalid chip */
  invalid: string
  /** How to act on a chip, read after its name */
  chipHelp: string
  /** Announced when a chip is removed */
  removed: (label: string) => string
  /**
   * Announced when chips are added: the labels of the new ones, in order
   * (a pasted list can add hundreds)
   */
  added: (labels: readonly string[]) => string
  /** Read by the input once the chips fold or scroll ("300 recipients") */
  count?: (count: number) => string
  /**
   * The chip standing for the chips past the first rows ("+299"); without
   * it the chips scroll instead
   */
  more?: (count: number) => string
  /**
   * The name of that chip, which shows them all; it starts with the visible
   * text ("+299, show the 299 other recipients", WCAG 2.5.3)
   */
  showAll?: (count: number) => string
}

/**
 * Tags moving between the fields of a group by drag and drop, as in
 * tmail-flutter (To, Cc and Bcc of a composer), and other things dropped
 * on the field (emails of the list)
 */
export interface RecipientFieldDnd {
  /** Fields of one group exchange tags, e.g. those of one composer */
  group: string
  /** This field, in its group */
  field: string
  /**
   * The tag `id` of the field `from` of the group was dropped here. Says
   * what to announce, null when it did not move
   */
  onMoveIn: (from: string, id: string) => string | null
  /**
   * The keyboard way of the same move (dragging is pointer only): Alt +
   * ArrowUp or ArrowDown on a tag moves it to the field before or after.
   * Says what to announce, null when it did not move
   */
  onMoveBy?: (id: string, delta: -1 | 1) => string | null
  /** Whether other things dragged (their types) may land here */
  accepts?: (types: readonly string[]) => boolean
  onDrop?: (dataTransfer: DataTransfer) => void
}

/** What a parent can do to the field */
export interface RecipientFieldActions {
  focus: () => void
}

export interface RecipientFieldProps {
  labels: RecipientFieldLabels
  chips: readonly RecipientFieldChip[]
  inputValue: string
  onInputChange: (value: string) => void
  /**
   * Turns text into chips (and empties the input): Enter, a comma, a
   * semicolon, leaving the field, or pasting a list (see `isList`)
   */
  onCommit: (text: string) => void
  onRemove: (id: string) => void
  /** The chip goes back into the input, to be corrected */
  onEdit: (id: string) => void
  /**
   * The card a click (or Enter) on a tag opens, as tmail-flutter's: copy,
   * edit, create a rule. Without it a click edits the tag
   */
  card?: RecipientFieldCard
  /**
   * Escape while a chip is edited: the chip comes back as it was and the
   * input is emptied (the field does not touch its input itself)
   */
  onCancelEdit: () => void
  suggestions: readonly RecipientFieldSuggestion[]
  onSelectSuggestion: (id: string) => void
  /**
   * The suggestions were scrolled to their end, or the arrows reached the
   * last one: there may be more to show (tmail-flutter)
   */
  onLoadMore?: (() => void) | null
  /** Whether pasted text holds several entries, committed at once */
  isList?: (text: string) => boolean
  /** Announced politely, e.g. the number of suggestions */
  status?: string
  /** At the end of the line, e.g. buttons showing other fields */
  endActions?: ReactNode
  onFocus?: () => void
  /** Takes the focus once shown */
  autoFocus?: boolean
  actions?: Ref<RecipientFieldActions>
  /** Tags dragged between fields, things dropped on the field */
  dnd?: RecipientFieldDnd
  /**
   * `line`: a line of the composer, its label at the start; `outlined`: a
   * field of a form (tmail-flutter's advanced search) whose visible label
   * is the caller's, tied to the input by `inputId`
   */
  look?: 'line' | 'outlined'
  inputId?: string
  /** Shown in the empty input while there are no chips */
  placeholder?: string
  /**
   * Refused by its form (`aria-invalid`, a red border in the outlined
   * look), `describedBy` naming the element saying why
   */
  hasError?: boolean
  describedBy?: string
  /**
   * False: the chips can be removed, and moved between the fields of their
   * group, but nothing can be added nor edited: no input, no suggestions,
   * no edit, nothing dropped from elsewhere. The first chip is then in the
   * tab order, the arrows moving between them
   */
  canAdd?: boolean
  testIds?: {
    field?: string
    input?: string
    chip?: string
    listbox?: string
    more?: string
  }
}

/**
 * A field of chips with suggestions (ARIA 1.2 combobox, "list autocomplete
 * with automatic selection", as tmail-flutter: the first suggestion is
 * highlighted), for recipients, attendees, people to share with:
 *
 * - the input (`role="combobox"`) is named by the visible label; ArrowDown
 *   and ArrowUp move in the suggestions, Enter picks the highlighted one, or
 *   commits the text without suggestions, as do a comma, a semicolon,
 *   leaving the field and pasting a list; what is typed is in bold in the
 *   suggestions, and the ones already entered are ticked;
 *   Escape closes the suggestions, and only then reaches the page;
 * - the chips are out of the tab order: ArrowLeft (or Backspace) at the
 *   start of the input goes to the last one, arrows move between them,
 *   Delete or Backspace removes one (announced), a click or Enter opens its
 *   card (`card`: copy, edit, create a rule, as tmail-flutter), F2 or a
 *   double click edits it; Escape then gives the chip back as it was, and
 *   stops there (a second Escape reaches the page);
 * - an invalid chip says so in its accessible name and with an icon, not
 *   by its colour only.
 */
export function RecipientField({
  labels,
  chips,
  inputValue,
  onInputChange,
  onCommit,
  onRemove,
  onEdit,
  card,
  onCancelEdit,
  suggestions,
  onSelectSuggestion,
  onLoadMore = null,
  isList,
  status,
  endActions,
  onFocus,
  autoFocus = false,
  actions,
  dnd,
  look = 'line',
  inputId: givenInputId,
  placeholder,
  hasError = false,
  describedBy,
  canAdd = true,
  testIds = {}
}: RecipientFieldProps): ReactElement {
  const id = useId()
  const inputId = givenInputId ?? `${id}-input`
  const labelId = `${id}-label`
  const listboxId = `${id}-listbox`
  const chipHelpId = `${id}-chip-help`
  const rootRef = useRef<HTMLDivElement>(null)
  const [field, setField] = useState<HTMLDivElement | null>(null)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const popperOptions = useMemo(
    () => popperOptionsIn((content?.ownerDocument ?? document).documentElement),
    [content]
  )
  const chipRefs = useRef<(HTMLDivElement | null)[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  /** The tag whose card is open, and the chip it is attached to */
  const [cardAt, setCardAt] = useState<{
    index: number
    anchorEl: HTMLElement
  } | null>(null)
  /** Chip to focus once the chips change (after a removal), -1 for the input */
  const pendingFocus = useRef<number | null>(null)
  /** The tag moved to another field from the keyboard, which keeps the focus */
  const movedId = useRef<string | null>(null)
  /** The chips by their id, for a tag moved here to take the focus */
  const chipElements = useRef(new Map<string, HTMLDivElement>())
  /**
   * Backspace in the input moved the focus to a chip: the key going up
   * there must not remove it (MUI's Chip deletes on key up)
   */
  const skipDeleteKeyUp = useRef(false)
  /** A chip was taken back into the input, and not committed since */
  const isEditing = useRef(false)
  const previousIds = useRef<readonly string[] | null>(null)
  /** The chips changed because an edit was cancelled: nothing was added */
  const isRestoring = useRef(false)
  /** The tag being dragged out of this field */
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [isDropOver, setIsDropOver] = useState(false)
  // dragenter and dragleave also fire on the children: count them
  const dropDepth = useRef(0)

  /**
   * Without an input (`canAdd` false), the chip in the tab order: the last
   * one that had the focus (roving tabindex)
   */
  const [tabChip, setTabChip] = useState(0)
  const tabChipIndex = Math.min(tabChip, Math.max(chips.length - 1, 0))
  const latestFocus = useRef({ canAdd, tabChipIndex, field })
  useLayoutEffect(() => {
    latestFocus.current = { canAdd, tabChipIndex, field }
  })
  /** The input, else the chip in the tab order, else the field itself */
  const focusField = useCallback((options?: FocusOptions): void => {
    const current = latestFocus.current
    if (current.canAdd) {
      inputRef.current?.focus(options)
      return
    }
    const chip = chipRefs.current[current.tabChipIndex]
    if (chip) chip.focus(options)
    else current.field?.focus(options)
  }, [])

  useImperativeHandle(
    actions,
    () => ({
      focus: () => {
        focusField()
      }
    }),
    [focusField]
  )

  const isShown = isOpen && suggestions.length > 0
  const activeIndex = suggestions.findIndex(option => option.id === activeId)
  // The first one is highlighted until the arrows move, as tmail-flutter
  const active = isShown
    ? (suggestions[activeIndex] ?? suggestions[0] ?? null)
    : null
  const optionId = (optionKey: string): string => `${id}-option-${optionKey}`

  useEffect(() => {
    // Hundreds of chips show from the first: typing brings the input in
    if (autoFocus) focusField({ preventScroll: true })
    // Once shown only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** The chips scroll, and some are still below */
  const [scroll, setScroll] = useState({ overflows: false, moreBelow: false })
  const contentRef = useRef<HTMLDivElement | null>(null)
  const setContentElement = useCallback((element: HTMLDivElement | null) => {
    contentRef.current = element
    setContent(element)
  }, [])
  const measureScroll = useCallback((): void => {
    const content = contentRef.current
    if (content === null) return
    const overflows = content.scrollHeight > content.clientHeight + 1
    const moreBelow =
      overflows &&
      content.scrollHeight - content.scrollTop - content.clientHeight > 1
    setScroll(previous =>
      previous.overflows === overflows && previous.moreBelow === moreBelow
        ? previous
        : { overflows, moreBelow }
    )
  }, [])

  /**
   * Past `MAX_CHIP_ROWS` rows, the chips it is shown with fold: the chips of
   * the first rows and "+N" for the others, measured with `total` chips.
   * Chips added or removed since, or a click on "+N", show them all
   */
  const shownWith = useRef(chips.length)
  const [rows, setRows] = useState<{ shown: number; total: number } | null>(
    null
  )
  const [isShowingAll, setIsShowingAll] = useState(false)
  const canFold =
    labels.more !== undefined &&
    look === 'line' &&
    chips.length === shownWith.current
  const measureRows = useCallback((): void => {
    const box = contentRef.current
    if (box === null || !canFold || isShowingAll || rows !== null) return
    const area = box.getBoundingClientRect()
    const places = chipRefs.current.slice(0, chips.length).map(chip => {
      const rect = chip?.getBoundingClientRect()
      return rect === undefined
        ? null
        : {
            top: Math.round(rect.top - area.top + box.scrollTop),
            end: rect.right - area.left
          }
    })
    const tops = [...new Set(places.map(place => place?.top ?? 0))].sort(
      (a, b) => a - b
    )
    const lastTop = tops[MAX_CHIP_ROWS - 1]
    if (tops.length <= MAX_CHIP_ROWS || lastTop === undefined) return
    let shown = places.filter(place => (place?.top ?? 0) <= lastTop).length
    // The last row keeps room for "+N" and the input
    const room = MORE_CHIP_WIDTH + INPUT_MIN_WIDTH + 2 * CHIP_GAP
    for (;;) {
      const place = places[shown - 1]
      if (shown <= 1 || !place || place.top < lastTop) break
      if (place.end + room <= box.clientWidth) break
      shown -= 1
    }
    setRows({ shown, total: chips.length })
  }, [canFold, isShowingAll, rows, chips.length])

  useLayoutEffect(() => {
    measureRows()
  }, [measureRows])

  const isFolded = rows !== null && rows.total === chips.length && !isShowingAll
  const shownChips = isFolded ? chips.slice(0, rows.shown) : chips

  useLayoutEffect(() => {
    measureScroll()
  }, [measureScroll, shownChips.length])
  /** The chip to focus once they all show */
  const focusOnceShown = useRef<number | null>(null)
  useLayoutEffect(() => {
    const index = focusOnceShown.current
    focusOnceShown.current = null
    if (isShowingAll && index !== null) chipRefs.current[index]?.focus()
  }, [isShowingAll])
  const showAll = (focusIndex: number | null): void => {
    focusOnceShown.current = focusIndex
    setIsShowingAll(true)
  }

  const shownWidth = useRef(0)
  useEffect(() => {
    if (content === null || typeof ResizeObserver === 'undefined') return
    // The window the field is rendered in, maybe not this one
    const view = content.ownerDocument.defaultView ?? window
    const observer = new view.ResizeObserver(() => {
      measureScroll()
      // Another width, other rows: measured again
      if (content.clientWidth !== shownWidth.current) {
        shownWidth.current = content.clientWidth
        setRows(null)
      }
    })
    observer.observe(content)
    return () => {
      observer.disconnect()
    }
  }, [content, measureScroll])
  const countId = `${id}-count`
  const isCounted = (isFolded || scroll.overflows) && labels.count !== undefined

  const dndGroup = dnd?.group ?? null
  const dndField = dnd?.field ?? null

  useEffect(() => {
    if (dndGroup === null || dndField === null) return
    return registerRecipientField(dndGroup, dndField, chipId => {
      const chip = chipElements.current.get(chipId)
      chip?.focus()
      return chip !== undefined
    })
  }, [dndGroup, dndField])

  useEffect(() => {
    const moved = movedId.current
    movedId.current = null
    const index = pendingFocus.current
    if (index === null) return
    pendingFocus.current = null
    // The moved tag keeps the focus in the field it joined
    if (
      moved !== null &&
      dndGroup !== null &&
      dndField !== null &&
      focusMovedRecipient(dndGroup, dndField, moved)
    ) {
      return
    }
    const chip = index >= 0 ? chipRefs.current[index] : null
    if (chip) {
      chip.focus()
    } else if (canAdd) {
      inputRef.current?.focus()
    } else {
      // Without an input, the last chip removed leaves the focus on the field
      field?.focus()
    }
    // Only once the chips changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chips])

  // Chips added above the input push it down in the scrolled field; those it
  // is shown with stay seen from the first
  const shownCount = useRef(chips.length)
  useEffect(() => {
    const isChanged = chips.length !== shownCount.current
    shownCount.current = chips.length
    const input = inputRef.current
    if (
      isChanged &&
      input !== null &&
      input.ownerDocument.activeElement === input
    ) {
      input.scrollIntoView({ block: 'nearest' })
    }
  }, [chips.length])

  useEffect(() => {
    if (active === null) return
    // The document the field is rendered in, maybe not this window's
    ;(rootRef.current?.ownerDocument ?? document)
      .getElementById(optionId(active.id))
      ?.scrollIntoView({ block: 'nearest' })
    // optionId only depends on the stable id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  // Adding chips is announced as removing one is; a tag moved between
  // fields only by the field saying it moved
  useEffect(() => {
    const before = previousIds.current
    const ids = chips.map(chip => chip.id)
    previousIds.current = ids
    if (before === null) return
    const known = new Set(before)
    const lastMove = lastRecipientMove()
    const move =
      dnd !== undefined && lastMove?.group === dnd.group ? lastMove : null
    const added = chips.filter(
      chip => !known.has(chip.id) && chip.id !== move?.id
    )
    const restored = isRestoring.current
    isRestoring.current = false
    if (added.length > 0 && !restored) {
      setAnnouncement(labels.added(added.map(chip => chip.label)))
    } else if (
      move !== null &&
      move.announcer !== dnd?.field &&
      known.has(move.id) !== ids.includes(move.id)
    ) {
      // What it said before is not about this move
      setAnnouncement('')
    }
    // The text is the caller's: only a change of the chips is said
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chips])

  const close = (): void => {
    setIsOpen(false)
    setActiveId(null)
  }

  const commit = (text: string): void => {
    if (text.trim() === '') return
    close()
    isEditing.current = false
    noteRecipientMove(null)
    onCommit(text)
  }

  const select = (suggestion: RecipientFieldSuggestion): void => {
    close()
    isEditing.current = false
    noteRecipientMove(null)
    onSelectSuggestion(suggestion.id)
    inputRef.current?.focus()
  }

  const move = (delta: number): void => {
    if (suggestions.length === 0) return
    setIsOpen(true)
    const current = activeIndex === -1 ? 0 : activeIndex
    const next = (current + delta + suggestions.length) % suggestions.length
    setActiveId(suggestions[next]?.id ?? null)
    if (next === suggestions.length - 1) onLoadMore?.()
  }

  const focusChip = (index: number): void => {
    if (index < 0) return
    if (index >= chips.length) {
      if (canAdd) inputRef.current?.focus()
      else focusChip(chips.length - 1)
      return
    }
    // A chip behind "+N": they all show first
    if (isFolded && index >= rows.shown) {
      showAll(index)
      return
    }
    chipRefs.current[index]?.focus()
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    const input = event.currentTarget
    const atStart = input.selectionStart === 0 && input.selectionEnd === 0
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        move(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        move(-1)
        break
      case 'Enter':
        if (active !== null) {
          event.preventDefault()
          select(active)
        } else if (inputValue.trim() !== '') {
          event.preventDefault()
          commit(inputValue)
        }
        break
      case ',':
      case ';':
        if (inputValue.trim() !== '') {
          event.preventDefault()
          commit(inputValue)
        }
        break
      case 'Backspace':
      case 'ArrowLeft':
        if (atStart && chips.length > 0) {
          event.preventDefault()
          close()
          skipDeleteKeyUp.current = event.key === 'Backspace'
          focusChip(chips.length - 1)
        }
        break
      case 'Escape':
        // One thing at a time: the suggestions close and the chip being
        // edited comes back together, then Escape is the page's again
        if (isShown || isEditing.current) {
          event.preventDefault()
          event.stopPropagation()
          close()
          if (isEditing.current) {
            isEditing.current = false
            isRestoring.current = true
            onCancelEdit()
          }
        }
        break
      default:
        break
    }
  }

  const removeChip = (index: number): void => {
    const chip = chips[index]
    if (!chip) return
    // The next chip takes the focus, or the input after the last one (the
    // previous chip when there is no input)
    pendingFocus.current =
      index < chips.length - 1 ? index : canAdd ? -1 : index - 1
    setAnnouncement(labels.removed(chip.label))
    noteRecipientMove(null)
    onRemove(chip.id)
  }

  const moveChip = (index: number, delta: -1 | 1): void => {
    const chip = chips[index]
    if (!chip || dnd?.onMoveBy === undefined) return
    // The focus follows it to the other field; if it cannot, as a removal
    movedId.current = chip.id
    pendingFocus.current = index < chips.length - 1 ? index : -1
    noteRecipientMove({ group: dnd.group, id: chip.id, announcer: dnd.field })
    const said = dnd.onMoveBy(chip.id, delta)
    if (said === null) {
      movedId.current = null
      pendingFocus.current = null
      noteRecipientMove(null)
      return
    }
    setAnnouncement(said)
  }

  /** Whether what is dragged may land here */
  const isDropAccepted = (event: DragEvent<HTMLElement>): boolean => {
    if (dnd === undefined) return false
    const types = Array.from(event.dataTransfer.types)
    if (types.includes(RECIPIENT_DRAG_TYPE)) {
      const drag = currentRecipientDrag()
      return (
        drag !== null && drag.group === dnd.group && drag.field !== dnd.field
      )
    }
    return canAdd && (dnd.accepts?.(types) ?? false)
  }

  const handleDragEnter = (event: DragEvent<HTMLElement>): void => {
    if (!isDropAccepted(event)) return
    dropDepth.current += 1
    setIsDropOver(true)
  }
  const handleDragOver = (event: DragEvent<HTMLElement>): void => {
    if (!isDropAccepted(event)) return
    event.preventDefault()
    // Files, and what is only copied (an address of an email), are copied:
    // a move would refuse them
    event.dataTransfer.dropEffect =
      event.dataTransfer.types.includes('Files') ||
      event.dataTransfer.effectAllowed === 'copy'
        ? 'copy'
        : 'move'
  }
  const handleDragLeave = (event: DragEvent<HTMLElement>): void => {
    if (!isDropAccepted(event)) return
    dropDepth.current = Math.max(0, dropDepth.current - 1)
    if (dropDepth.current === 0) setIsDropOver(false)
  }
  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    if (dnd === undefined || !isDropAccepted(event)) return
    event.preventDefault()
    dropDepth.current = 0
    setIsDropOver(false)
    const drag = readRecipientDrag(event.dataTransfer)
    if (drag === null) {
      noteRecipientMove(null)
      dnd.onDrop?.(event.dataTransfer)
    } else if (drag.group === dnd.group && drag.field !== dnd.field) {
      noteRecipientMove({ group: dnd.group, id: drag.id, announcer: dnd.field })
      const said = dnd.onMoveIn(drag.field, drag.id)
      if (said === null) {
        noteRecipientMove(null)
      } else {
        setAnnouncement(said)
      }
    }
  }

  const editChip = (index: number): void => {
    const chip = chips[index]
    if (!chip || !canAdd) return
    pendingFocus.current = -1
    isEditing.current = true
    noteRecipientMove(null)
    onEdit(chip.id)
  }

  const handleChipKeyDown =
    (index: number) =>
    (event: KeyboardEvent<HTMLDivElement>): void => {
      skipDeleteKeyUp.current = false
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault()
          focusChip(Math.max(index - 1, 0))
          break
        case 'ArrowRight':
          event.preventDefault()
          focusChip(index + 1)
          break
        case 'F2':
          event.preventDefault()
          editChip(index)
          break
        case 'ArrowUp':
        case 'ArrowDown':
          if (event.altKey && dnd?.onMoveBy !== undefined) {
            event.preventDefault()
            moveChip(index, event.key === 'ArrowUp' ? -1 : 1)
          }
          break
        default:
          break
      }
    }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = event.clipboardData.getData('text')
    if (!isList?.(pasted)) return
    event.preventDefault()
    const input = event.currentTarget
    const start = input.selectionStart ?? inputValue.length
    const end = input.selectionEnd ?? inputValue.length
    commit(`${inputValue.slice(0, start)}${pasted}${inputValue.slice(end)}`)
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget
    if (next !== null && rootRef.current?.contains(next)) return
    close()
    isEditing.current = false
    commit(inputValue)
  }

  // Clicks in the suggestions keep the focus in the input
  const keepFocus = (event: { preventDefault: () => void }): void => {
    event.preventDefault()
  }

  const handleFieldClick = (event: { target: EventTarget }): void => {
    // A click in the empty part of the field goes to the input
    if (event.target === field || event.target === content) {
      inputRef.current?.focus()
    }
  }

  return (
    <Box
      ref={rootRef}
      onBlur={handleBlur}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-drop-over={isDropOver || undefined}
      data-testid={testIds.field}
    >
      {/* The chips belong to the field the label names */}
      <Box
        ref={setField}
        role="group"
        aria-labelledby={labelId}
        // Where the focus lands once its last chip is removed
        tabIndex={canAdd ? undefined : -1}
        sx={
          look === 'outlined'
            ? [
                isDropOver ? OUTLINED_OVER_SX : OUTLINED_SX,
                hasError ? OUTLINED_ERROR_SX : false
              ]
            : isDropOver
              ? { ...LINE_SX, ...DROP_OVER_SX }
              : LINE_SX
        }
        onClick={handleFieldClick}
      >
        {look === 'outlined' ? (
          // The visible label is the form's: this one names the group
          <span id={labelId} className="u-visuallyhidden">
            {labels.field}
          </span>
        ) : (
          <Typography
            component={canAdd ? 'label' : 'span'}
            id={labelId}
            htmlFor={canAdd ? inputId : undefined}
            variant="body2"
            sx={chips.length === 0 ? LABEL_SX : CHIPS_LABEL_SX}
          >
            {labels.field}
          </Typography>
        )}
        {isCounted ? (
          <span id={countId} className="u-visuallyhidden">
            {labels.count?.(chips.length)}
          </span>
        ) : null}
        <Box
          ref={setContentElement}
          className="u-flex-auto"
          onScroll={measureScroll}
          sx={[
            look === 'outlined' ? OUTLINED_CONTENT_SX : CONTENT_SX,
            scroll.moreBelow && MORE_BELOW_SX
          ]}
        >
          {shownChips.map((chip, index) => (
            <Chip
              key={chip.id}
              ref={(element: HTMLDivElement | null) => {
                chipRefs.current[index] = element
                if (element === null) {
                  chipElements.current.delete(chip.id)
                } else {
                  chipElements.current.set(chip.id, element)
                }
              }}
              size="medium"
              // Library Twake: a chip with an avatar is a pill
              square={chip.isInvalid || chip.avatar === undefined}
              variant={chip.isInvalid ? 'outlined' : 'filled'}
              color={
                draggedId === chip.id
                  ? 'primary'
                  : chip.isInvalid
                    ? 'error'
                    : 'default'
              }
              avatar={
                chip.isInvalid || chip.avatar === undefined ? undefined : (
                  <RecipientAvatar
                    of={chip.avatar}
                    colorKey={chip.avatarKey ?? chip.avatar}
                  />
                )
              }
              icon={
                // Not by its colour only: the icon says it too
                chip.isInvalid ? (
                  <Icon icon={Warning} aria-hidden="true" />
                ) : undefined
              }
              // twake-mui's default is an IconButton: a second, tabbable
              // button inside the chip
              deleteIcon={<Icon icon={CrossSmall} aria-hidden="true" />}
              label={chip.label}
              title={chip.title ?? chip.label}
              aria-label={
                chip.isInvalid ? `${chip.label}, ${labels.invalid}` : chip.label
              }
              aria-describedby={chipHelpId}
              // Reached from the input, else one of them is in the tab order
              tabIndex={!canAdd && index === tabChipIndex ? 0 : -1}
              onFocus={() => {
                setTabChip(index)
              }}
              aria-haspopup={card === undefined ? undefined : 'dialog'}
              aria-expanded={
                card === undefined ? undefined : cardAt?.index === index
              }
              // A click or Enter opens its card (tmail-flutter); without one,
              // Enter (a click without a pointer) edits it
              onClick={event => {
                if (card !== undefined) {
                  setCardAt({ index, anchorEl: event.currentTarget })
                } else if (event.detail === 0) {
                  editChip(index)
                }
              }}
              onDoubleClick={() => {
                editChip(index)
              }}
              onDelete={(event: { type: string }) => {
                if (event.type === 'keyup' && skipDeleteKeyUp.current) {
                  skipDeleteKeyUp.current = false
                  return
                }
                removeChip(index)
              }}
              onKeyDown={handleChipKeyDown(index)}
              draggable={dnd === undefined ? undefined : true}
              onDragStart={
                dnd === undefined
                  ? undefined
                  : (event: DragEvent<HTMLDivElement>) => {
                      startRecipientDrag(event, {
                        group: dnd.group,
                        field: dnd.field,
                        id: chip.id
                      })
                      setDraggedId(chip.id)
                    }
              }
              onDragEnd={
                dnd === undefined
                  ? undefined
                  : () => {
                      endRecipientDrag()
                      setDraggedId(null)
                    }
              }
              sx={[CHIP_SX, dnd === undefined ? false : GRAB_SX]}
              data-testid={testIds.chip}
              data-invalid={chip.isInvalid ? 'true' : undefined}
            />
          ))}
          {isFolded ? (
            <Chip
              size="medium"
              label={labels.more?.(chips.length - rows.shown)}
              aria-label={labels.showAll?.(chips.length - rows.shown)}
              onClick={() => {
                showAll(rows.shown)
              }}
              data-testid={testIds.more}
            />
          ) : null}
          {canAdd ? (
            <InputBase
              inputRef={inputRef}
              value={inputValue}
              onChange={event => {
                setIsOpen(true)
                setActiveId(null)
                onInputChange(event.target.value)
                // Typed at the end of hundreds of chips: the whole input,
                // not only its caret
                event.target.scrollIntoView({ block: 'nearest' })
              }}
              onFocus={() => {
                setIsOpen(true)
                onFocus?.()
              }}
              onPaste={handlePaste}
              placeholder={chips.length === 0 ? placeholder : undefined}
              sx={INPUT_SX}
              inputProps={{
                id: inputId,
                role: 'combobox',
                'aria-expanded': isShown,
                'aria-controls': isShown ? listboxId : undefined,
                'aria-autocomplete': 'list',
                'aria-invalid': hasError || undefined,
                'aria-describedby':
                  [describedBy, isCounted ? countId : undefined]
                    .filter(Boolean)
                    .join(' ') || undefined,
                'aria-activedescendant':
                  active === null ? undefined : optionId(active.id),
                autoComplete: 'off',
                spellCheck: false,
                onKeyDown: handleInputKeyDown,
                'data-testid': testIds.input
              }}
            />
          ) : null}
        </Box>
        {endActions === undefined ? null : (
          <Box className="u-flex u-flex-items-center" sx={ACTIONS_SX}>
            {endActions}
          </Box>
        )}
      </Box>
      <Popper
        open={isShown}
        anchorEl={content}
        placement="bottom-start"
        // Next to the field: inside the focus trap of a dialog holding it
        disablePortal
        popperOptions={popperOptions}
        sx={{ ...POPUP_SX, width: content?.offsetWidth }}
      >
        <Paper
          elevation={8}
          sx={PAPER_SX}
          onMouseDown={keepFocus}
          onScroll={event => {
            const paper = event.currentTarget
            const rest =
              paper.scrollHeight - paper.scrollTop - paper.clientHeight
            if (rest <= LOAD_MORE_THRESHOLD) onLoadMore?.()
          }}
        >
          <List
            id={listboxId}
            role="listbox"
            aria-label={labels.suggestions}
            data-testid={testIds.listbox}
          >
            {suggestions.map(suggestion => (
              <SuggestionOption
                key={suggestion.id}
                id={optionId(suggestion.id)}
                label={suggestion.label}
                secondary={suggestion.secondary}
                query={inputValue.trim()}
                isActive={active?.id === suggestion.id}
                onSelect={() => {
                  select(suggestion)
                }}
              />
            ))}
          </List>
        </Paper>
      </Popper>
      <Box id={chipHelpId} className="u-visuallyhidden">
        {labels.chipHelp}
      </Box>
      {card === undefined ? null : (
        <ChipCard
          card={card}
          canEdit={canAdd}
          chip={cardAt === null ? null : (chips[cardAt.index] ?? null)}
          anchorEl={cardAt?.anchorEl ?? null}
          onClose={() => {
            setCardAt(null)
          }}
          onEdit={() => {
            const index = cardAt?.index
            setCardAt(null)
            if (index !== undefined) editChip(index)
          }}
        />
      )}
      {/* Always mounted: a live region only announces changes */}
      <Box role="status" className="u-visuallyhidden">
        {announcement}
        {isShown && status ? ` ${status}` : null}
      </Box>
    </Box>
  )
}

/** The card of the tag `chip`, closed without one */
function ChipCard({
  card,
  canEdit,
  chip,
  anchorEl,
  onClose,
  onEdit
}: {
  card: RecipientFieldCard
  canEdit: boolean
  chip: RecipientFieldChip | null
  anchorEl: HTMLElement | null
  onClose: () => void
  onEdit: () => void
}): ReactElement {
  const name = chip?.name ?? ''
  const address = chip?.address ?? chip?.label ?? ''
  const { onCreateRule } = card
  return (
    <ContactCard
      anchorEl={chip === null ? null : anchorEl}
      onClose={onClose}
      name={name}
      address={address}
      onCopy={card.onCopied}
      actions={[
        ...(canEdit
          ? [
              {
                id: 'edit',
                label: card.labels.edit,
                isPrimary: true,
                onClick: onEdit,
                'data-testid': card.testIds?.edit
              }
            ]
          : []),
        ...(onCreateRule === null
          ? []
          : [
              {
                id: 'create-rule',
                label: card.labels.createRule,
                onClick: () => {
                  onClose()
                  if (chip !== null) onCreateRule(chip.id)
                },
                'data-testid': card.testIds?.createRule
              }
            ])
      ]}
      data-testid={card.testIds?.card}
    />
  )
}
