/**
 * @file metaCatalogFeedDomain.ts
 * @description Product feed that Meta Commerce Manager re-reads on a schedule
 * (served by `api/meta-catalog.ts` at /meta-catalog.csv).
 *
 * The feed lists exactly what the Storefront sells: same sellable-variant
 * rules, same Owner sales switches, same "from" price and same primary photo.
 *
 * - One row per product, not per size. The Meta Pixel reports product codes
 *   (e.g. BDY-000020) as content_ids, and Meta matches them to the feed `id`.
 * - Meta only fetches a picture again when its URL changes. Catalog uploads
 *   already get a content hash in their storage path (see
 *   `assignCatalogImageStoragePaths`), so the path is used as is.
 * - Size photos are left out: they are mostly the size chart, not the product.
 */
import type { SharedOccasion, SharedProduct, StorefrontCatalogSettings } from '../data/shared/contracts'
import type {
  CatalogCategoryConfig,
  CatalogProduct,
  CatalogSizeGuideTarget,
  CatalogSizeGuideTemplate,
} from '../store/catalogStoreTypes'
import { getStorefrontDisplayPriceIdr, projectStorefrontCatalog } from './storefrontCatalogProjectionDomain'
import { applyStorefrontSalesSettings } from './storefrontSalesDomain'

export const META_CATALOG_COLUMNS = [
  'id',
  'title',
  'description',
  'availability',
  'condition',
  'price',
  'sale_price',
  'link',
  'image_link',
  'additional_image_link',
  'brand',
  'google_product_category',
  'product_type',
  'custom_label_0',
  'custom_label_1',
  'custom_label_2',
] as const

export type MetaCatalogRow = Record<(typeof META_CATALOG_COLUMNS)[number], string>

export interface MetaCatalogSource {
  siteUrl: string
  occasions: SharedOccasion[]
  products: SharedProduct[]
  sizeGuideTemplates: CatalogSizeGuideTemplate[]
  sizeGuideTargets: CatalogSizeGuideTarget[]
  salesSettings: StorefrontCatalogSettings
}

const BRAND = 'Fleurstales'
const TITLE_MAX_LENGTH = 200
const ADDITIONAL_IMAGES_MAX_LENGTH = 2000
const GOOGLE_CATEGORY = {
  fresh: 'Arts & Entertainment > Party & Celebration > Gift Giving > Fresh Cut Flowers',
  artificial: 'Home & Garden > Decor > Artificial Flora',
} as const

/** Stand-in photos of a different bouquet, used until staff upload the real one. */
const isPlaceholderImage = (url: string): boolean => /\/dummy-bouquet-[^/]*$/.test(url)

const absoluteUrl = (siteUrl: string, url: string): string => new URL(url, siteUrl).toString()

const toCatalogProduct = (product: SharedProduct, occasionById: ReadonlyMap<string, SharedOccasion>): CatalogProduct => {
  const occasionNames = product.occasionIds
    .map((id) => occasionById.get(id)?.name)
    .filter((name): name is string => Boolean(name))
  const primary = product.primaryOccasionId ? occasionById.get(product.primaryOccasionId)?.name : undefined
  return {
    id: product.id,
    productId: product.productCode,
    category: primary ?? occasionNames[0] ?? 'Uncategorized',
    occasionTags: occasionNames,
    productType: product.productType,
    orderType: product.orderType,
    material: product.material,
    name: product.name,
    description: product.description,
    images: [...product.images]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => ({ id: image.id, url: image.publicUrl, sortOrder: image.sortOrder, isPrimary: image.isPrimary })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      ...(variant.sizeOptionId ? { sizeOptionId: variant.sizeOptionId } : {}),
      size: variant.size,
      price: variant.priceIdr,
      status: variant.status,
    })),
    isActive: product.isActive,
    originalPriceIdr: product.originalPriceIdr,
    stockQty: product.stockQty ?? null,
  }
}

const describe = (product: CatalogProduct): string => {
  const type = product.productType?.trim() || 'Rangkaian bunga'
  const written = product.description?.trim()
  const flowers = product.material === 'fresh' ? 'bunga segar' : 'bunga artificial'
  // Most descriptions only repeat the arrangement type, which says nothing on its own.
  const intro = written && written.toLowerCase() !== type.toLowerCase() ? written : `${type} ${flowers}`
  const sizes = [...new Set(product.variants.map((variant) => variant.size.trim()).filter(Boolean))]
  return `${product.name} dari ${BRAND}. ${intro.replace(/[.\s]+$/, '')}.${sizes.length ? ` Ukuran: ${sizes.join(', ')}.` : ''}`
}

const additionalImages = (urls: string[]): string => {
  let joined = ''
  for (const url of urls) {
    const next = joined ? `${joined},${url}` : url
    if (next.length > ADDITIONAL_IMAGES_MAX_LENGTH) break
    joined = next
  }
  return joined
}

const toRow = (product: CatalogProduct, siteUrl: string): MetaCatalogRow | null => {
  const images = (product.images ?? []).map((image) => image.url).filter((url) => url && !isPlaceholderImage(url))
  const price = getStorefrontDisplayPriceIdr(product)
  if (images.length === 0 || price <= 0) return null

  const [primaryImage, ...otherImages] = images.map((url) => absoluteUrl(siteUrl, url))
  const original = product.originalPriceIdr ?? 0
  const onSale = original > price
  return {
    id: product.productId,
    title: product.name.slice(0, TITLE_MAX_LENGTH),
    description: describe(product),
    availability: product.stockQty === 0 ? 'out of stock' : 'in stock',
    condition: 'new',
    price: `${onSale ? original : price} IDR`,
    sale_price: onSale ? `${price} IDR` : '',
    link: absoluteUrl(siteUrl, `/shop/product/${encodeURIComponent(product.productId)}`),
    image_link: primaryImage,
    additional_image_link: additionalImages(otherImages),
    brand: BRAND,
    google_product_category: GOOGLE_CATEGORY[product.material],
    product_type: product.productType ?? '',
    // Labels let a Meta product set pick e.g. only Birthday, or skip Condolence.
    custom_label_0: product.category,
    custom_label_1: product.material,
    custom_label_2: product.orderType === 'Custom' ? 'WhatsApp only' : 'Checkout',
  }
}

export const buildMetaCatalogRows = (source: MetaCatalogSource): MetaCatalogRow[] => {
  const occasions = source.occasions.filter((occasion) => occasion.isActive)
  const occasionById = new Map(occasions.map((occasion) => [occasion.id, occasion]))
  const categories: CatalogCategoryConfig[] = occasions.map(({ id, name, prefix }) => ({ id, name, prefix }))
  const projected = projectStorefrontCatalog(
    source.products.map((product) => toCatalogProduct(product, occasionById)),
    source.sizeGuideTemplates,
    source.sizeGuideTargets,
  )
  return applyStorefrontSalesSettings(projected, categories, source.salesSettings).products
    .flatMap((product) => toRow(product, source.siteUrl) ?? [])
}

const csvCell = (value: string): string => {
  const singleLine = value.replace(/\s+/g, ' ').trim()
  return /[",]/.test(singleLine) ? `"${singleLine.replace(/"/g, '""')}"` : singleLine
}

export const renderMetaCatalogCsv = (rows: MetaCatalogRow[]): string =>
  [
    META_CATALOG_COLUMNS.join(','),
    ...rows.map((row) => META_CATALOG_COLUMNS.map((column) => csvCell(row[column])).join(',')),
  ].join('\n') + '\n'
