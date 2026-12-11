/**
 * @file storefrontSalesDomain.ts
 * @description Owner toggles for what the website sells (Business OS →
 * Katalog → "Penjualan website"). Products are never changed: hidden ones
 * simply do not appear on the Storefront.
 *
 * A product is on sale when
 *   - its group is on: seasonal (primary occasion listed as seasonal, e.g.
 *     Christmas) needs `sellSeasonal`, everything else needs `sellRegular`;
 *   - its primary occasion is not switched off;
 *   - its arrangement type is not switched off.
 */
import type { StorefrontCatalogSettings } from '../data/shared/contracts'
import type { CatalogCategoryConfig, CatalogProduct } from '../store/catalogStoreTypes'

const key = (value: string | undefined | null) => (value ?? '').trim().toLowerCase()

export interface StorefrontSalesView {
  products: CatalogProduct[]
  /** Occasion names that still have something on sale, in catalog order. */
  occasionNames: string[]
}

export const applyStorefrontSalesSettings = (
  products: CatalogProduct[],
  categories: CatalogCategoryConfig[],
  settings: StorefrontCatalogSettings,
): StorefrontSalesView => {
  const idByName = new Map(categories.map((category) => [key(category.name), category.id]))
  const seasonal = new Set(settings.seasonalOccasionIds)
  const hiddenOccasions = new Set(settings.hiddenOccasionIds)
  const hiddenTypes = new Set(settings.hiddenArrangementTypes.map(key))

  const occasionOnSale = (occasionId: string | undefined): boolean => {
    if (occasionId && hiddenOccasions.has(occasionId)) return false
    return occasionId && seasonal.has(occasionId) ? settings.sellSeasonal : settings.sellRegular
  }

  const visible = products.filter((product) => {
    if (hiddenTypes.has(key(product.productType))) return false
    return occasionOnSale(idByName.get(key(product.category)))
  })

  const occasionNames = categories
    .filter((category) => occasionOnSale(category.id))
    .filter((category) => visible.some((product) =>
      key(product.category) === key(category.name)
      || (product.occasionTags ?? []).some((tag) => key(tag) === key(category.name))))
    .map((category) => category.name)

  return { products: visible, occasionNames }
}

/** The single occasion the Shop button should open directly, if only one is on sale. */
export const getSingleOccasionOnSale = (view: StorefrontSalesView): string | null =>
  view.occasionNames.length === 1 ? view.occasionNames[0] : null
