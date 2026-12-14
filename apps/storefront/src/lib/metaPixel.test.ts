import { describe, expect, it } from 'vitest'
import { isMetaPixelHost, occasionParams, trackAddToCart, trackPurchase } from './metaPixel'

describe('Meta Pixel', () => {
  it('only loads on the production Storefront or a custom domain', () => {
    expect(isMetaPixelHost('fleurstales-storefront.vercel.app')).toBe(true)
    expect(isMetaPixelHost('www.fleurstales.com')).toBe(true)
    expect(isMetaPixelHost('fleurstales-storefront-git-feature.vercel.app')).toBe(false)
    expect(isMetaPixelHost('localhost')).toBe(false)
    expect(isMetaPixelHost('127.0.0.1')).toBe(false)
    expect(isMetaPixelHost('shop.fleurstales.test')).toBe(false)
  })

  it('is a silent no-op before the Pixel is initialised (tests, local)', () => {
    expect(() => trackAddToCart({ id: 'XMS-000002', name: 'Wine Box', priceIdr: 1_050_000 }, 1)).not.toThrow()
    expect(() => trackPurchase('FT-1', [{ id: 'XMS-000002', quantity: 1, unitPriceIdr: 1_050_000 }], 1_084_000)).not.toThrow()
  })

  it('adds occasion parameters for retargeting audiences', () => {
    expect(occasionParams([{ category: 'Christmas' }])).toEqual({
      content_category: 'Christmas',
      occasions: '|Christmas|',
      occasion: 'Christmas',
    })
    expect(occasionParams([
      { category: 'Christmas', occasionTags: ['christmas', 'Hari Ibu'] },
      { category: 'Anniversary' },
    ])).toEqual({
      content_category: 'Christmas, Hari Ibu, Anniversary',
      occasions: '|Christmas|Hari Ibu|Anniversary|',
    })
    expect(occasionParams([{ category: '  ' }, {}])).toEqual({})
  })
})
