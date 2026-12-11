import type { OrderTableRow } from '../types/orders'

/**
 * Ready-stock orders (Kirim ekspedisi, and local delivery/pickup of ready-stock
 * products such as Christmas) skip the florist steps: no florist assignment,
 * no arranging, no finish photo. After payment they go straight to handover.
 */
export const skipsFloristSteps = (
  order: Partial<Pick<OrderTableRow, 'deliveryMethod' | 'readyStock'>>,
): boolean => order.deliveryMethod === 'expedition' || order.readyStock === true
