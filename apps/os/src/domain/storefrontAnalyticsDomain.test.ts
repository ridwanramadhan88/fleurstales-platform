import { describe, expect, it } from 'vitest'
import { adCampaignName, parseStorefrontAnalytics, percentOf, resolveStorefrontAnalyticsRange } from './storefrontAnalyticsDomain'

describe('storefront analytics domain', () => {
  it('parses the RPC payload and fills safe defaults', () => {
    const parsed = parseStorefrontAnalytics({
      from: '2026-12-08',
      to: '2026-12-14',
      totals: { visitors: 120, addToCart: '4', whatsappClicks: 3, revenueIdr: 945000 },
      funnel: { visitors: 120, viewedProduct: 30, addedToCart: 4, clickedWhatsapp: 2 },
      daily: [{ day: '2026-12-14', visitors: 20, productViews: 5, addToCart: 1, orders: 0 }],
      topProducts: [{ productCode: 'XMS-000002', name: 'Wine Box', views: 12, viewers: 9, added: 2, whatsapp: 1 }, { productCode: 'XMS-000099', views: 1 }],
      sources: [{ source: 'instagram', visitors: 100, addedToCart: 3, purchased: 1, whatsapp: 2 }],
      campaigns: [{ campaign: 'xmas26_jabodetabek', visitors: 70 }],
      devices: { mobile: 110, desktop: 10 },
    })
    expect(parsed.totals.addToCart).toBe(4)
    expect(parsed.totals.checkoutStarts).toBe(0)
    expect(parsed.topProducts[1].name).toBe('XMS-000099')
    expect(parsed.sources[0]).toEqual({ label: 'instagram', visitors: 100, addedToCart: 3, purchased: 1, whatsapp: 2 })
    expect(parsed.totals.whatsappClicks).toBe(3)
    expect(parsed.funnel.clickedWhatsapp).toBe(2)
    expect(parsed.topProducts[0].whatsapp).toBe(1)
    expect(parsed.topProducts[1].whatsapp).toBe(0)
    expect(parsed.campaigns[0].addedToCart).toBe(0)
    expect(parsed.devices).toEqual({ mobile: 110, tablet: 0, desktop: 10, unknown: 0 })
  })

  it('joins short and full names of the same channel', () => {
    const parsed = parseStorefrontAnalytics({
      sources: [
        { source: 'langsung', visitors: 9 },
        { source: 'ig', visitors: 8, addedToCart: 1, whatsapp: 1 },
        { source: 'instagram', visitors: 4, addedToCart: 2, purchased: 1 },
        { source: 'wa', visitors: 3 },
      ],
    })
    expect(parsed.sources).toEqual([
      { label: 'instagram', visitors: 12, addedToCart: 3, purchased: 1, whatsapp: 1 },
      { label: 'langsung', visitors: 9, addedToCart: 0, purchased: 0, whatsapp: 0 },
      { label: 'whatsapp', visitors: 3, addedToCart: 0, purchased: 0, whatsapp: 0 },
    ])
  })

  it('names known ad campaigns and leaves others as they are', () => {
    expect(adCampaignName('120253170302670755')?.id).toBe('Iklan Koleksi (Sales)')
    expect(adCampaignName('xmas26_jabodetabek')).toBeNull()
    expect(adCampaignName('constructor')).toBeNull()
  })

  it('never throws on an empty or malformed payload', () => {
    const parsed = parseStorefrontAnalytics(null)
    expect(parsed.totals.visitors).toBe(0)
    expect(parsed.daily).toEqual([])
    expect(parseStorefrontAnalytics({ daily: 'x', topProducts: [null] }).topProducts[0].views).toBe(0)
  })

  it('resolves Jakarta calendar ranges', () => {
    // 14 Dec 2026, 18:30 UTC = 15 Dec 01:30 in Jakarta.
    const now = new Date(Date.UTC(2026, 11, 14, 18, 30))
    expect(resolveStorefrontAnalyticsRange('today', now)).toEqual({ from: '2026-12-15', to: '2026-12-15' })
    expect(resolveStorefrontAnalyticsRange('7d', now)).toEqual({ from: '2026-12-09', to: '2026-12-15' })
    expect(resolveStorefrontAnalyticsRange('30d', now)).toEqual({ from: '2026-11-16', to: '2026-12-15' })
  })

  it('computes safe percentages', () => {
    expect(percentOf(3, 120)).toBe(3)
    expect(percentOf(1, 3)).toBe(33)
    expect(percentOf(5, 0)).toBe(0)
  })
})
