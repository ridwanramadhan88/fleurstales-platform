import { describe, expect, it } from 'vitest'
import { cartFixedSchedule, isWhatsappOnlyProduct, withFixedScheduleNote, FIXED_SCHEDULE_CAMPAIGNS } from './fixedScheduleCampaignDomain'

const products = [
  { id: 'mom', category: "Mother's Day" },
  { id: 'xmas', category: 'Christmas' },
]

describe('fixed schedule campaigns', () => {
  it('finds the Mother’s Day campaign when any line is a Mother’s Day product', () => {
    expect(cartFixedSchedule([{ productId: 'xmas' }, { productId: 'mom' }], products)?.date).toBe('2026-12-22')
    expect(cartFixedSchedule([{ productId: 'mom' }], products)?.branchId).toBe('Kedamaian')
  })

  it('leaves other carts alone', () => {
    expect(cartFixedSchedule([{ productId: 'xmas' }], products)).toBeNull()
    expect(cartFixedSchedule([], products)).toBeNull()
  })

  it('puts the admin note before the customer note', () => {
    const campaign = FIXED_SCHEDULE_CAMPAIGNS[0]
    expect(withFixedScheduleNote(campaign, '  ')).toBe(campaign.adminNote)
    expect(withFixedScheduleNote(campaign, 'Ring the bell')).toBe(`${campaign.adminNote}\nRing the bell`)
    expect(withFixedScheduleNote(null, ' hi ')).toBe('hi')
    expect(withFixedScheduleNote(null, '')).toBeUndefined()
  })

  it('treats Custom order type as WhatsApp only', () => {
    expect(isWhatsappOnlyProduct({ orderType: 'Custom' })).toBe(true)
    expect(isWhatsappOnlyProduct({ orderType: 'Catalog' })).toBe(false)
    expect(isWhatsappOnlyProduct(null)).toBe(false)
  })
})
