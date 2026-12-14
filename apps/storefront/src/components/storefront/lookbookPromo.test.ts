import { describe, expect, it } from 'vitest'
import { getCuratedLookbookShots } from './seasonalLookbookAssets'

describe('Christmas lookbook promo slides', () => {
  it('opens with the Early Bird and Bulk Order designs through 20 Dec (WIB)', () => {
    const shots = getCuratedLookbookShots('Christmas', Date.parse('2026-12-20T23:59:00+07:00')) ?? []
    expect(shots.map((shot) => shot.key).slice(0, 3)).toEqual(['xmas-early-bird', 'xmas-bulk-order', 'xmas-deer-vase'])
  })

  it('swaps the Early Bird design back to the plain photo from 21 Dec', () => {
    const shots = getCuratedLookbookShots('Christmas', Date.parse('2026-12-21T00:00:00+07:00')) ?? []
    expect(shots.map((shot) => shot.key).slice(0, 2)).toEqual(['xmas-collection', 'xmas-bulk-order'])
  })
})
