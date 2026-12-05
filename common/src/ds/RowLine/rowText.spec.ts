import { ROW_MUTED_COLOR, rowDateSx, rowPreviewSx, rowTextSx } from './rowText'

describe('rowTextSx', () => {
  it('writes an unread row in Semi Bold and the primary text colour', () => {
    expect(rowTextSx(true)).toEqual({
      typography: 'subtitle2',
      color: 'text.primary'
    })
  })

  it('writes a read row in Regular and the muted colour', () => {
    expect(rowTextSx(false)).toEqual({
      typography: 'body3',
      color: ROW_MUTED_COLOR
    })
  })
})

describe('rowPreviewSx', () => {
  it('keeps one weight, read or not, and only changes the colour', () => {
    expect(rowPreviewSx(true)).toEqual({
      typography: 'subtitle1',
      color: 'text.primary'
    })
    expect(rowPreviewSx(false)).toEqual({
      typography: 'subtitle1',
      color: ROW_MUTED_COLOR
    })
  })
})

describe('rowDateSx', () => {
  it('follows the colour of the row', () => {
    expect(rowDateSx(true).color).toBe('text.primary')
    expect(rowDateSx(false).color).toBe(ROW_MUTED_COLOR)
  })
})
