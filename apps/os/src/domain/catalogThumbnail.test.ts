import { describe, expect, it } from 'vitest'
import { toCatalogThumbnail } from '../data/shared/catalogThumbnail'
import { assignCatalogImageStoragePaths } from './catalogImageDomain'

describe('catalog thumbnails', () => {
  it('gives every new upload a thumbnail sibling', () => {
    const [image] = assignCatalogImageStoragePaths('p1', [{ id: 'img_1', url: 'data:image/jpeg;base64,AAAA', sortOrder: 0, isPrimary: true }])
    expect(image!.storagePath).toMatch(/-hd\.jpg$/)
    expect(toCatalogThumbnail(`https://x.test/product-images/${image!.storagePath}`)).toMatch(/-thumb\.jpg$/)
  })

  it('leaves older photos, which have no thumbnail, unchanged', () => {
    expect(toCatalogThumbnail('p1/img_1-abc123.jpg')).toBe('p1/img_1-abc123.jpg')
  })
})
