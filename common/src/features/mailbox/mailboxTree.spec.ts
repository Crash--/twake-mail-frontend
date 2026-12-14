import {
  makeMailbox,
  makeTeamMailboxes,
  teamNamespace
} from '@common/testing/fakeJmapServer'

import {
  findTeamFolderIds,
  findTemplatesMailboxId,
  findTrashAndSpamIds,
  isDraftsMailbox,
  isFirstLevelTeamFolder,
  isSharedMailbox,
  isSharedRoot,
  isTeamDrafts,
  isTeamFolder,
  isTeamMailbox,
  isTeamRoot,
  isTeamTemplates,
  isTeamTrash,
  isTrashMailbox,
  isTemplatesMailbox,
  buildMailboxSections,
  buildMailboxTree,
  splitPersonalTree,
  findAncestorIds,
  findDescendantIds,
  findMailboxIdByRole,
  listVisibleMailboxes,
  pruneMailboxRoles,
  sharedMailboxOwner,
  isTeamMailboxAddress,
  teamMailboxAddress,
  withoutPartialTeamMailboxes,
  type MailboxNode
} from './mailboxTree'

function names(nodes: MailboxNode[]): string[] {
  return nodes.map(node => node.mailbox.name)
}

describe('buildMailboxTree', () => {
  it('puts system folders first, in the order of the server as tmail-flutter, then by role', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: '1', name: 'Projects', sortOrder: 1 }),
      makeMailbox({ id: '2', name: 'Archive', role: 'archive', sortOrder: 30 }),
      makeMailbox({ id: '3', name: 'Sent', role: 'sent', sortOrder: 20 }),
      makeMailbox({ id: '4', name: 'Spam', role: 'junk', sortOrder: 70 }),
      makeMailbox({ id: '5', name: 'INBOX', role: 'inbox', sortOrder: 10 }),
      makeMailbox({ id: '6', name: 'Drafts', role: 'drafts', sortOrder: 40 }),
      makeMailbox({ id: '7', name: 'Trash', role: 'trash', sortOrder: 60 }),
      makeMailbox({
        id: '8',
        name: 'Templates',
        role: 'templates',
        sortOrder: 80
      }),
      makeMailbox({ id: '9', name: 'Outbox', role: 'outbox', sortOrder: 50 })
    ])

    expect(names(tree)).toEqual([
      'INBOX',
      'Sent',
      'Archive',
      'Drafts',
      'Outbox',
      'Trash',
      'Spam',
      'Templates',
      'Projects'
    ])
  })

  it('orders the system folders by role when the server gives them the same sortOrder', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: '1', name: 'Archive', role: 'archive' }),
      makeMailbox({ id: '2', name: 'Sent', role: 'sent' }),
      makeMailbox({ id: '3', name: 'INBOX', role: 'inbox' }),
      makeMailbox({ id: '4', name: 'Drafts', role: 'drafts' })
    ])

    expect(names(tree)).toEqual(['INBOX', 'Drafts', 'Sent', 'Archive'])
  })

  it('orders the other folders by sortOrder, then by name', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: '1', name: 'zebra', sortOrder: 5 }),
      makeMailbox({ id: '2', name: 'Beta', sortOrder: 10 }),
      makeMailbox({ id: '3', name: 'alpha', sortOrder: 10 })
    ])

    expect(names(tree)).toEqual(['zebra', 'alpha', 'Beta'])
  })

  it('nests the folders under their parent, at any depth', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: 'c', name: 'Child', parentId: 'p' }),
      makeMailbox({ id: 'g', name: 'Grandchild', parentId: 'c' }),
      makeMailbox({ id: 'p', name: 'Parent' })
    ])

    expect(names(tree)).toEqual(['Parent'])
    expect(names(tree[0]?.children ?? [])).toEqual(['Child'])
    expect(names(tree[0]?.children[0]?.children ?? [])).toEqual(['Grandchild'])
  })

  it('keeps orphans and cycles at the top level', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: 'o', name: 'Orphan', parentId: 'missing' }),
      makeMailbox({ id: 'a', name: 'A', parentId: 'b' }),
      makeMailbox({ id: 'b', name: 'B', parentId: 'a' })
    ])

    expect(names(tree)).toEqual(['A', 'B', 'Orphan'])
  })
})

describe('listVisibleMailboxes', () => {
  const mailboxes = [
    makeMailbox({ id: 'inbox', name: 'INBOX', role: 'inbox' }),
    makeMailbox({ id: 'work', name: 'Work' }),
    makeMailbox({ id: 'a', name: 'A', parentId: 'work' }),
    makeMailbox({ id: 'b', name: 'B', parentId: 'work' }),
    makeMailbox({ id: 'a1', name: 'A1', parentId: 'a' })
  ]
  const tree = buildMailboxTree(mailboxes)

  it('leaves out the children of collapsed folders', () => {
    const rows = listVisibleMailboxes(tree, () => false)

    expect(rows.map(row => row.mailbox.id)).toEqual(['inbox', 'work'])
    expect(rows[1]).toEqual(
      expect.objectContaining({
        level: 1,
        hasChildren: true,
        isExpanded: false,
        position: 2,
        siblingCount: 2
      })
    )
  })

  it('lists the expanded folders depth first, with their level', () => {
    const rows = listVisibleMailboxes(tree, id => id === 'work' || id === 'a')

    expect(rows.map(row => [row.mailbox.id, row.level])).toEqual([
      ['inbox', 1],
      ['work', 1],
      ['a', 2],
      ['a1', 3],
      ['b', 2]
    ])
  })

  it('finds the ancestors of a folder and the folder of a role', () => {
    expect(findAncestorIds(mailboxes, 'a1')).toEqual(['a', 'work'])
    expect(findAncestorIds(mailboxes, 'inbox')).toEqual([])
    expect(findMailboxIdByRole(mailboxes, 'inbox')).toBe('inbox')
    expect(findMailboxIdByRole(mailboxes, 'trash')).toBe(null)
  })
})

describe('buildMailboxSections', () => {
  const TEAM = 'TeamMailbox[team@example.com]'
  const team = (
    overrides: Partial<Parameters<typeof makeMailbox>[0]> &
      Pick<Parameters<typeof makeMailbox>[0], 'id' | 'name'>
  ): ReturnType<typeof makeMailbox> =>
    makeMailbox({ namespace: TEAM, parentId: 'team', ...overrides })

  const mailboxes = [
    makeMailbox({ id: 'inbox', name: 'INBOX', role: 'inbox' }),
    makeMailbox({ id: 'hidden', name: 'Hidden', isSubscribed: false }),
    makeMailbox({ id: 'under-hidden', name: 'Under', parentId: 'hidden' }),
    makeMailbox({
      id: 'trash',
      name: 'Trash',
      role: 'trash',
      isSubscribed: false
    }),
    makeMailbox({ id: 'team', name: 'team', namespace: TEAM }),
    team({ id: 'team-projects', name: 'Projects' }),
    team({ id: 'team-sent', name: 'Sent' }),
    team({ id: 'team-inbox', name: 'INBOX' })
  ]

  it('leaves hidden folders and their subfolders out, not the system ones', () => {
    const { personal, hiddenCount } = buildMailboxSections(mailboxes, false)

    expect(personal.map(node => node.mailbox.id)).toEqual(['inbox', 'trash'])
    expect(hiddenCount).toBe(2)
    expect(
      buildMailboxSections(mailboxes, true).personal.map(
        node => node.mailbox.id
      )
    ).toEqual(['inbox', 'trash', 'hidden'])
  })

  it('puts team mailboxes apart, their system folders first by name', () => {
    const { team: roots } = buildMailboxSections(mailboxes, false)

    expect(roots.map(node => node.mailbox.id)).toEqual(['team'])
    expect(roots[0]?.children.map(node => node.mailbox.name)).toEqual([
      'INBOX',
      'Sent',
      'Projects'
    ])
  })

  it('puts the folders other users share in a section of their own, never hidden', () => {
    const SHARED = 'Delegated[bob@example.com]'
    const { team, shared, hiddenCount } = buildMailboxSections(
      [
        ...mailboxes,
        makeMailbox({
          id: 'abc',
          name: 'abc',
          namespace: SHARED,
          isSubscribed: false
        }),
        makeMailbox({
          id: 'abc-sub',
          name: 'Sub',
          namespace: SHARED,
          parentId: 'abc',
          isSubscribed: false
        })
      ],
      false
    )

    expect(team.map(node => node.mailbox.id)).toEqual(['team'])
    expect(shared.map(node => node.mailbox.id)).toEqual(['abc'])
    expect(shared[0]?.children.map(node => node.mailbox.id)).toEqual([
      'abc-sub'
    ])
    expect(hiddenCount).toBe(2)
  })
})

describe('findDescendantIds', () => {
  it('lists the descendants, the deepest first', () => {
    const mailboxes = [
      makeMailbox({ id: 'a', name: 'A' }),
      makeMailbox({ id: 'b', name: 'B', parentId: 'a' }),
      makeMailbox({ id: 'c', name: 'C', parentId: 'b' }),
      makeMailbox({ id: 'd', name: 'D', parentId: 'a' })
    ]

    expect(findDescendantIds(mailboxes, 'a')).toEqual(['c', 'b', 'd'])
  })
})

describe('isTemplatesMailbox', () => {
  it('knows the Templates folder by its role, or by the name tmail-flutter gives it', () => {
    expect(
      isTemplatesMailbox(makeMailbox({ id: 't', name: 'x', role: 'templates' }))
    ).toBe(true)
    expect(
      isTemplatesMailbox(makeMailbox({ id: 't', name: 'TEMPLATES' }))
    ).toBe(true)
    expect(
      isTemplatesMailbox(
        makeMailbox({ id: 't', name: 'Templates', parentId: 'work' })
      )
    ).toBe(false)
    expect(
      isTemplatesMailbox(
        makeMailbox({ id: 't', name: 'Templates', namespace: 'Delegated' })
      )
    ).toBe(false)
    expect(
      findTemplatesMailboxId([
        makeMailbox({ id: 'a', name: 'Inbox', role: 'inbox' }),
        makeMailbox({ id: 'b', name: 'Templates' })
      ])
    ).toBe('b')
  })
})

describe('teamMailboxAddress', () => {
  it('reads the address between the brackets of the namespace', () => {
    expect(
      teamMailboxAddress({ namespace: 'TeamMailbox[team@example.com]' })
    ).toBe('team@example.com')
  })

  it('gives none for a folder shared by another user, its owner instead', () => {
    const shared = { namespace: 'Delegated[bob@example.com]' }
    expect(teamMailboxAddress(shared)).toBe(null)
    expect(sharedMailboxOwner(shared)).toBe('bob@example.com')
    expect(
      sharedMailboxOwner({ namespace: 'TeamMailbox[team@example.com]' })
    ).toBe(null)
    expect(sharedMailboxOwner({ namespace: 'Personal' })).toBe(null)
  })

  it('tells a team mailbox from a folder shared by another user', () => {
    const shared = makeMailbox({
      id: 'abc',
      name: 'abc',
      namespace: 'Delegated[bob@example.com]'
    })
    expect(isSharedMailbox(shared)).toBe(true)
    expect(isSharedRoot(shared)).toBe(true)
    expect(isTeamMailbox(shared)).toBe(false)
    expect(isTeamRoot(shared)).toBe(false)
    expect(isTeamFolder({ ...shared, parentId: 'abc' })).toBe(false)
    const team = makeMailbox({
      id: 't',
      name: 't',
      namespace: teamNamespace('t@example.com')
    })
    expect(isTeamMailbox(team)).toBe(true)
    expect(isSharedMailbox(team)).toBe(false)
    expect(isSharedRoot(team)).toBe(false)
  })

  it('takes the whole namespace without brackets', () => {
    expect(teamMailboxAddress({ namespace: 'team@example.com' })).toBe(
      'team@example.com'
    )
    expect(teamMailboxAddress({ namespace: '[odd]' })).toBe('[odd]')
  })

  it('gives none for the folders of the user', () => {
    expect(teamMailboxAddress({ namespace: 'Personal' })).toBe(null)
    expect(teamMailboxAddress({ namespace: null })).toBe(null)
  })
})

describe('isTeamMailboxAddress', () => {
  it('knows the address of a team mailbox the user sees, in any case', () => {
    const mailboxes = [
      { namespace: 'Personal' },
      { namespace: 'Delegated[alice@example.com]' },
      { namespace: 'TeamMailbox[team@example.com]' }
    ]

    expect(isTeamMailboxAddress(mailboxes, 'Team@Example.com')).toBe(true)
    expect(isTeamMailboxAddress(mailboxes, 'alice@example.com')).toBe(false)
    expect(isTeamMailboxAddress(mailboxes, 'bob@example.com')).toBe(false)
    expect(isTeamMailboxAddress(mailboxes, '')).toBe(false)
  })
})

describe('the folders of a team mailbox', () => {
  const folders = makeTeamMailboxes({ id: 'team' })
  const byName = (name: string): (typeof folders)[number] => {
    const folder = folders.find(candidate => candidate.name === name)
    if (folder === undefined) throw new Error(`No ${name}`)
    return folder
  }

  it('tells its root from its folders', () => {
    expect(isTeamRoot(byName('team'))).toBe(true)
    expect(isTeamFolder(byName('team'))).toBe(false)
    expect(isTeamFolder(byName('Trash'))).toBe(true)
    expect(isTeamRoot(makeMailbox({ id: 'p', name: 'Personal' }))).toBe(false)
    expect(isTeamFolder(makeMailbox({ id: 'q', name: 'Trash' }))).toBe(false)
  })

  it('knows the system folders by name, they have no role', () => {
    expect(isTeamTrash(byName('Trash'))).toBe(true)
    expect(isTeamDrafts(byName('Drafts'))).toBe(true)
    expect(isTeamTemplates(byName('Templates'))).toBe(true)
    expect(isTeamTrash(byName('INBOX'))).toBe(false)
    // The root of a team mailbox named like a system folder is not one
    expect(
      isTeamTrash(
        makeMailbox({
          id: 'r',
          name: 'trash',
          namespace: teamNamespace('trash@x')
        })
      )
    ).toBe(false)
  })

  it('takes the folders whose root is not shown for folders, not roots', () => {
    // James leaves `parentId` null when the user cannot see the parent: the
    // root alone is named after the address of the namespace
    const orphans = folders
      .filter(folder => folder.id !== 'team')
      .map(folder => ({ ...folder, parentId: null }))
    expect(orphans.filter(isTeamRoot)).toEqual([])
    expect(orphans.every(isTeamFolder)).toBe(true)
    expect(isTeamTrash(byName('Trash'))).toBe(true)
    expect(
      isTeamTrash(
        makeMailbox({
          id: 'r',
          name: 'Trash',
          namespace: teamNamespace('t@x')
        })
      )
    ).toBe(true)
    expect(
      isTeamRoot(
        makeMailbox({
          id: 'T',
          name: 'Team',
          namespace: teamNamespace('team@x')
        })
      )
    ).toBe(true)
  })

  describe('withoutPartialTeamMailboxes', () => {
    const personal = makeMailbox({ id: 'inbox', name: 'Inbox', role: 'inbox' })
    const shared = makeMailbox({
      id: 'abc',
      name: 'abc',
      namespace: 'Delegated[bob@example.com]'
    })

    it('keeps a team mailbox whose root and folders the user sees', () => {
      const mailboxes = [personal, shared, ...folders]

      expect(withoutPartialTeamMailboxes(mailboxes)).toBe(mailboxes)
    })

    it('hides the folders whose root the user cannot see', () => {
      // Rights left on the folders once the user lost the root: James gives
      // them without parent
      const orphans = makeTeamMailboxes({
        id: 'old',
        address: 'old@example.com'
      })
        .filter(folder => folder.id !== 'old')
        .map(folder => ({ ...folder, parentId: null }))

      expect(
        withoutPartialTeamMailboxes([personal, ...folders, ...orphans])
      ).toEqual([personal, ...folders])
    })

    it('hides a root the user sees without any of its folders', () => {
      // What an extra sender sees: Lookup and Post on the root alone
      const root = makeTeamMailboxes({
        id: 'sender',
        address: 'sender@example.com'
      }).filter(folder => folder.id === 'sender')

      expect(
        withoutPartialTeamMailboxes([personal, shared, ...root, ...folders])
      ).toEqual([personal, shared, ...folders])
    })

    it('matches the root and the folders whatever the case of the address', () => {
      const [root, ...rest] = makeTeamMailboxes({
        id: 'Team',
        address: 'Team@Example.com'
      })
      if (root === undefined) throw new Error('No root')
      const mailboxes = [
        { ...root, namespace: teamNamespace('team@example.com') },
        ...rest
      ]

      expect(withoutPartialTeamMailboxes(mailboxes)).toBe(mailboxes)
    })
  })

  it('knows the Trash and Drafts of the user or of a team mailbox', () => {
    expect(
      isTrashMailbox(makeMailbox({ id: 't', name: 'Trash', role: 'trash' }))
    ).toBe(true)
    expect(isTrashMailbox(byName('Trash'))).toBe(true)
    // A personal folder named Trash, without the role, is a folder
    expect(isTrashMailbox(makeMailbox({ id: 'f', name: 'Trash' }))).toBe(false)
    expect(
      isDraftsMailbox(makeMailbox({ id: 'd', name: 'D', role: 'drafts' }))
    ).toBe(true)
    expect(isDraftsMailbox(byName('Drafts'))).toBe(true)
    expect(isDraftsMailbox(byName('Sent'))).toBe(false)
  })

  it('tells the folders directly under the root from the deeper ones', () => {
    const project = makeMailbox({
      id: 'project',
      name: 'Project',
      parentId: 'team',
      namespace: teamNamespace('team@example.com')
    })
    const nested = makeMailbox({
      id: 'nested-trash',
      name: 'Trash',
      parentId: 'project',
      namespace: teamNamespace('team@example.com')
    })
    const all = [...folders, project, nested]

    expect(isFirstLevelTeamFolder(byName('Trash'), all)).toBe(true)
    expect(isFirstLevelTeamFolder(nested, all)).toBe(false)
    expect(isFirstLevelTeamFolder(byName('team'), all)).toBe(false)
    expect(isTeamTrash(nested)).toBe(true)
  })

  it('orders the roots by name, the system folders first, then the others by name', () => {
    const second = makeTeamMailboxes({
      id: 'archive',
      address: 'archive@x.org'
    })
    const project = makeMailbox({
      id: 'project',
      name: 'Project',
      parentId: 'team',
      namespace: teamNamespace('team@example.com'),
      sortOrder: 1
    })
    const inside = [
      makeMailbox({
        id: 'z',
        name: 'Trash',
        parentId: 'project',
        namespace: teamNamespace('team@example.com'),
        sortOrder: 9
      }),
      makeMailbox({
        id: 'a',
        name: 'Zeta',
        parentId: 'project',
        namespace: teamNamespace('team@example.com'),
        sortOrder: 1
      }),
      makeMailbox({
        id: 'b',
        name: 'Alpha',
        parentId: 'project',
        namespace: teamNamespace('team@example.com'),
        sortOrder: 5
      })
    ]
    const { team } = buildMailboxSections(
      [...folders, project, ...inside, ...second],
      false
    )

    // A team named "archive" is a root, not the Archive folder; the server
    // sort order does not count in a team mailbox
    expect(names(team)).toEqual(['archive', 'team'])
    expect(names(team[1]?.children ?? [])).toEqual([
      'INBOX',
      'Drafts',
      'Outbox',
      'Sent',
      'Trash',
      'Templates',
      'Project'
    ])
    const projectNode = team[1]?.children.find(
      node => node.mailbox.id === 'project'
    )
    expect(names(projectNode?.children ?? [])).toEqual([
      'Alpha',
      'Trash',
      'Zeta'
    ])
  })
})

describe('findTrashAndSpamIds', () => {
  it('lists the Trash and Spam of the user and the Trash of each team mailbox', () => {
    const ids = findTrashAndSpamIds([
      makeMailbox({ id: 'inbox', name: 'INBOX', role: 'inbox' }),
      makeMailbox({ id: 'trash', name: 'Trash', role: 'trash' }),
      makeMailbox({ id: 'spam', name: 'Spam', role: 'junk' }),
      makeMailbox({ id: 'folder-trash', name: 'Trash' }),
      ...makeTeamMailboxes({ id: 'a', address: 'a@x.org' }),
      ...makeTeamMailboxes({ id: 'b', address: 'b@x.org' })
    ])

    expect(ids.sort()).toEqual(['a-trash', 'b-trash', 'spam', 'trash'])
  })
})

describe('findTeamFolderIds', () => {
  it('lists the folders of each team mailbox by its root, its Trash left out', () => {
    const ids = findTeamFolderIds([
      makeMailbox({ id: 'inbox', name: 'INBOX', role: 'inbox' }),
      ...makeTeamMailboxes({ id: 'a', address: 'a@x.org' }),
      makeMailbox({
        id: 'a-project',
        name: 'Project',
        parentId: 'a-inbox',
        namespace: teamNamespace('a@x.org')
      })
    ])

    expect(ids).toEqual({
      a: [
        'a-drafts',
        'a-inbox',
        'a-outbox',
        'a-project',
        'a-sent',
        'a-templates'
      ]
    })
  })
})

describe('splitPersonalTree', () => {
  it('puts the system folders, Templates by name included, apart from the folders of the user', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: '1', name: 'Projects' }),
      makeMailbox({ id: '2', name: 'Archive', role: 'archive' }),
      makeMailbox({ id: '3', name: 'templates' }),
      makeMailbox({ id: '4', name: 'INBOX', role: 'inbox' }),
      makeMailbox({ id: '5', name: 'Spam', role: 'junk' }),
      makeMailbox({ id: '6', name: 'Clients' })
    ])

    const { system, folders } = splitPersonalTree(tree)

    expect(names(system)).toEqual(['INBOX', 'Spam', 'templates', 'Archive'])
    expect(names(folders)).toEqual(['Clients', 'Projects'])
  })
})

describe('pruneMailboxRoles', () => {
  it('leaves out the folders of the roles and what they hold, in the team mailboxes too', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: 'inbox', name: 'INBOX', role: 'inbox' }),
      makeMailbox({ id: 'outbox', name: 'Outbox', role: 'outbox' }),
      makeMailbox({ id: 'drafts', name: 'Drafts', role: 'drafts' }),
      makeMailbox({ id: 'old', name: 'Old', parentId: 'drafts' }),
      makeMailbox({ id: 'templates', name: 'Templates' }),
      makeMailbox({ id: 'projects', name: 'Projects' }),
      makeMailbox({ id: 'sub', name: 'Drafts', parentId: 'projects' }),
      ...makeTeamMailboxes({ id: 'team' })
    ])

    const pruned = pruneMailboxRoles(tree, ['outbox', 'drafts', 'templates'])

    expect(
      listVisibleMailboxes(pruned, () => true)
        .map(({ mailbox }) => mailbox.id)
        .sort()
    ).toEqual(
      [
        'inbox',
        'projects',
        'sub',
        'team',
        'team-inbox',
        'team-sent',
        'team-trash'
      ].sort()
    )
  })

  it('keeps every folder without roles to leave out', () => {
    const tree = buildMailboxTree([
      makeMailbox({ id: 'outbox', name: 'Outbox', role: 'outbox' })
    ])

    expect(names(pruneMailboxRoles(tree, []))).toEqual(['Outbox'])
  })
})
