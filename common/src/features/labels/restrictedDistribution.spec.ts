import {
  isRestricted,
  isRestrictedDistributionLabel,
  restrictedDistributionStatus,
  RESTRICTED_DISTRIBUTION_HEADER
} from './restrictedDistribution'

describe('restrictedDistribution', () => {
  it('tells a restricted email by its keyword, whatever its case', () => {
    expect(isRestricted({ dr: true })).toBe(true)
    expect(isRestricted({ DR: true, $seen: true })).toBe(true)
    expect(isRestricted({ Dr: true })).toBe(true)
    expect(isRestricted({ $seen: true })).toBe(false)
    expect(isRestricted({ drafts: true, $draft: true })).toBe(false)
    expect(isRestricted({ dr: false })).toBe(false)
    expect(isRestricted({})).toBe(false)
    expect(isRestricted(null)).toBe(false)
    expect(isRestricted(undefined)).toBe(false)
  })

  it('tells the label of the feature by its keyword', () => {
    expect(isRestrictedDistributionLabel({ keyword: 'dr' })).toBe(true)
    expect(isRestrictedDistributionLabel({ keyword: 'DR' })).toBe(true)
    expect(isRestrictedDistributionLabel({ keyword: 'work' })).toBe(false)
  })

  it('is on only when the account has the label', () => {
    expect(restrictedDistributionStatus(false, [{ keyword: 'dr' }])).toBe('off')
    expect(restrictedDistributionStatus(true, undefined)).toBe('unknown')
    expect(restrictedDistributionStatus(true, [{ keyword: 'work' }])).toBe(
      'off'
    )
    expect(
      restrictedDistributionStatus(true, [
        { keyword: 'work' },
        { keyword: 'DR' }
      ])
    ).toBe('on')
  })

  it('names the header as a JMAP property', () => {
    expect(RESTRICTED_DISTRIBUTION_HEADER).toBe(
      'header:X-Twake-Restricted-Distribution:asText'
    )
  })
})
