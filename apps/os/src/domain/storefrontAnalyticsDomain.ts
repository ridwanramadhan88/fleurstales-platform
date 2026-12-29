/**
 * @file storefrontAnalyticsDomain.ts
 * @description Owner-only website analytics: the shape returned by the
 * `get_storefront_analytics` RPC, a defensive parser, date ranges and the
 * percentages shown on the Owner home.
 */

export interface StorefrontAnalyticsTotals {
  visitors: number
  sessions: number
  pageViews: number
  productViews: number
  addToCart: number
  checkoutStarts: number
  whatsappClicks: number
  orders: number
  paidOrders: number
  revenueIdr: number
  cancelledOrders: number
}

export interface StorefrontAnalyticsFunnel {
  visitors: number
  viewedProduct: number
  addedToCart: number
  startedCheckout: number
  purchased: number
  clickedWhatsapp: number
}

export interface StorefrontAnalyticsDay {
  day: string
  visitors: number
  productViews: number
  addToCart: number
  orders: number
}

export interface StorefrontAnalyticsProduct {
  productCode: string
  name: string
  views: number
  viewers: number
  added: number
  whatsapp: number
}

export interface StorefrontAnalyticsSource {
  label: string
  visitors: number
  addedToCart: number
  purchased: number
  whatsapp: number
}

export interface StorefrontAnalytics {
  from: string
  to: string
  totals: StorefrontAnalyticsTotals
  funnel: StorefrontAnalyticsFunnel
  daily: StorefrontAnalyticsDay[]
  topProducts: StorefrontAnalyticsProduct[]
  sources: StorefrontAnalyticsSource[]
  campaigns: StorefrontAnalyticsSource[]
  devices: { mobile: number; tablet: number; desktop: number; unknown: number }
}

export type StorefrontAnalyticsRange = 'today' | '7d' | '30d'

const num = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}
const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const arr = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(obj) : [])

/** Short tags that Meta puts in utm_source, mapped to the names shown to staff. */
const SOURCE_ALIASES: Record<string, string> = { ig: 'instagram', fb: 'facebook', wa: 'whatsapp' }

/**
 * Meta sends the campaign's id, not its name, in utm_campaign. Name each ad
 * campaign here so the Owner can tell which ad brought a visitor.
 */
const AD_CAMPAIGN_NAMES: Record<string, { en: string; id: string }> = {
  '120253170302670755': { en: 'Collection ad (Sales)', id: 'Iklan Koleksi (Sales)' },
}

/** Display name of a known ad campaign, or null to show the raw tag. */
export const adCampaignName = (campaign: string): { en: string; id: string } | null =>
  Object.hasOwn(AD_CAMPAIGN_NAMES, campaign) ? AD_CAMPAIGN_NAMES[campaign] : null

/** Joins rows for the same channel ("ig" and "instagram"); each visitor has one source, so sums are exact. */
const mergeSourceAliases = (rows: StorefrontAnalyticsSource[]): StorefrontAnalyticsSource[] => {
  const merged = new Map<string, StorefrontAnalyticsSource>()
  for (const row of rows) {
    const label = Object.hasOwn(SOURCE_ALIASES, row.label) ? SOURCE_ALIASES[row.label] : row.label
    const current = merged.get(label)
    merged.set(label, current ? {
      label,
      visitors: current.visitors + row.visitors,
      addedToCart: current.addedToCart + row.addedToCart,
      purchased: current.purchased + row.purchased,
      whatsapp: current.whatsapp + row.whatsapp,
    } : { ...row, label })
  }
  return [...merged.values()].sort((a, b) => b.visitors - a.visitors)
}

export const parseStorefrontAnalytics = (raw: unknown): StorefrontAnalytics => {
  const root = obj(raw)
  const totals = obj(root.totals)
  const funnel = obj(root.funnel)
  const devices = obj(root.devices)
  const source = (row: Record<string, unknown>, key: 'source' | 'campaign'): StorefrontAnalyticsSource => ({
    label: str(row[key]) || '—',
    visitors: num(row.visitors),
    addedToCart: num(row.addedToCart),
    purchased: num(row.purchased),
    whatsapp: num(row.whatsapp),
  })
  return {
    from: str(root.from),
    to: str(root.to),
    totals: {
      visitors: num(totals.visitors),
      sessions: num(totals.sessions),
      pageViews: num(totals.pageViews),
      productViews: num(totals.productViews),
      addToCart: num(totals.addToCart),
      checkoutStarts: num(totals.checkoutStarts),
      whatsappClicks: num(totals.whatsappClicks),
      orders: num(totals.orders),
      paidOrders: num(totals.paidOrders),
      revenueIdr: num(totals.revenueIdr),
      cancelledOrders: num(totals.cancelledOrders),
    },
    funnel: {
      visitors: num(funnel.visitors),
      viewedProduct: num(funnel.viewedProduct),
      addedToCart: num(funnel.addedToCart),
      startedCheckout: num(funnel.startedCheckout),
      purchased: num(funnel.purchased),
      clickedWhatsapp: num(funnel.clickedWhatsapp),
    },
    daily: arr(root.daily).map((row) => ({
      day: str(row.day),
      visitors: num(row.visitors),
      productViews: num(row.productViews),
      addToCart: num(row.addToCart),
      orders: num(row.orders),
    })),
    topProducts: arr(root.topProducts).map((row) => ({
      productCode: str(row.productCode),
      name: str(row.name) || str(row.productCode),
      views: num(row.views),
      viewers: num(row.viewers),
      added: num(row.added),
      whatsapp: num(row.whatsapp),
    })),
    sources: mergeSourceAliases(arr(root.sources).map((row) => source(row, 'source'))),
    campaigns: arr(root.campaigns).map((row) => source(row, 'campaign')),
    devices: {
      mobile: num(devices.mobile),
      tablet: num(devices.tablet),
      desktop: num(devices.desktop),
      unknown: num(devices.unknown),
    },
  }
}

const isoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Jakarta calendar days for a range, both ends included. */
export const resolveStorefrontAnalyticsRange = (
  range: StorefrontAnalyticsRange,
  now: Date = new Date(),
): { from: string; to: string } => {
  // Shift to Jakarta (UTC+7, no DST) and read the calendar date in UTC.
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000)
  const today = new Date(Date.UTC(jakarta.getUTCFullYear(), jakarta.getUTCMonth(), jakarta.getUTCDate()))
  const days = range === 'today' ? 0 : range === '7d' ? 6 : 29
  const from = new Date(today.getTime() - days * 24 * 60 * 60 * 1000)
  const asLocal = (date: Date) => new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  return { from: isoDate(asLocal(from)), to: isoDate(asLocal(today)) }
}

/** Whole-number percentage of `part` in `whole`; 0 when there is no whole. */
export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 100) : 0
