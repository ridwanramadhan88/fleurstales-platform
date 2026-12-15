import { describe, expect, it } from 'vitest'
import { EMPTY_EXPEDITION_DRAFT, cartShipsNationwide, chargeableShippingKg, estimateZoneShipping, toExpeditionInput, validateExpeditionDraft } from './expeditionDomain'

describe('expeditionDomain', () => {
  const products = [
    { id: 'hampers', shipsNationwide: true, material: 'artificial' as const },
    { id: 'mawar', shipsNationwide: false, material: 'fresh' as const },
  ]

  it('offers expedition only when every cart product ships nationwide', () => {
    expect(cartShipsNationwide([{ productId: 'hampers' }], products)).toBe(true)
    expect(cartShipsNationwide([{ productId: 'hampers' }, { productId: 'mawar' }], products)).toBe(false)
    expect(cartShipsNationwide([], products)).toBe(false)
  })

  it('validates the shipping details in order', () => {
    const base = { address: 'Jl. Melati 5', recipientName: 'Sari', recipientPhone: '081211112222' }
    expect(validateExpeditionDraft({ ...base, draft: EMPTY_EXPEDITION_DRAFT })).toBe('Please choose the destination region.')
    const draft = { zoneId: 'bodebek', city: 'Kota Bekasi', district: 'Bekasi Selatan', village: 'Margajaya', postalCode: '171', courier: 'jnt_ez' as const }
    expect(validateExpeditionDraft({ ...base, draft })).toBe('Please add a 5-digit postal code.')
    expect(validateExpeditionDraft({ ...base, draft: { ...draft, postalCode: '17146' } })).toBeNull()
    expect(toExpeditionInput({ ...base, draft: { ...draft, postalCode: ' 17146 ' } })).toMatchObject({ zoneId: 'bodebek', courier: 'jnt_ez', postalCode: '17146', address: 'Jl. Melati 5, Kel./Desa Margajaya' })
  })
})

describe('estimateZoneShipping', () => {
  const jakarta = { id: 'dki-jakarta', jneRegIdr: 17000, jntEzIdr: 14000, etdLabel: '2–3 hari' }

  it('rounds weight like the server', () => {
    expect(chargeableShippingKg(undefined)).toBe(1)
    expect(chargeableShippingKg(1000)).toBe(1)
    expect(chargeableShippingKg(1300)).toBe(1)
    expect(chargeableShippingKg(1301)).toBe(2)
  })

  it('uses the cheapest courier for one unit', () => {
    expect(estimateZoneShipping(jakarta, 1000)).toEqual({ zoneId: 'dki-jakarta', feeIdr: 14000, etdLabel: '2–3 hari' })
    expect(estimateZoneShipping(jakarta, 2000)?.feeIdr).toBe(28000)
    expect(estimateZoneShipping({ ...jakarta, jntEzIdr: null }, 1000)?.feeIdr).toBe(17000)
  })

  it('shows nothing without a zone or a rate', () => {
    expect(estimateZoneShipping(undefined, 1000)).toBeNull()
    expect(estimateZoneShipping({ ...jakarta, jneRegIdr: null, jntEzIdr: null }, 1000)).toBeNull()
  })
})
