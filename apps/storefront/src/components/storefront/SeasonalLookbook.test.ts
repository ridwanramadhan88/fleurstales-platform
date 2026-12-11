import { describe, expect, it } from 'vitest'
import { getSeasonalLookbookShots } from './SeasonalLookbook'
import type { CatalogProduct } from '../../store/catalogStoreTypes'

const product = (id: string, urls: string[]) =>
  ({
    id,
    productId: id.toUpperCase(),
    name: id,
    images: urls.map((url, index) => ({ id: `${id}-${index}`, url, sortOrder: index, isPrimary: index === 0 })),
  }) as unknown as CatalogProduct

describe('seasonal lookbook', () => {
  it('uses the styled/model shots after each default product photo, linked to the product', () => {
    const shots = getSeasonalLookbookShots([
      product('wine', ['https://x.test/wine.jpg', 'https://x.test/wine-model.jpg', 'https://x.test/wine-detail.jpg']),
      product('tree', ['https://x.test/tree.jpg']),
      product('goblet', ['https://x.test/goblet.jpg', 'https://x.test/goblet-model.jpg']),
    ])
    expect(shots.map((shot) => [shot.productId, shot.url])).toEqual([
      ['WINE', 'https://x.test/wine-model.jpg'],
      ['WINE', 'https://x.test/wine-detail.jpg'],
      ['GOBLET', 'https://x.test/goblet-model.jpg'],
    ])
  })
})
