/**
 * @file fixedScheduleCampaignDomain.ts
 * @description Pre-order campaigns that deliver on one fixed day.
 *
 * Mother's Day 2026 (Owner, 16 Des): every Mother's Day order goes out on
 * 22 December from Kedamaian. The customer does not pick a date or time; the
 * admin messages them on WhatsApp to arrange the hour. The checkout still has
 * to send a schedule, so it uses the first open slot of that day as a
 * placeholder, and the order note tells the admin the time is still open.
 * The server lifts the 3-orders-per-slot cap for that branch and day
 * (`order_schedule_capacity_overrides`).
 */
import type { CatalogProduct } from '../store/catalogStoreTypes'

export interface FixedScheduleCampaign {
  /** Primary occasion name the products are filed under. */
  occasionName: string
  branchId: string
  /** yyyy-mm-dd, Asia/Jakarta. */
  date: string
  /** Shown to the customer instead of a date/time picker. */
  customerNote: string
  /** Prepended to the order note so the admin sees the time is open. */
  adminNote: string
}

export const FIXED_SCHEDULE_CAMPAIGNS: FixedScheduleCampaign[] = [
  {
    occasionName: "Mother's Day",
    branchId: 'Kedamaian',
    date: '2026-12-22',
    customerNote: 'All Mother’s Day orders go out on Tuesday, 22 December 2026. We will message you on WhatsApp to arrange the time.',
    adminNote: 'Hari Ibu: kirim 22 Des, jam belum ditentukan. Hubungi customer via WA.',
  },
]

const key = (value: string | undefined | null) => (value ?? '').trim().toLowerCase()

/** The campaign that fixes this cart's schedule, if any line belongs to one. */
export const cartFixedSchedule = (
  lines: Array<{ productId: string }>,
  products: Pick<CatalogProduct, 'id' | 'category'>[],
  campaigns: FixedScheduleCampaign[] = FIXED_SCHEDULE_CAMPAIGNS,
): FixedScheduleCampaign | null => {
  for (const line of lines) {
    const product = products.find((item) => item.id === line.productId)
    const campaign = campaigns.find((item) => key(item.occasionName) === key(product?.category))
    if (campaign) return campaign
  }
  return null
}

/** Order note sent to the server: the admin note first, then the customer's own note. */
export const withFixedScheduleNote = (campaign: FixedScheduleCampaign | null, note: string): string | undefined => {
  const own = note.trim()
  if (!campaign) return own || undefined
  return own ? `${campaign.adminNote}\n${own}` : campaign.adminNote
}

/** Products the website shows but sells only through WhatsApp (catalog Order Type "Custom"). */
export const isWhatsappOnlyProduct = (product: Pick<CatalogProduct, 'orderType'> | null | undefined): boolean =>
  product?.orderType === 'Custom'
