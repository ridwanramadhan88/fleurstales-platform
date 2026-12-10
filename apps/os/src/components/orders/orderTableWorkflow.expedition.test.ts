import { describe, expect, it } from 'vitest'
import { getNextStatus } from './orderTableWorkflow'
import { getOrderWorkStage } from '../../domain/orderWorkStageDomain'

describe('expedition orders', () => {
  const base = { fulfillment: 'delivery' as const, scheduleDate: '2026-12-20', scheduleLabel: '', deliveryMethod: 'expedition' as const }

  it('go confirmed → delivering → delivered', () => {
    expect(getNextStatus({ ...base, status: 'confirmed' })).toBe('delivering')
    expect(getNextStatus({ ...base, status: 'delivering' })).toBe('delivered')
    expect(getNextStatus({ ...base, status: 'delivered' })).toBeNull()
  })

  it('skip florist steps once paid', () => {
    const order = { status: 'confirmed' as const, paymentStatus: 'paid' as const, paidAmountIdr: 330000, totalIdr: 330000, deliveryMethod: 'expedition' as const }
    expect(getOrderWorkStage(order as never)).toBe('handover')
    expect(getOrderWorkStage({ ...order, paymentStatus: 'unpaid', paidAmountIdr: 0 } as never)).toBe('payment')
  })
})
