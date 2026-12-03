import { Icon, Plus } from '@linagora/twake-icons'
import {
  Box,
  IconButton,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip
} from '@linagora/twake-mui'
import type { Label } from '@linagora/jmap-client-ts/linagora'
import { useId, useState, type ReactElement } from 'react'
import { Link, useMatch } from 'react-router'

import { MoreVerticalIcon } from '@/ds/ListIcons/ListIcons'
import { NavSectionAction } from '@/ds/NavSectionAction/NavSectionAction'
import { NavSectionHeader } from '@/ds/NavSectionHeader/NavSectionHeader'
import { NavTree } from '@/ds/NavTree/NavTree'
import { NavTreeItem } from '@/ds/NavTreeItem/NavTreeItem'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { isMenuKey } from '@common/features/mailbox/MailboxTreeItem'
import { useSidebarSections } from '@common/features/mailbox/SidebarSectionsProvider'
import { useI18n } from '@common/i18n/useI18n'
import {
  focusTargetsAround,
  keepFocusInPage
} from '@common/utils/keepFocusInPage'

import { LabelIcon } from './LabelIcon'
import { useLabelActions } from './LabelActionsProvider'
import { labelDisplayName } from './labelDisplayName'
import { LABEL_PATH, labelPath } from './labelPaths'
import { useLabels, useLabelsAvailable } from './queries'
import { isRestrictedDistributionLabel } from './restrictedDistribution'

function LabelItem({ label }: { label: Label }): ReactElement {
  const { t } = useI18n()
  const { edit, remove } = useLabelActions()
  const isSelected =
    useMatch(`${LABEL_PATH}/:labelId/*`)?.params.labelId === label.id
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const name = labelDisplayName(label, t)
  const menuLabel = t('labels.menuOf', { name })
  // The label of restricted distribution belongs to the administrator, even
  // when it was not provisioned read-only
  const canChange =
    label.readOnly !== true && !isRestrictedDistributionLabel(label)
  // A phone or a tablet: the drawer, its rows without buttons
  const isDrawer = useScreenSize() !== 'desktop'

  return (
    <NavTreeItem
      level={1}
      icon={<LabelIcon color={label.color} />}
      label={name}
      linkComponent={Link}
      to={labelPath(label.id)}
      isSelected={isSelected}
      data-testid="label-item"
      onLongPress={isDrawer && canChange ? setAnchor : undefined}
      longPressHint={t('folders.longPressHint')}
      itemProps={{
        'data-label-name': label.displayName,
        'aria-current': isSelected ? 'page' : undefined,
        ...(canChange
          ? {
              onContextMenu: event => {
                event.preventDefault()
                setAnchor(event.currentTarget)
              },
              onKeyDown: event => {
                if (!isMenuKey(event)) return
                event.preventDefault()
                setAnchor(event.currentTarget)
              }
            }
          : {})
      }}
      actions={
        canChange ? (
          <>
            {/* In the drawer the long press opens the menu */}
            {isDrawer ? null : (
              <Tooltip title={menuLabel}>
                <IconButton
                  size="small"
                  aria-label={menuLabel}
                  aria-haspopup="menu"
                  onClick={event => {
                    setAnchor(event.currentTarget)
                  }}
                  data-testid="label-item-menu-button"
                >
                  <Icon icon={MoreVerticalIcon} />
                </IconButton>
              </Tooltip>
            )}
            <Menu
              anchorEl={anchor}
              open={anchor !== null}
              onClose={() => {
                setAnchor(null)
              }}
              slotProps={{ list: { 'aria-label': menuLabel } }}
              data-testid="label-item-menu"
            >
              <MenuItem
                onClick={() => {
                  setAnchor(null)
                  edit(label)
                }}
                data-testid="label-edit-item"
              >
                <ListItemText>{t('labels.edit')}</ListItemText>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  // The row leaves with the button the focus returns to
                  const focusTargets = focusTargetsAround(anchor)
                  setAnchor(null)
                  void remove(label).then(isDeleted => {
                    if (isDeleted) keepFocusInPage(focusTargets)
                  })
                }}
                data-testid="label-delete-item"
              >
                <ListItemText slotProps={{ primary: { color: 'error.dark' } }}>
                  {t('common.delete')}
                </ListItemText>
              </MenuItem>
            </Menu>
          </>
        ) : undefined
      }
    />
  )
}

/**
 * The labels under the folders of the sidebar, as tmail-flutter: each
 * opens its emails, and has its menu (edit, delete); "+" creates one
 */
export function LabelsSection(): ReactElement | null {
  const { t } = useI18n()
  const titleId = useId()
  const contentId = useId()
  const collapsible = useSidebarSections()
  const isAvailable = useLabelsAvailable()
  const { data } = useLabels()
  const { create } = useLabelActions()
  if (!isAvailable) return null
  const newLabel = t('labels.new')
  const labels = data?.list ?? []
  // As tmail-flutter: no arrow while there is no label to fold
  const hasLabels = labels.length > 0

  return (
    <Box component="nav" aria-labelledby={titleId} data-testid="labels-section">
      <NavSectionHeader
        title={t('labels.title')}
        titleId={titleId}
        // As the folders: the header folds the labels
        toggle={
          hasLabels
            ? {
                isExpanded: collapsible.isExpanded('labels'),
                onToggle: () => {
                  collapsible.toggle('labels')
                },
                controlsId: contentId,
                'data-testid': 'labels-section-toggle'
              }
            : undefined
        }
        actions={
          <NavSectionAction
            label={newLabel}
            icon={Plus}
            onClick={() => {
              create()
            }}
            data-testid="add-new-label-button"
          />
        }
      />
      <div
        id={contentId}
        hidden={!hasLabels || !collapsible.isExpanded('labels')}
        className="u-pt-half"
      >
        <NavTree>
          {labels.map(label => (
            <LabelItem key={label.id} label={label} />
          ))}
        </NavTree>
      </div>
    </Box>
  )
}
