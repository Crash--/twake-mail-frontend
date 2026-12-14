import type { Session } from '@linagora/jmap-client-ts'
import { LINAGORA_CAPABILITIES } from '@linagora/jmap-client-ts/linagora'

import type { MailboxSummary } from '@common/features/mailbox/queries'

import {
  anyoneRightsWith,
  isSubaddressable,
  isSubaddressingAllowed,
  isSubaddressingSupported,
  mayAdministerRights,
  subaddress,
  subaddressDetail,
  subaddressingRecipient
} from './subaddressing'

const SHARES = LINAGORA_CAPABILITIES.jamesShares

function sessionWith(
  capability?: Record<string, unknown>,
  accountCapability?: Record<string, unknown>
): Pick<Session, 'capabilities' | 'accounts'> {
  return {
    capabilities: capability === undefined ? {} : { [SHARES]: capability },
    accounts: {
      account: {
        name: 'alice@example.com',
        isPersonal: true,
        isReadOnly: false,
        accountCapabilities:
          accountCapability === undefined ? {} : { [SHARES]: accountCapability }
      }
    }
  }
}

const TEAM = 'TeamMailbox[marketing@example.com]'

function folder(
  id: string,
  name: string,
  parentId: string | null = null,
  namespace = 'Personal'
): MailboxSummary {
  return {
    id,
    name,
    parentId,
    role: null,
    sortOrder: 0,
    totalEmails: 0,
    unreadEmails: 0,
    myRights: {
      mayReadItems: true,
      mayAddItems: true,
      mayRemoveItems: true,
      maySetSeen: true,
      maySetKeywords: true,
      mayCreateChild: true,
      mayRename: true,
      mayDelete: true,
      maySubmit: true
    },
    isSubscribed: true,
    namespace
  }
}

function teamFolder(
  id: string,
  name: string,
  parentId: string | null = null
): MailboxSummary {
  return folder(id, name, parentId, TEAM)
}

const TEAM_ROOT = teamFolder('root', 'marketing')
const TEAM_INBOX = teamFolder('inbox', 'INBOX', 'root')
const TEAM_PROJECTS = teamFolder('projects', 'Projects', 'root')
const TEAM_MONGOLIA = teamFolder('mongolia', 'Mongolia', 'projects')
const TEAM_MAILBOXES = [TEAM_ROOT, TEAM_INBOX, TEAM_PROJECTS, TEAM_MONGOLIA]

describe('subaddressing', () => {
  it('is supported as the shares capability says, of the account first', () => {
    expect(
      isSubaddressingSupported(
        sessionWith({ subaddressingSupported: true }),
        'account'
      )
    ).toBe(true)
    expect(
      isSubaddressingSupported(
        sessionWith(
          { subaddressingSupported: true },
          { subaddressingSupported: false }
        ),
        'account'
      )
    ).toBe(false)
    expect(isSubaddressingSupported(sessionWith({}), 'account')).toBe(false)
    expect(isSubaddressingSupported(sessionWith(), 'account')).toBe(false)
    expect(
      isSubaddressingSupported(
        sessionWith({ subaddressingSupported: 'yes' }),
        'account'
      )
    ).toBe(false)
  })

  it('is allowed when anyone may post in the folder', () => {
    expect(isSubaddressingAllowed({ anyone: ['p'] })).toBe(true)
    expect(isSubaddressingAllowed({ anyone: ['l', 'r'] })).toBe(false)
    expect(isSubaddressingAllowed({ 'bob@example.com': ['p'] })).toBe(false)
    expect(isSubaddressingAllowed({})).toBe(false)
    expect(isSubaddressingAllowed(undefined)).toBe(false)
  })

  it('gives or takes back the posting right of anyone, keeping the others', () => {
    expect(anyoneRightsWith({}, true)).toEqual(['p'])
    expect(anyoneRightsWith({ anyone: ['l', 'r'] }, true)).toEqual([
      'l',
      'r',
      'p'
    ])
    expect(anyoneRightsWith({ anyone: ['p'] }, true)).toEqual(['p'])
    expect(anyoneRightsWith({ anyone: ['l', 'p'] }, false)).toEqual(['l'])
    expect(anyoneRightsWith(undefined, false)).toEqual([])
  })

  it('names a folder by its path, with dots, by the names the server knows', () => {
    const mailboxes = [
      folder('projects', 'Projects'),
      folder('mongolia', 'Mongolia', 'projects'),
      folder('north', 'North', 'mongolia')
    ]

    expect(subaddressDetail(mailboxes, 'projects')).toBe('Projects')
    expect(subaddressDetail(mailboxes, 'north')).toBe('Projects.Mongolia.North')
    expect(subaddressDetail(mailboxes, 'unknown')).toBe(null)
  })

  it('writes user+detail@domain', () => {
    expect(subaddress('btellier@linagora.com', 'Mongolia')).toBe(
      'btellier+Mongolia@linagora.com'
    )
    expect(subaddress('btellier@linagora.com', 'Projects.Mongolia')).toBe(
      'btellier+Projects.Mongolia@linagora.com'
    )
    expect(subaddress('nodomain', 'Mongolia')).toBe(null)
    expect(subaddress('@linagora.com', 'Mongolia')).toBe(null)
    expect(subaddress('btellier@', 'Mongolia')).toBe(null)
    expect(subaddress('btellier@linagora.com', '')).toBe(null)
  })

  it('names a team folder by its path under the root of its team mailbox, on its address', () => {
    expect(subaddressDetail(TEAM_MAILBOXES, 'mongolia')).toBe(
      'Projects.Mongolia'
    )
    expect(subaddressDetail(TEAM_MAILBOXES, 'inbox')).toBe('INBOX')
    // Its root not known yet: no address
    expect(subaddressDetail([TEAM_PROJECTS, TEAM_MONGOLIA], 'mongolia')).toBe(
      null
    )
    expect(subaddressingRecipient(TEAM_MONGOLIA, 'alice@example.com')).toBe(
      'marketing@example.com'
    )
    expect(
      subaddressingRecipient(folder('work', 'Work'), 'alice@example.com')
    ).toBe('alice@example.com')
  })

  it('takes a sub-address in a personal folder or a team folder, not a system one', () => {
    const work = folder('work', 'Work')
    expect(isSubaddressable(work, [work])).toBe(true)
    expect(isSubaddressable({ ...work, role: 'inbox' }, [work])).toBe(false)

    expect(isSubaddressable(TEAM_PROJECTS, TEAM_MAILBOXES)).toBe(true)
    expect(isSubaddressable(TEAM_MONGOLIA, TEAM_MAILBOXES)).toBe(true)
    expect(isSubaddressable(TEAM_ROOT, TEAM_MAILBOXES)).toBe(false)
    expect(isSubaddressable(TEAM_INBOX, TEAM_MAILBOXES)).toBe(false)
    // A system folder of a team mailbox that a server gives a role
    const sent = { ...teamFolder('sent', 'Envoyés', 'root'), role: 'sent' }
    expect(isSubaddressable(sent, [...TEAM_MAILBOXES, sent])).toBe(false)

    // A folder another user shares
    const shared = folder(
      'shared',
      'Shared',
      null,
      'Delegated[bob@example.com]'
    )
    expect(isSubaddressable(shared, [shared])).toBe(false)
  })

  it('never takes a sub-address in a Templates folder, which the composer trusts', () => {
    const templates = folder('templates', 'Templates')
    expect(isSubaddressable(templates, [templates])).toBe(false)
    const lowerCase = folder('templates', 'templates')
    expect(isSubaddressable(lowerCase, [lowerCase])).toBe(false)
    // A personal subfolder named so is not the Templates folder
    const work = folder('work', 'Work')
    const nested = folder('nested', 'Templates', 'work')
    expect(isSubaddressable(nested, [work, nested])).toBe(true)

    const teamTemplates = teamFolder('team-templates', 'Templates', 'root')
    expect(
      isSubaddressable(teamTemplates, [...TEAM_MAILBOXES, teamTemplates])
    ).toBe(false)
    const nestedTeamTemplates = teamFolder(
      'nested-templates',
      'Templates',
      'projects'
    )
    expect(
      isSubaddressable(nestedTeamTemplates, [
        ...TEAM_MAILBOXES,
        nestedTeamTemplates
      ])
    ).toBe(false)
  })

  it('lets change the rights the user who holds the administer right', () => {
    const rights = {
      'Bob@Example.com': ['l', 'r', 'a'],
      'alice@example.com': ['l', 'r'],
      anyone: ['p']
    }
    expect(mayAdministerRights(rights, 'bob@example.com')).toBe(true)
    expect(mayAdministerRights(rights, 'alice@example.com')).toBe(false)
    expect(mayAdministerRights(rights, 'carol@example.com')).toBe(false)
    expect(mayAdministerRights(undefined, 'bob@example.com')).toBe(false)
  })
})
