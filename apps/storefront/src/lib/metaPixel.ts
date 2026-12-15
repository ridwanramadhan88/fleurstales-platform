/**
 * @file metaPixel.ts
 * @description Meta (Facebook/Instagram) Pixel for the Storefront.
 *
 * Dataset "Fleurstales Website" in the TEMU IDEA business portfolio, linked to
 * the "akun iklan fleurs" ad account. The Pixel ID is public by design (it is
 * visible in every page that loads it), so it lives in code.
 *
 * The Pixel only loads on the production Storefront host (or a custom domain);
 * local, test and Vercel preview hosts never send events. Every track call is a
 * no-op until `initMetaPixel()` has loaded the Pixel, so components and tests
 * can call them freely.
 */

import { trackStorefrontEvent } from './storefrontAnalytics'

export const META_PIXEL_ID = '1162240836401826'
export const META_PIXEL_CURRENCY = 'IDR'

type FbqParams = Record<string, unknown>
type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void, queue?: unknown[], loaded?: boolean, version?: string, push?: unknown }

type PixelWindow = Window & { fbq?: Fbq, _fbq?: Fbq }

const PRODUCTION_HOST = 'fleurstales-storefront.vercel.app'

export const isMetaPixelHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase()
  if (host === PRODUCTION_HOST) return true
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false
  if (host.endsWith('.localhost') || host.endsWith('.test') || host.endsWith('.local')) return false
  // Vercel preview deployments (other *.vercel.app hosts) stay silent.
  if (host.endsWith('.vercel.app')) return false
  return host.includes('.')
}

let initialized = false
let lastPageViewPath: string | null = null

const fbq = (): Fbq | undefined => (initialized ? (window as PixelWindow).fbq : undefined)

const trackPageView = () => {
  const path = window.location.pathname + window.location.search
  if (path === lastPageViewPath) return
  lastPageViewPath = path
  fbq()?.('track', 'PageView')
}

/** Loads the Pixel (standard Meta base code) and tracks SPA page views. */
export const initMetaPixel = (): void => {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return
  if (!isMetaPixelHost(window.location.hostname)) return
  const w = window as PixelWindow
  if (!w.fbq) {
    const queue: Fbq = function (...args: unknown[]) {
      if (queue.callMethod) queue.callMethod(...args)
      else queue.queue?.push(args)
    } as Fbq
    queue.push = queue
    queue.loaded = true
    queue.version = '2.0'
    queue.queue = []
    w.fbq = queue
    if (!w._fbq) w._fbq = queue
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(script)
  }
  w.fbq('init', META_PIXEL_ID)
  initialized = true
  trackPageView()

  // The Storefront is a single-page app: count every in-app navigation.
  const wrap = (method: 'pushState' | 'replaceState') => {
    const original = window.history[method].bind(window.history)
    window.history[method] = ((...args: Parameters<History['pushState']>) => {
      original(...args)
      trackPageView()
    }) as History['pushState']
  }
  wrap('pushState')
  wrap('replaceState')
  window.addEventListener('popstate', trackPageView)
}

const track = (event: string, params: FbqParams, eventId?: string) => {
  const send = fbq()
  if (!send) return
  if (eventId) send('track', event, params, { eventID: eventId })
  else send('track', event, params)
}

export interface MetaPixelProduct {
  id: string
  name: string
  /** Primary occasion (Catalog category), e.g. "Christmas". */
  category?: string
  /** Every occasion the product is tagged with (primary included or not). */
  occasionTags?: string[]
  /** Arrangement type, e.g. "Hampers". */
  productType?: string
  priceIdr: number
}

const cleanList = (values: Array<string | undefined | null>): string[] => {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of values) {
    const value = (raw ?? '').trim()
    if (!value || seen.has(value.toLowerCase())) continue
    seen.add(value.toLowerCase())
    out.push(value)
  }
  return out
}

/**
 * Occasion parameters for retargeting. Website Custom Audiences and Custom
 * Conversions filter on event parameters, so every commerce event carries:
 * - content_category: the occasion(s), comma separated (standard parameter);
 * - occasion: the primary occasion of a single product;
 * - occasions: every occasion, wrapped in pipes ("|Christmas|Hari Ibu|") so an
 *   audience rule "occasions contains |Christmas|" never matches a longer name.
 */
export const occasionParams = (products: Array<Pick<MetaPixelProduct, 'category' | 'occasionTags'>>): FbqParams => {
  const occasions = cleanList(products.flatMap((product) => [product.category, ...(product.occasionTags ?? [])]))
  if (occasions.length === 0) return {}
  const params: FbqParams = {
    content_category: occasions.join(', '),
    occasions: '|' + occasions.join('|') + '|',
  }
  const primary = cleanList(products.map((product) => product.category))
  if (primary.length === 1) params.occasion = primary[0]
  return params
}

const productTypeParams = (products: Array<Pick<MetaPixelProduct, 'productType'>>): FbqParams => {
  const types = cleanList(products.map((product) => product.productType))
  return types.length === 0 ? {} : { product_types: '|' + types.join('|') + '|' }
}

export const trackViewContent = (product: MetaPixelProduct): void => {
  trackStorefrontEvent({ event: 'product_view', productCode: product.id })
  track('ViewContent', {
    content_ids: [product.id],
    content_name: product.name,
    content_type: 'product',
    contents: [{ id: product.id, quantity: 1, item_price: product.priceIdr }],
    value: product.priceIdr,
    currency: META_PIXEL_CURRENCY,
    ...occasionParams([product]),
    ...productTypeParams([product]),
  })
}

export const trackAddToCart = (product: MetaPixelProduct, quantity: number): void => {
  trackStorefrontEvent({ event: 'add_to_cart', productCode: product.id, quantity, valueIdr: product.priceIdr * quantity })
  track('AddToCart', {
    content_ids: [product.id],
    content_name: product.name,
    content_type: 'product',
    contents: [{ id: product.id, quantity, item_price: product.priceIdr }],
    value: product.priceIdr * quantity,
    currency: META_PIXEL_CURRENCY,
    ...occasionParams([product]),
    ...productTypeParams([product]),
  })
}

export interface MetaPixelLine {
  id: string
  quantity: number
  unitPriceIdr: number
  category?: string
  occasionTags?: string[]
  productType?: string
}

const lineParams = (lines: MetaPixelLine[]) => ({
  content_ids: lines.map((line) => line.id),
  contents: lines.map((line) => ({ id: line.id, quantity: line.quantity, item_price: line.unitPriceIdr })),
  content_type: 'product',
  num_items: lines.reduce((sum, line) => sum + line.quantity, 0),
  currency: META_PIXEL_CURRENCY,
  ...occasionParams(lines),
  ...productTypeParams(lines),
})

/**
 * Tap on the product page's WhatsApp button: Meta's standard "Contact" event
 * (usable for retargeting) and a whatsapp_click in the Owner's analytics.
 */
export const trackWhatsappContact = (product: MetaPixelProduct): void => {
  trackStorefrontEvent({ event: 'whatsapp_click', productCode: product.id })
  track('Contact', {
    content_ids: [product.id],
    content_name: product.name,
    content_type: 'product',
    value: product.priceIdr,
    currency: META_PIXEL_CURRENCY,
    ...occasionParams([product]),
    ...productTypeParams([product]),
  })
}

export const trackInitiateCheckout = (lines: MetaPixelLine[]): void => {
  trackStorefrontEvent({
    event: 'checkout_start',
    quantity: lines.reduce((sum, line) => sum + line.quantity, 0),
    valueIdr: lines.reduce((sum, line) => sum + line.unitPriceIdr * line.quantity, 0),
  })
  track('InitiateCheckout', {
    ...lineParams(lines),
    value: lines.reduce((sum, line) => sum + line.unitPriceIdr * line.quantity, 0),
  })
}

/** Fired once per placed order; the order number deduplicates the event. */
export const trackPurchase = (orderNumber: string, lines: MetaPixelLine[], totalIdr: number): void => {
  trackStorefrontEvent({ event: 'purchase', quantity: lines.reduce((sum, line) => sum + line.quantity, 0), valueIdr: totalIdr })
  track('Purchase', { ...lineParams(lines), value: totalIdr }, 'order-' + orderNumber)
}
