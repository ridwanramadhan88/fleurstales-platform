import { describe, expect, it } from 'vitest'
import type { CatalogProductImage } from '../store/catalogStoreTypes'
import { isSizePhotoReplaced } from './catalogSingleVariantPhoto'

const image = (patch: Partial<CatalogProductImage>): CatalogProductImage => ({ id: 'i', url: 'https://x.test/a.jpg', sortOrder: 0, isPrimary: true, ...patch })
const old = image({ storagePath: 'p/a-1.jpg' })
const stored = image({ storagePath: 'p/a-1-hd.jpg' })
const picked = image({ url: 'data:image/jpeg;base64,AAAA' })

describe('size photo of a one-size product', () => {
  it('is replaced by a new catalog photo, picked now or uploaded earlier', () => {
    expect(isSizePhotoReplaced([picked], [old], 1)).toBe(true)
    expect(isSizePhotoReplaced([stored], [old], 1)).toBe(true)
  })
  it('stays while the catalog photo is still an old one', () => {
    expect(isSizePhotoReplaced([old], [old], 1)).toBe(false)
  })
  it('stays when it is itself new, and always for multi-size products', () => {
    expect(isSizePhotoReplaced([stored], [stored], 1)).toBe(false)
    expect(isSizePhotoReplaced([picked], [old], 2)).toBe(false)
  })
  it('handles missing photos', () => {
    expect(isSizePhotoReplaced([], [old], 1)).toBe(false)
    expect(isSizePhotoReplaced([picked], [], 1)).toBe(false)
  })
})
