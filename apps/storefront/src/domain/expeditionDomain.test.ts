import { describe, expect, it } from 'vitest'
import { EMPTY_EXPEDITION_DRAFT, cartShipsNationwide, toExpeditionInput, validateExpeditionDraft } from './expeditionDomain'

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
