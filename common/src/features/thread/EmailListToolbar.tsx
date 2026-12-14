import {
  type IconProps,
  Cross,
  CheckSquare,
  EmailNotification,
  Star,
  FolderMoveto
} from '@linagora/twake-icons'
// Its `Checkbox` glyph, under another name than twake-mui's `Checkbox`
import * as TwakeIcons from '@linagora/twake-icons'
import { Box, Button, Checkbox, FormControlLabel } from '@linagora/twake-mui'
import { useEffect, useRef, useState, type ReactElement } from 'react'

import { AppTopBarRow } from '@/ds/AppTopBar/AppTopBar'
import { IconAction } from '@/ds/IconAction/IconAction'
import { ListToolbar } from '@/ds/ListToolbar/ListToolbar'
import { MoreVerticalIcon } from '@/ds/ListIcons/ListIcons'
import { SelectionCount } from '@/ds/SelectionCount/SelectionCount'
import { useIsHandheld, useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import {
  availableEmailActions,
  type EmailActionId
} from '@common/features/emailActions/emailActionItems'
import { EmailActionsMenu } from '@common/features/emailActions/EmailActionsMenu'
import type { TargetEmail } from '@common/features/emailActions/planEmailChanges'
import { useRunEmailAction } from '@common/features/emailActions/useRunEmailAction'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { useLabelsAvailable } from '@common/features/labels/queries'
import { useIsRestrictedEmail } from '@common/features/labels/restrictedDistribution'
import { useI18n } from '@common/i18n/useI18n'

import type { EmailSelection } from './useEmailSelection'

/**
 * The actions of tmail-flutter's selection bar on a desktop
 * (`TopBarThreadSelection`), in its order: read, star, move, label, spam,
 * delete; the others (archive…) are in the menus of the rows
 */
const DESKTOP_ACTIONS: readonly (readonly EmailActionId[])[] = [
  ['mark-as-read', 'mark-as-unread'],
  ['star', 'unstar'],
  ['move'],
  ['label-as'],
  ['mark-as-spam', 'not-spam'],
  ['move-to-trash', 'delete-permanently']
]

/**
 * The actions of tmail-flutter's selection bar on phones and tablets (in
 * its app bar, `MobileAppBarThreadWidget`), after "Select all": archive,
 * delete, read or unread; the others in "More"
 */
const COMPACT_ACTIONS: readonly (readonly EmailActionId[])[] = [
  ['archive'],
  ['move-to-trash', 'delete-permanently'],
  ['mark-as-read', 'mark-as-unread']
]

/**
 * tmail-flutter's icons of its selection bar (`EmailSelectionActionType`),
 * where they differ from the menus
 */
const SELECTION_ICONS: Partial<Record<EmailActionId, IconProps['icon']>> = {
  star: Star,
  move: FolderMoveto,
  'mark-as-unread': EmailNotification
}

export interface EmailListToolbarProps {
  selection: EmailSelection
  /**
   * The emails the selected rows act on (all the emails of a selected
   * conversation): what the actions offered depend on
   */
  targets?: readonly TargetEmail[]
  /** Emails loaded in the list */
  loadedCount: number
  /** Emails of the whole list, null when unknown */
  total: number | null
  /** The folder shown, null for search results */
  mailbox: MailboxSummary | null
  /** The emails to act on: the selected ones, or the whole folder */
  resolveTargets: () => Promise<readonly TargetEmail[]>
  /**
   * Once an action is done, or the selection cleared from the toolbar: the
   * selection is cleared and the focus goes back to the list, as the
   * toolbar goes away
   */
  onDone: () => void
}

/**
 * Shown above the list while emails are selected, as tmail-flutter's
 * selection bar: how many, select all, the actions on them (the first
 * ones as buttons, the others in "More" on phones), and clear.
 */
export function EmailListToolbar({
  selection,
  targets: selectedTargets = selection.selected,
  loadedCount,
  total,
  mailbox,
  resolveTargets,
  onDone
}: EmailListToolbarProps): ReactElement {
  const { t } = useI18n()
  const screenSize = useScreenSize()
  const isDesktop = screenSize === 'desktop'
  const isHandheld = useIsHandheld()
  const { data: mailboxes = [] } = useMailboxes()
  const canLabel = useLabelsAvailable()
  const runAction = useRunEmailAction()
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null)
  const [targets, setTargets] = useState<readonly TargetEmail[]>([])
  const toolbarRef = useRef<HTMLElement>(null)
  // This toolbar replaces the one of the list: when the focused control
  // went away with it ("Select all messages of this page"), the focus goes
  // to the first control here (clear the selection) instead of the body
  useEffect(() => {
    if (
      document.activeElement === null ||
      document.activeElement === document.body
    ) {
      toolbarRef.current?.querySelector<HTMLElement>('button')?.focus()
    }
  }, [])
  const count = selection.isAllInFolder
    ? (total ?? loadedCount)
    : selection.selected.length
  const isRestricted = useIsRestrictedEmail()
  const items = availableEmailActions(selectedTargets, mailbox, mailboxes, {
    canLabel,
    isRestricted
  })
  const buttons = (isDesktop ? DESKTOP_ACTIONS : COMPACT_ACTIONS).flatMap(ids =>
    items.filter(item => ids.includes(item.id))
  )
  const isAllLoaded = selection.selected.length === loadedCount
  const canSelectFolder =
    mailbox !== null &&
    !selection.isAllInFolder &&
    isAllLoaded &&
    total !== null &&
    total > loadedCount

  const handleRun = (id: EmailActionId): void => {
    void resolveTargets()
      .then(emails => runAction(id, emails, mailbox?.id ?? null))
      .then(done => {
        if (done) onDone()
      })
  }

  const handleToggleAll = (): void => {
    if (isAllLoaded || selection.isAllInFolder) onDone()
    else selection.selectLoaded()
  }

  const handleOpenMore = (element: HTMLElement): void => {
    void resolveTargets().then(emails => {
      setTargets(emails)
      setMoreAnchor(element)
    })
  }

  const selectAllLabel = t('thread.selection.selectAll')
  const clearLabel = t('thread.selection.clear')
  const moreLabel = t('emailActions.menu.more')

  const actionSizes = isDesktop
    ? { size: 32, iconSize: 16 }
    : { size: 36, iconSize: 20 }
  const iconTone = isDesktop ? 'default' : 'icon'

  // tmail-flutter's `ic_cancel` before how many below the desktop size
  const clearButton = (
    <IconAction
      label={clearLabel}
      icon={Cross}
      tone={iconTone}
      {...actionSizes}
      onClick={onDone}
      data-testid="selection-toolbar-clear"
    />
  )
  const selectionCount = (
    <SelectionCount data-testid="selection-toolbar-count">
      {selection.isAllInFolder
        ? t('thread.selection.allInFolderSelected', { smart_count: count })
        : t('thread.selection.count', { smart_count: count })}
    </SelectionCount>
  )
  const actionButtons = buttons.map(item => (
    <IconAction
      key={item.id}
      label={t(item.label)}
      icon={SELECTION_ICONS[item.id] ?? item.icon}
      tone={
        item.id === 'delete-permanently' && !isDesktop ? 'danger' : iconTone
      }
      {...actionSizes}
      onClick={() => {
        handleRun(item.id)
      }}
      data-testid={`selected-email-action-${item.id}`}
    />
  ))
  const actionsMenu = (
    <EmailActionsMenu
      anchor={moreAnchor === null ? null : { element: moreAnchor }}
      onClose={() => {
        setMoreAnchor(null)
      }}
      emails={targets}
      mailboxId={mailbox?.id ?? null}
      // As tmail-flutter below the desktop size: all the actions on a
      // selection (no answer), in a sheet from the bottom edge
      exclude={isDesktop ? buttons.map(item => item.id) : ['edit-as-new']}
      replies={[]}
      asSheet={!isDesktop}
      onAction={onDone}
      data-testid="selection-toolbar-menu"
    />
  )

  // On a desktop, the same toolbar as without a selection: the list stays
  // put. As the Figma bar: how many and the cross, then the actions side by
  // side, the toolbar's 16 px between the groups
  if (isDesktop) {
    return (
      <ListToolbar
        ref={toolbarRef}
        label={t('thread.selection.toolbar')}
        data-testid="selection-toolbar"
      >
        <Box className="u-flex u-flex-items-center">
          {selectionCount}
          {clearButton}
        </Box>
        {canSelectFolder ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={selection.selectAllInFolder}
            data-testid="selection-toolbar-select-folder"
          >
            {t('thread.selection.selectAllInFolder', { smart_count: total })}
          </Button>
        ) : null}
        <Box className="u-flex u-flex-items-center">{actionButtons}</Box>
        {actionsMenu}
      </ListToolbar>
    )
  }

  const isAllSelected = isAllLoaded || selection.isAllInFolder
  const moreButton = (
    <IconAction
      label={moreLabel}
      icon={MoreVerticalIcon}
      tone="icon"
      size={36}
      aria-haspopup="menu"
      aria-expanded={moreAnchor !== null}
      onClick={event => {
        handleOpenMore(event.currentTarget)
      }}
      data-testid="selected-email-action-more"
    />
  )

  // Teammail 1.1 on a phone or a touch tablet: the cross, how many and the
  // actions in the place of the bar, then "Select all" in the place of the
  // search
  if (isHandheld) {
    return (
      <Box
        ref={toolbarRef}
        component="section"
        aria-label={t('thread.selection.toolbar')}
        className="u-flex u-flex-column u-w-100"
        data-testid="selection-toolbar"
      >
        <AppTopBarRow>
          {clearButton}
          {selectionCount}
          <Box className="u-flex-auto" />
          {actionButtons}
          {moreButton}
        </AppTopBarRow>
        <FormControlLabel
          control={
            <Checkbox
              checked={isAllSelected}
              onChange={handleToggleAll}
              data-testid="selection-toolbar-select-all"
            />
          }
          label={selectAllLabel}
          className="u-m-0"
        />
        {actionsMenu}
      </Box>
    )
  }

  // As tmail-flutter's app bar on a tablet with a mouse: the cross first,
  // then how many
  return (
    <Box
      ref={toolbarRef}
      component="section"
      aria-label={t('thread.selection.toolbar')}
      className="u-flex u-flex-items-center u-w-100 u-h-100"
      data-testid="selection-toolbar"
    >
      {clearButton}
      {selectionCount}
      <Box className="u-flex-auto" />
      <IconAction
        label={selectAllLabel}
        icon={isAllSelected ? CheckSquare : TwakeIcons.Checkbox}
        tone="icon"
        size={36}
        aria-pressed={isAllSelected}
        onClick={handleToggleAll}
        data-testid="selection-toolbar-select-all"
      />
      {actionButtons}
      {moreButton}
      {actionsMenu}
    </Box>
  )
}
