import { describe, expect, it } from 'vitest'
import { getNextStatus } from './orderTableWorkflow'
import { getOrderWorkStage } from '../../domain/orderWorkStageDomain'
import { skipsFloristSteps } from '../../domain/readyStockOrderDomain'

describe('ready-stock local orders (Christmas in Bandar Lampung)', () => {
  const delivery = { fulfillment: 'delivery' as const, scheduleDate: '2026-12-20', scheduleLabel: '', readyStock: true }
  const pickup = { ...delivery, fulfillment: 'pickup' as const }

  it('deliver without florist steps: confirmed → delivering → delivered', () => {
    expect(getNextStatus({ ...delivery, status: 'pending_verification' })).toBe('confirmed')
    expect(getNextStatus({ ...delivery, status: 'confirmed' })).toBe('delivering')
    expect(getNextStatus({ ...delivery, status: 'delivering' })).toBe('delivered')
    expect(getNextStatus({ ...delivery, status: 'delivered' })).toBeNull()
  })

  it('pick up straight from confirmed', () => {
    expect(getNextStatus({ ...pickup, status: 'confirmed' })).toBe('picked_up')
    expect(getNextStatus({ ...pickup, status: 'picked_up' })).toBeNull()
  })

  it('storefront orders still wait for the Admin check', () => {
    expect(getNextStatus({ ...delivery, status: 'pending_verification', source: 'customer_app' })).toBeNull()
  })

  it('go to handover once paid', () => {
    const order = { status: 'confirmed' as const, paymentStatus: 'paid' as const, paidAmountIdr: 500000, totalIdr: 500000, readyStock: true }
    expect(getOrderWorkStage(order as never)).toBe('handover')
    expect(getOrderWorkStage({ ...order, paymentStatus: 'unpaid', paidAmountIdr: 0 } as never)).toBe('payment')
    expect(getOrderWorkStage({ ...order, readyStock: false } as never)).toBe('assign')
  })

  it('treats expedition and ready-stock orders alike', () => {
    expect(skipsFloristSteps({ deliveryMethod: 'expedition' })).toBe(true)
    expect(skipsFloristSteps({ readyStock: true })).toBe(true)
    expect(skipsFloristSteps({ deliveryMethod: 'local', readyStock: false })).toBe(false)
  })
})
