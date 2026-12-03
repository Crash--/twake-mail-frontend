import {
  isAlwaysRequestingReadReceipts,
  isSendingAnonymouslyAsTeam,
  isShowingRemoteImages,
  isShowingSenderPriority
} from './serverSettings'

describe('server settings', () => {
  it('reads the booleans as tmail-flutter, with its defaults', () => {
    expect(isAlwaysRequestingReadReceipts({})).toBe(false)
    expect(
      isAlwaysRequestingReadReceipts({ 'read.receipts.always': 'true' })
    ).toBe(true)
    expect(isShowingSenderPriority({})).toBe(true)
    expect(
      isShowingSenderPriority({ 'display.sender.priority': 'false' })
    ).toBe(false)
    expect(isShowingSenderPriority({ 'display.sender.priority': 'yes' })).toBe(
      false
    )
  })

  it('names the user in Sender from a team mailbox unless they chose not to', () => {
    expect(isSendingAnonymouslyAsTeam({})).toBe(false)
    expect(
      isSendingAnonymouslyAsTeam({ 'team-mailbox.send.anonymously': 'true' })
    ).toBe(true)
    expect(
      isSendingAnonymouslyAsTeam({ 'team-mailbox.send.anonymously': 'false' })
    ).toBe(false)
  })

  it('shows remote images unless the user chose to block them', () => {
    expect(isShowingRemoteImages({})).toBe(true)
    expect(isShowingRemoteImages({ 'display.remote.images': 'true' })).toBe(
      true
    )
    expect(isShowingRemoteImages({ 'display.remote.images': 'false' })).toBe(
      false
    )
    expect(isShowingRemoteImages({ 'display.remote.images': '1' })).toBe(false)
  })
})
