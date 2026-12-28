/**
 * @file api/meta-catalog.ts
 * @description Vercel Function behind /meta-catalog.csv, the product feed Meta
 * Commerce Manager reads on a schedule. It uses the same anonymous, read-only
 * Supabase access as the Storefront.
 *
 * Any failure answers 503 instead of a short or empty list: Meta removes
 * products that are missing from a feed it could read, but keeps the catalog
 * unchanged when the fetch itself fails.
 */
import { createStorefrontCatalogSettingsRepository } from '../src/data/shared/repositories'
import {
  asSizeGuideTemplateWithSizes,
  createCatalogReadRepositoryWithSizeGuideSizes,
} from '../src/data/shared/sizeGuideTemplateRepository'
import { SupabaseHttpClient } from '../src/data/shared/supabaseHttpClient'
import { buildMetaCatalogRows, renderMetaCatalogCsv } from '../src/domain/metaCatalogFeedDomain'

const SITE_URL = 'https://www.fleurstales.com'

const unavailable = (reason: string): Response => {
  console.error('Meta catalog feed unavailable:', reason)
  return new Response('Product feed is temporarily unavailable.\n', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '300' },
  })
}

export async function GET(): Promise<Response> {
  const url = process.env.FLEURSTALES_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const publishableKey = process.env.FLEURSTALES_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !publishableKey) return unavailable('Supabase is not configured.')

  try {
    const client = new SupabaseHttpClient({ url, publishableKey })
    const catalog = createCatalogReadRepositoryWithSizeGuideSizes(client)
    const [occasions, products, templates, sizeGuideTargets, salesSettings] = await Promise.all([
      catalog.listOccasions(),
      catalog.listProducts(),
      catalog.listSizeGuideTemplates(),
      catalog.listSizeGuideTargets(),
      createStorefrontCatalogSettingsRepository(client).get(),
    ])
    if (occasions.length === 0 || products.length === 0) return unavailable('Supabase returned an empty catalog.')

    const rows = buildMetaCatalogRows({
      siteUrl: SITE_URL,
      occasions,
      products,
      sizeGuideTemplates: templates.map((template) => {
        const { publicUrl, createdAt = '', updatedAt = '', ...rest } = asSizeGuideTemplateWithSizes(template)
        return { ...rest, imageUrl: publicUrl, createdAt, updatedAt }
      }),
      sizeGuideTargets,
      salesSettings,
    })
    return new Response(renderMetaCatalogCsv(rows), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=300',
        'x-robots-tag': 'noindex',
      },
    })
  } catch (error) {
    return unavailable(error instanceof Error ? error.message : 'Unknown error')
  }
}
