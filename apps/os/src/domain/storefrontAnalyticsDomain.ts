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
  viewedProduct: number
  addedToCart: number
  purchased: number
  whatsapp: number
}

/** One ad (utm_content) inside a campaign. */
export interface StorefrontAnalyticsAd extends StorefrontAnalyticsSource {
  campaign: string
}

/** Headline totals of the equally long period right before the chosen one. */
export interface StorefrontAnalyticsPrevious {
  from: string
  to: string
  visitors: number
  productViews: number
  addToCart: number
  whatsappClicks: number
  orders: number
  revenueIdr: number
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
  ads: StorefrontAnalyticsAd[]
  /** Null when recording had not started yet in the earlier period. */
  previous: StorefrontAnalyticsPrevious | null
  devices: { mobile: number; tablet: number; desktop: number; unknown: number }
}

export type StorefrontAnalyticsRange = 'today' | '7d' | '30d' | 'custom'

export interface StorefrontAnalyticsDates { from: string; to: string }

/** First day the storefront recorded visits. */
export const STOREFRONT_ANALYTICS_START = '2026-12-14'
/** Events are deleted after this many days. */
const RETENTION_DAYS = 180

const num = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}
const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const arr = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(obj) : [])

export const parseStorefrontAnalytics = (raw: unknown): StorefrontAnalytics => {
  const root = obj(raw)
  const totals = obj(root.totals)
  const funnel = obj(root.funnel)
  const devices = obj(root.devices)
  const previous = obj(root.previous)
  const source = (row: Record<string, unknown>, key: 'source' | 'campaign' | 'ad'): StorefrontAnalyticsSource => ({
    label: str(row[key]) || '—',
    visitors: num(row.visitors),
    viewedProduct: num(row.viewedProduct),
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
    sources: arr(root.sources).map((row) => source(row, 'source')),
    campaigns: arr(root.campaigns).map((row) => source(row, 'campaign')),
    ads: arr(root.ads).map((row) => ({ ...source(row, 'ad'), campaign: str(row.campaign) })),
    previous: root.previous ? {
      from: str(previous.from),
      to: str(previous.to),
      visitors: num(previous.visitors),
      productViews: num(previous.productViews),
      addToCart: num(previous.addToCart),
      whatsappClicks: num(previous.whatsappClicks),
      orders: num(previous.orders),
      revenueIdr: num(previous.revenueIdr),
    } : null,
    devices: {
      mobile: num(devices.mobile),
      tablet: num(devices.tablet),
      desktop: num(devices.desktop),
      unknown: num(devices.unknown),
    },
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Moves a YYYY-MM-DD calendar day by whole days. */
const shiftDay = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

/** Today's calendar day in Jakarta (UTC+7, no DST). */
const jakartaToday = (now: Date): string =>
  new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** Jakarta calendar days for a preset range, both ends included. */
export const resolveStorefrontAnalyticsRange = (
  range: Exclude<StorefrontAnalyticsRange, 'custom'>,
  now: Date = new Date(),
): StorefrontAnalyticsDates => {
  const to = jakartaToday(now)
  return { from: shiftDay(to, range === 'today' ? 0 : range === '7d' ? -6 : -29), to }
}

/** Days that can be picked: from the first recorded (and kept) day to today. */
export const storefrontAnalyticsSelectableDays = (now: Date = new Date()): StorefrontAnalyticsDates => {
  const to = jakartaToday(now)
  const oldest = shiftDay(to, -(RETENTION_DAYS - 1))
  return { from: oldest > STOREFRONT_ANALYTICS_START ? oldest : STOREFRONT_ANALYTICS_START, to }
}

/** YYYY-MM-DD as a local midnight Date, for the calendar. */
export const dayToLocalDate = (day: string): Date => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** The calendar day of a local Date as YYYY-MM-DD. */
export const localDateToDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Whole-number percentage of `part` in `whole`; 0 when there is no whole. */
export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 100) : 0

/** Change against the earlier period in whole percent; null when that was 0. */
export const percentChange = (current: number, previous: number): number | null =>
  previous > 0 ? Math.round(((current - previous) / previous) * 100) : null
