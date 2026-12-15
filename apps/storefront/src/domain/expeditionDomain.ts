import { composeExpeditionAddress } from './wilayahDomain'
/**
 * @file expeditionDomain.ts
 * @description "Kirim ekspedisi" (JNE REG / J&T EZ) for products that ship
 * across Indonesia. Pure helpers: draft shape, validation, request payload.
 * The server recomputes the fee from its own rate table; the client only shows it.
 */

import type { CatalogProduct } from '../store/catalogStoreTypes'
import type { ExpeditionCourier, ExpeditionDetailsInput, ShippingZone } from '../data/shared/contracts'

/** Branch that sends every expedition parcel (Owner decision, 10 Des 2026). */
export const EXPEDITION_BRANCH_ID = 'Kedamaian'

export interface ExpeditionDraft {
  zoneId: string
  city: string
  district: string
  /** Kelurahan/desa, sent as part of the street line. */
  village: string
  postalCode: string
  courier: ExpeditionCourier | ''
}

export const EMPTY_EXPEDITION_DRAFT: ExpeditionDraft = {
  zoneId: '',
  city: '',
  district: '',
  village: '',
  postalCode: '',
  courier: '',
}

/** True when the cart is not empty and every product may be sent by expedition. */
export const cartShipsNationwide = (
  lines: Array<{ productId: string }>,
  products: Pick<CatalogProduct, 'id' | 'shipsNationwide' | 'material'>[],
): boolean =>
  lines.length > 0 &&
  lines.every((line) => {
    const product = products.find((item) => item.id === line.productId)
    return Boolean(product?.shipsNationwide) && product?.material !== 'fresh'
  })

/** Ready-stock (nationwide) products are stocked only at the expedition branch. */
export const cartHasReadyStock = (
  lines: Array<{ productId: string }>,
  products: Pick<CatalogProduct, 'id' | 'shipsNationwide' | 'material'>[],
): boolean =>
  lines.some((line) => {
    const product = products.find((item) => item.id === line.productId)
    return Boolean(product?.shipsNationwide) && product?.material !== 'fresh'
  })

/** Branches a cart may be ordered from: ready-stock carts only from Kedamaian. */
export const checkoutBranchesForCart = <T extends { id: string }>(branches: T[], readyStock: boolean): T[] =>
  readyStock ? branches.filter((branch) => branch.id === EXPEDITION_BRANCH_ID) : branches

export const validateExpeditionDraft = (input: {
  draft: ExpeditionDraft
  address: string
  recipientName: string
  recipientPhone: string
}): string | null => {
  if (!input.recipientName.trim()) return 'Please add the recipient name.'
  if (input.recipientPhone.replace(/\D/g, '').length < 8) return 'Please add the recipient WhatsApp number.'
  if (!input.draft.zoneId) return 'Please choose the destination region.'
  if (!input.draft.city.trim()) return 'Please add the city or regency.'
  if (!input.draft.district.trim()) return 'Please add the district.'
  if (!/^\d{5}$/.test(input.draft.postalCode.trim())) return 'Please add a 5-digit postal code.'
  if (!input.address.trim()) return 'Please add the street address.'
  if (!input.draft.courier) return 'Please choose JNE or J&T.'
  return null
}

export const toExpeditionInput = (input: {
  draft: ExpeditionDraft
  address: string
  recipientName: string
  recipientPhone: string
}): ExpeditionDetailsInput => ({
  zoneId: input.draft.zoneId,
  courier: input.draft.courier as ExpeditionCourier,
  recipientName: input.recipientName.trim(),
  recipientPhone: input.recipientPhone.trim(),
  city: input.draft.city.trim(),
  district: input.draft.district.trim(),
  postalCode: input.draft.postalCode.trim(),
  address: composeExpeditionAddress(input.address, input.draft.village),
})

/** Same rounding as the server: whole kg, a remainder of ≤ 300 g rounds down, minimum 1 kg. */
export const chargeableShippingKg = (grams: number | undefined): number => {
  const g = Math.max(0, Math.round(grams ?? 0))
  return Math.max(1, Math.floor(g / 1000) + (g % 1000 > 300 ? 1 : 0))
}

export interface ZoneShippingEstimate {
  zoneId: string
  feeIdr: number
  etdLabel: string
}

/**
 * Cheapest courier fee for one unit of a product to a zone, for the product
 * page ("Ongkir ke Jakarta mulai …"). Display only; checkout asks the server.
 */
export const estimateZoneShipping = (
  zone: Pick<ShippingZone, 'id' | 'jneRegIdr' | 'jntEzIdr' | 'etdLabel'> | undefined,
  weightG: number | undefined,
): ZoneShippingEstimate | null => {
  if (!zone) return null
  const rates = [zone.jneRegIdr, zone.jntEzIdr].filter((rate): rate is number => typeof rate === 'number' && rate > 0)
  if (rates.length === 0) return null
  return {
    zoneId: zone.id,
    feeIdr: chargeableShippingKg(weightG ?? 1000) * Math.min(...rates),
    etdLabel: zone.etdLabel,
  }
}
