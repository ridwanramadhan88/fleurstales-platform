import { describe, expect, it } from 'vitest'
import { DEFAULT_STOREFRONT_CATALOG_SETTINGS } from '../data/shared/contracts'
import type { SharedProduct } from '../data/shared/contracts'
import { assignCatalogImageStoragePaths } from './catalogImageDomain'
import { buildMetaCatalogRows, renderMetaCatalogCsv, META_CATALOG_COLUMNS, type MetaCatalogSource } from './metaCatalogFeedDomain'

const STORAGE = 'https://db.example/storage/v1/object/public/product-images'
const image = (path: string, sortOrder = 0) => ({
  id: `img-${path}`,
  productId: 'p1',
  storagePath: path,
  publicUrl: path.startsWith('/') ? path : `${STORAGE}/${path}`,
  sortOrder,
  isPrimary: sortOrder === 0,
  mimeType: 'image/jpeg' as const,
})
const variant = (id: string, size: string, priceIdr: number, status: 'active' | 'inactive' = 'active') => ({
  id, productId: 'p1', sku: id, size, priceIdr, status, sortOrder: 0,
})
const product = (patch: Partial<SharedProduct> = {}): SharedProduct => ({
  id: 'p1',
  productCode: 'BDY-000001',
  primaryOccasionId: 'cat_birthday',
  occasionIds: ['cat_birthday'],
  material: 'fresh',
  name: 'Classic Rose',
  description: 'Bouquet',
  productType: 'Bouquet',
  orderType: 'Catalog',
  isFeatured: false,
  isActive: true,
  isCustomizable: false,
  sortOrder: 0,
  variants: [variant('v1', 'Large', 300000), variant('v2', 'Small', 150000)],
  images: [image('p1/a-hash1.jpg')],
  ...patch,
} as SharedProduct)
const build = (products: SharedProduct[], patch: Partial<MetaCatalogSource> = {}) => buildMetaCatalogRows({
  siteUrl: 'https://www.fleurstales.com',
  occasions: [
    { id: 'cat_birthday', name: 'Birthday', prefix: 'BDY', sortOrder: 0, isActive: true },
    { id: 'cat_christmas', name: 'Christmas', prefix: 'XMS', sortOrder: 1, isActive: true },
  ],
  products,
  sizeGuideTemplates: [],
  sizeGuideTargets: [],
  salesSettings: DEFAULT_STOREFRONT_CATALOG_SETTINGS,
  ...patch,
})

describe('Meta catalog feed', () => {
  it('writes one row per product, keyed by the product code the Pixel reports, at the lowest size price', () => {
    const rows = build([product()])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: 'BDY-000001',
      price: '150000 IDR',
      sale_price: '',
      availability: 'in stock',
      link: 'https://www.fleurstales.com/shop/product/BDY-000001',
      image_link: `${STORAGE}/p1/a-hash1.jpg`,
      description: 'Classic Rose dari Fleurstales. Bouquet bunga segar. Ukuran: Large, Small.',
    })
  })

  it('changes the picture link when staff replace the picture, even in the same slot', () => {
    const linkFor = (dataUrl: string) => {
      const [saved] = assignCatalogImageStoragePaths('p1', [{ id: 'img-1', url: dataUrl, sortOrder: 0, isPrimary: true }])
      return build([product({ images: [image(saved.storagePath as string)] })])[0].image_link
    }
    const before = linkFor('data:image/jpeg;base64,AAAA')
    expect(linkFor('data:image/jpeg;base64,BBBB')).not.toBe(before)
    expect(linkFor('data:image/jpeg;base64,AAAA')).toBe(before)
  })

  it('leaves out archived products, unavailable sizes and occasions the Owner switched off', () => {
    expect(build([product({ isActive: false })])).toEqual([])
    expect(build([product({ variants: [variant('v1', 'Small', 100000, 'inactive')] })])).toEqual([])
    const christmas = product({ primaryOccasionId: 'cat_christmas', occasionIds: ['cat_christmas'] })
    const salesSettings = { ...DEFAULT_STOREFRONT_CATALOG_SETTINGS, seasonalOccasionIds: ['cat_christmas'], sellSeasonal: false }
    expect(build([christmas, product()], { salesSettings }).map((row) => row.custom_label_0)).toEqual(['Birthday'])
  })

  it('waits for a real photo: placeholder pictures never reach Meta', () => {
    expect(build([product({ images: [image('/catalog-demo/dummy-bouquet-02.jpg')] })])).toEqual([])
    const rows = build([product({ images: [image('/catalog-demo/graduation-01.jpg'), image('p1/b.jpg', 1)] })])
    expect(rows[0].image_link).toBe('https://www.fleurstales.com/catalog-demo/graduation-01.jpg')
    expect(rows[0].additional_image_link).toBe(`${STORAGE}/p1/b.jpg`)
  })

  it('marks sold-out stock and reports a promo as price plus sale price', () => {
    expect(build([product({ stockQty: 0, originalPriceIdr: 200000 })])[0]).toMatchObject({
      availability: 'out of stock',
      price: '200000 IDR',
      sale_price: '150000 IDR',
    })
  })

  it('escapes commas and quotes and keeps each product on one line', () => {
    const csv = renderMetaCatalogCsv(build([product({ name: 'Box, "Basket"', description: 'Line one\nline two' })]))
    const lines = csv.trimEnd().split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe(META_CATALOG_COLUMNS.join(','))
    expect(lines[1]).toContain('"Box, ""Basket"""')
    expect(lines[1]).toContain('Line one line two')
  })
})
