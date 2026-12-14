import { describe, expect, it } from 'vitest'
import { deviceFromWidth, readAttribution, trackStorefrontEvent } from './storefrontAnalytics'

describe('storefront analytics', () => {
  it('reads UTM tags and an external referrer host', () => {
    expect(readAttribution('?utm_source=instagram&utm_medium=paid&utm_campaign=xmas26_jabodetabek&utm_content=A2', 'https://l.instagram.com/?u=x', 'www.fleurstales.com')).toEqual({
      utmSource: 'instagram',
      utmMedium: 'paid',
      utmCampaign: 'xmas26_jabodetabek',
      utmContent: 'A2',
      referrerHost: 'l.instagram.com',
    })
  })

  it('ignores the shop itself and malformed referrers', () => {
    expect(readAttribution('', 'https://www.fleurstales.com/shop', 'www.fleurstales.com').referrerHost).toBeUndefined()
    expect(readAttribution('', 'not a url', 'www.fleurstales.com').referrerHost).toBeUndefined()
    expect(readAttribution('?utm_source=', '', 'www.fleurstales.com').utmSource).toBeUndefined()
  })

  it('classifies devices by viewport width', () => {
    expect(deviceFromWidth(390)).toBe('mobile')
    expect(deviceFromWidth(820)).toBe('tablet')
    expect(deviceFromWidth(1440)).toBe('desktop')
  })

  it('is a silent no-op before it is enabled (tests, local, previews)', () => {
    expect(() => trackStorefrontEvent({ event: 'add_to_cart', productCode: 'XMS-000002', quantity: 1, valueIdr: 945000 })).not.toThrow()
  })
})
