import { describe, expect, it } from 'vitest'
import { applyStorefrontSalesSettings, getSingleOccasionOnSale } from './storefrontSalesDomain'
import { DEFAULT_STOREFRONT_CATALOG_SETTINGS } from '../data/shared/contracts'
import type { CatalogProduct } from '../store/catalogStoreTypes'

const categories = [
  { id: 'cat_birthday', name: 'Ulang Tahun', prefix: 'BDY' },
  { id: 'cat_gift', name: 'Hadiah', prefix: 'GFT' },
  { id: 'cat_christmas', name: 'Christmas', prefix: 'XMS' },
]
const product = (id: string, category: string, productType: string, occasionTags: string[] = [category]) =>
  ({ id, productId: id, name: id, category, productType, occasionTags, isActive: true }) as unknown as CatalogProduct
const products = [
  product('rose', 'Ulang Tahun', 'Bouquet'),
  product('vase', 'Hadiah', 'Box, Basket & Vase'),
  product('wine', 'Christmas', 'Hampers'),
  product('kastuba', 'Christmas', 'Bouquet'),
]
const ids = (list: CatalogProduct[]) => list.map((item) => item.id)

describe('storefront sales toggles', () => {
  it('sells everything by default', () => {
    const view = applyStorefrontSalesSettings(products, categories, DEFAULT_STOREFRONT_CATALOG_SETTINGS)
    expect(ids(view.products)).toEqual(['rose', 'vase', 'wine', 'kastuba'])
    expect(view.occasionNames).toEqual(['Ulang Tahun', 'Hadiah', 'Christmas'])
  })

  it('seasonal only: just the Christmas range, so the Shop button opens Christmas directly', () => {
    const view = applyStorefrontSalesSettings(products, categories, {
      ...DEFAULT_STOREFRONT_CATALOG_SETTINGS,
      sellRegular: false,
      seasonalOccasionIds: ['cat_christmas'],
    })
    expect(ids(view.products)).toEqual(['wine', 'kastuba'])
    expect(view.occasionNames).toEqual(['Christmas'])
    expect(getSingleOccasionOnSale(view)).toBe('Christmas')
  })

  it('hides switched-off occasions and arrangement types, and regular + seasonal can run together', () => {
    const view = applyStorefrontSalesSettings(products, categories, {
      ...DEFAULT_STOREFRONT_CATALOG_SETTINGS,
      seasonalOccasionIds: ['cat_christmas'],
      hiddenOccasionIds: ['cat_gift'],
      hiddenArrangementTypes: ['bouquet'],
    })
    expect(ids(view.products)).toEqual(['wine'])
    expect(view.occasionNames).toEqual(['Christmas'])
  })

  it('seasonal off hides the seasonal range only', () => {
    const view = applyStorefrontSalesSettings(products, categories, {
      ...DEFAULT_STOREFRONT_CATALOG_SETTINGS,
      sellSeasonal: false,
      seasonalOccasionIds: ['cat_christmas'],
    })
    expect(ids(view.products)).toEqual(['rose', 'vase'])
    expect(getSingleOccasionOnSale(view)).toBeNull()
  })
})
