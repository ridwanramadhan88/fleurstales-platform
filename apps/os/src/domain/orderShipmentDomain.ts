/** Gojek tracking links must be https and short enough for the database. */
export const isValidTrackingUrl = (value: string): boolean => {
  const url = value.trim()
  if (!url || url.length > 500 || !/^https:\/\//i.test(url)) return false
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/** What the customer paid for delivery versus what it really cost. */
export const deliveryMargin = (chargedIdr: number, actualCostIdr: number | undefined): number | null =>
  typeof actualCostIdr === 'number' ? chargedIdr - actualCostIdr : null

export interface DeliveryMarginSummary {
  orderCount: number
  chargedIdr: number
  actualCostIdr: number
  differenceIdr: number
}

/**
 * Delivered Gojek and expedition (JNE/J&T) orders of one month (YYYY-MM, by delivery date): what
 * customers were charged for delivery versus what Gojek really cost.
 */
export const summarizeDeliveryMargin = (
  orders: ReadonlyArray<{
    status?: string
    scheduleDate?: string
    deliveryFeeIdr?: number
    deliveryProvider?: 'gojek' | 'internal' | 'expedition'
    deliveryActualCostIdr?: number
  }>,
  monthKey: string,
): DeliveryMarginSummary => {
  let orderCount = 0
  let chargedIdr = 0
  let actualCostIdr = 0
  for (const order of orders) {
    if (order.status !== 'delivered' || (order.deliveryProvider !== 'gojek' && order.deliveryProvider !== 'expedition')) continue
    if (typeof order.deliveryActualCostIdr !== 'number' || !order.scheduleDate?.startsWith(monthKey)) continue
    orderCount += 1
    chargedIdr += order.deliveryFeeIdr ?? 0
    actualCostIdr += order.deliveryActualCostIdr
  }
  return { orderCount, chargedIdr, actualCostIdr, differenceIdr: chargedIdr - actualCostIdr }
}

/** JNE/J&T resi: letters, digits and dashes, 6–40 characters after removing spaces. */
export const normalizeTrackingNumber = (value: string): string => value.replace(/\s/g, '').toUpperCase()
export const isValidTrackingNumber = (value: string): boolean => /^[A-Z0-9-]{6,40}$/.test(normalizeTrackingNumber(value))

export const EXPEDITION_COURIER_LABEL: Record<'jne_reg' | 'jnt_ez', string> = {
  jne_reg: 'JNE REG',
  jnt_ez: 'J&T EZ',
}

/** Courier tracking page; the customer pastes the resi there. */
export const EXPEDITION_TRACKING_PAGE: Record<'jne_reg' | 'jnt_ez', string> = {
  jne_reg: 'https://www.jne.co.id/tracking-package',
  jnt_ez: 'https://jet.co.id/track',
}
