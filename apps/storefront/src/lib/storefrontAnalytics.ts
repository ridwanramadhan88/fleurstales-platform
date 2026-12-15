/**
 * @file storefrontAnalytics.ts
 * @description First-party, anonymous storefront analytics for the Owner's
 * dashboard in Business OS.
 *
 * Records visits, product views, add-to-cart, checkout starts and placed
 * orders with a random visitor id (localStorage), a session id (30 minutes of
 * inactivity starts a new one), the product code, UTM tags from the landing
 * URL, the referrer host and the device type. Nothing that identifies a person
 * is sent. Events are batched and sent to the `track_storefront_events` RPC;
 * a failure is silently dropped so analytics can never break the shop.
 *
 * Only the production storefront host records (same rule as the Meta Pixel),
 * so local, test and preview builds stay silent. Automated browsers (ad
 * review, crawlers, headless tools) are not recorded, and a page loaded in the
 * background (Instagram/Facebook preloading an ad link, browser prerender)
 * is only counted once a person actually sees it.
 */

import { resolveSupabaseConfig } from '../data/shared/supabaseConfig'

export type StorefrontEventName = 'page_view' | 'product_view' | 'add_to_cart' | 'checkout_start' | 'purchase' | 'whatsapp_click'

export interface StorefrontEventInput {
  event: StorefrontEventName
  productCode?: string
  quantity?: number
  valueIdr?: number
}

interface QueuedEvent extends StorefrontEventInput {
  visitorId: string
  sessionId: string
  path: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  referrerHost?: string
  device: 'mobile' | 'tablet' | 'desktop'
}

const VISITOR_KEY = 'fleurstales.analytics.visitor'
const SESSION_KEY = 'fleurstales.analytics.session'
const ATTRIBUTION_KEY = 'fleurstales.analytics.attribution'
const SESSION_IDLE_MS = 30 * 60 * 1000
const FLUSH_DELAY_MS = 2000
const MAX_BATCH = 25

let enabled = false
let queue: QueuedEvent[] = []
let flushTimer: ReturnType<typeof setTimeout> | null = null
let lastPagePath: string | null = null
let seen = false
let held: QueuedEvent[] = []

const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|facebookcatalog|meta-externalagent|meta-externalads|meta-externalfetcher|preview|phantom|puppeteer|playwright|selenium/i

/** True for automated browsers that should never count as visitors. */
export const isAutomatedBrowser = (userAgent: string, webdriver: boolean | undefined): boolean =>
  webdriver === true || BOT_PATTERN.test(userAgent)

/** True while the page has not been shown to a person yet (preloaded or prerendered). */
export const isHiddenPage = (visibilityState: string, prerendering: boolean | undefined): boolean =>
  prerendering === true || visibilityState !== 'visible'

const uuid = (): string => {
  const cryptoApi = typeof crypto !== 'undefined' ? crypto : undefined
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID()
  const bytes = new Uint8Array(16)
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes)
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const readStorage = (storage: Storage | undefined, key: string): string | null => {
  try { return storage?.getItem(key) ?? null } catch { return null }
}
const writeStorage = (storage: Storage | undefined, key: string, value: string): void => {
  try { storage?.setItem(key, value) } catch { /* private mode: keep going in memory */ }
}

const safeLocal = (): Storage | undefined => { try { return window.localStorage } catch { return undefined } }
const safeSession = (): Storage | undefined => { try { return window.sessionStorage } catch { return undefined } }

let memoryVisitor: string | null = null
let memorySession: { id: string; at: number } | null = null

const visitorId = (): string => {
  const stored = readStorage(safeLocal(), VISITOR_KEY)
  if (stored) return stored
  const id = memoryVisitor ?? uuid()
  memoryVisitor = id
  writeStorage(safeLocal(), VISITOR_KEY, id)
  return id
}

const sessionId = (now = Date.now()): string => {
  let current: { id: string; at: number } | null = memorySession
  const raw = readStorage(safeSession(), SESSION_KEY)
  if (raw) {
    try { current = JSON.parse(raw) as { id: string; at: number } } catch { /* ignore */ }
  }
  const id = current && typeof current.id === 'string' && now - current.at < SESSION_IDLE_MS ? current.id : uuid()
  memorySession = { id, at: now }
  writeStorage(safeSession(), SESSION_KEY, JSON.stringify(memorySession))
  return id
}

interface Attribution {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  referrerHost?: string
}

/** UTM tags and referrer from the landing page; kept for the session. */
export const readAttribution = (search: string, referrer: string, ownHost: string): Attribution => {
  const params = new URLSearchParams(search)
  const pick = (key: string) => (params.get(key) ?? '').trim() || undefined
  let referrerHost: string | undefined
  try {
    const host = referrer ? new URL(referrer).hostname.toLowerCase() : ''
    referrerHost = host && host !== ownHost.toLowerCase() ? host : undefined
  } catch { referrerHost = undefined }
  return {
    utmSource: pick('utm_source'),
    utmMedium: pick('utm_medium'),
    utmCampaign: pick('utm_campaign'),
    utmContent: pick('utm_content'),
    referrerHost,
  }
}

const attribution = (): Attribution => {
  const raw = readStorage(safeSession(), ATTRIBUTION_KEY)
  if (raw) {
    try { return JSON.parse(raw) as Attribution } catch { /* ignore */ }
  }
  const fresh = readAttribution(window.location.search, document.referrer, window.location.hostname)
  writeStorage(safeSession(), ATTRIBUTION_KEY, JSON.stringify(fresh))
  return fresh
}

export const deviceFromWidth = (width: number): 'mobile' | 'tablet' | 'desktop' =>
  width < 768 ? 'mobile' : width < 1100 ? 'tablet' : 'desktop'

const endpoint = (): { url: string; key: string } | null => {
  const state = resolveSupabaseConfig()
  if (!state.enabled) return null
  return { url: `${state.config.url}/rest/v1/rpc/track_storefront_events`, key: state.config.publishableKey }
}

const send = (events: QueuedEvent[], keepalive: boolean): void => {
  const target = endpoint()
  if (!target || events.length === 0) return
  try {
    void fetch(target.url, {
      method: 'POST',
      keepalive,
      headers: { 'Content-Type': 'application/json', apikey: target.key, Authorization: `Bearer ${target.key}` },
      body: JSON.stringify({ p_events: events }),
    }).catch(() => undefined)
  } catch { /* never break the shop */ }
}

const flush = (keepalive = false): void => {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null }
  while (queue.length > 0) send(queue.splice(0, MAX_BATCH), keepalive)
}

const scheduleFlush = (): void => {
  if (flushTimer) return
  flushTimer = setTimeout(() => flush(false), FLUSH_DELAY_MS)
}

/** Records one event. A no-op until `initStorefrontAnalytics()` enabled it. */
export const trackStorefrontEvent = (input: StorefrontEventInput): void => {
  if (!enabled) return
  try {
    const now = Date.now()
    queue.push({
      ...input,
      quantity: input.quantity && input.quantity > 0 ? Math.round(input.quantity) : undefined,
      valueIdr: typeof input.valueIdr === 'number' && input.valueIdr >= 0 ? Math.round(input.valueIdr) : undefined,
      visitorId: visitorId(),
      sessionId: sessionId(now),
      path: window.location.pathname.slice(0, 200),
      ...attribution(),
      device: deviceFromWidth(window.innerWidth || 0),
    })
    if (!seen) {
      held.push(queue.pop() as QueuedEvent)
      return
    }
    if (queue.length >= MAX_BATCH) flush(false)
    else scheduleFlush()
  } catch { /* never break the shop */ }
}

/** First time the page is on screen: release what was recorded while hidden. */
const markSeen = (): void => {
  if (seen) return
  seen = true
  if (held.length > 0) {
    queue.push(...held)
    held = []
    scheduleFlush()
  }
}

const trackPage = (): void => {
  const path = window.location.pathname
  if (path === lastPagePath) return
  lastPagePath = path
  trackStorefrontEvent({ event: 'page_view' })
}

/** Starts recording on the production storefront and counts SPA page views. */
export const initStorefrontAnalytics = (isProductionHost: boolean): void => {
  if (enabled || !isProductionHost || typeof window === 'undefined') return
  if (!endpoint()) return
  if (isAutomatedBrowser(navigator.userAgent || '', navigator.webdriver)) return
  enabled = true
  const doc = document as Document & { prerendering?: boolean }
  const checkSeen = () => { if (!isHiddenPage(doc.visibilityState, doc.prerendering)) markSeen() }
  checkSeen()
  document.addEventListener('visibilitychange', checkSeen)
  document.addEventListener('prerenderingchange', checkSeen)
  trackPage()
  const wrap = (method: 'pushState' | 'replaceState') => {
    const original = window.history[method].bind(window.history)
    window.history[method] = ((...args: Parameters<History['pushState']>) => {
      original(...args)
      trackPage()
    }) as History['pushState']
  }
  wrap('pushState')
  wrap('replaceState')
  window.addEventListener('popstate', trackPage)
  window.addEventListener('pagehide', () => { if (seen) flush(true) })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true)
  })
}
