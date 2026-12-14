import { describe, expect, it } from 'vitest'
import { looksLikeSignInCode } from './codes'

describe('looksLikeSignInCode', () => {
  it('spots a six-digit email code in the invite box', () => {
    expect(looksLikeSignInCode('BLR-929266')).toBe(true)
    expect(looksLikeSignInCode('BLR-381750')).toBe(true)
    expect(looksLikeSignInCode('381750')).toBe(true)
  })

  it('leaves invite codes alone', () => {
    expect(looksLikeSignInCode('BLR-4K7Q9M')).toBe(false)
    expect(looksLikeSignInCode('BLR-USED42')).toBe(false)
  })

  it('needs all six digits', () => {
    expect(looksLikeSignInCode('BLR-')).toBe(false)
    expect(looksLikeSignInCode('BLR-12345')).toBe(false)
  })
})
