import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CartDrawerViewModel } from './CartDrawerController'
import { DetailsStep } from './CartDrawerDetailsStep'
import { ReviewStep } from './CartDrawerReviewStep'

const base = (): CartDrawerViewModel => ({
  open: true,
  onClose: vi.fn(),
  lines: [{ lineId: 'l1', productId: 'p1', name: 'Bouquet', unitPriceIdr: 200_000, quantity: 1 }],
  onIncrement: vi.fn(),
  onDecrement: vi.fn(),
  onOrderPlaced: vi.fn(),
  onStartShopping: vi.fn(),
  formatter: new Intl.NumberFormat('id-ID'),
  step: 'details',
  customerName: 'Ibu Sari Wulandari',
  whatsappNumber: '0812-1111-2222',
  email: '',
  birthday: '',
  showBirthdayField: false,
  branch: 'Kedamaian',
  activeBranches: [{ id:'Kedamaian', name:'Kedamaian', code:'KDM', address:'', phone:'', isActive:true, deliveryFeeIdr:15000 }],
  selectedBranch: { id:'Kedamaian', name:'Kedamaian', code:'KDM', address:'', phone:'', isActive:true, deliveryFeeIdr:15000 },
  availableTimeSlots: [],
  branchHoursLabel: 'Select a date to see branch hours.',
  isDateUnavailable: vi.fn(() => false),
  fulfillment: 'pickup',
  expedition: false,
  expeditionAvailable: false,
  expeditionDraft: { zoneId: '', city: '', district: '', village: '', postalCode: '', courier: '' },
  updateExpeditionDraft: vi.fn(),
  shippingZones: [],
  expeditionQuote: null,
  expeditionQuoteError: null,
  expeditionQuoteLoading: false,
  deliveryDate: '',
  deliveryTime: '',
  fixedSchedule: null,
  deliveryAddress: '',
  deliveryDetails: { sendToOther: false, recipientName: '', recipientPhone: '', pin: null, landmark: '' },
  orderNote: '',
  greetingMessage: 'Happy birthday!',
  greetingCardName: 'From Budi',
  matchedCustomer: { id: 'cust-sari', name: 'Ibu Sari Wulandari', whatsappNumber: '0812 1111 2222', normalizedWhatsappNumber: '6281211112222', tags: ['VIP'], preferredBranch: 'Kedamaian' },
  matchedCustomerSegment: 'vip',
  eligibleVouchers: [{ id: 'v1', code: 'VIP10', percentOff: 10, eligibility: 'vip', isActive: true, createdAt: '2026-01-01' }],
  detailsError: null,
  cartIssues: [],
  cartHasUnavailableItems: false,
  voucherCode: '',
  appliedVoucherCode: null,
  automaticPromoLabel: null,
  voucherMessage: null,
  paymentMethod: 'transfer',
  placedOrderNumber: null,
  bankAccounts: [],
  branchQris: null,
  paymentChannel: 'bank_transfer',
  setPaymentChannel: vi.fn(),
  paymentInstructions: '',
  itemsTotalIdr: 200_000,
  itemCount: 1,
  deliveryFeeIdr: 0,
  deliveryTariffEnabled: false,
  deliveryFee: { status: 'idle', feeIdr: null, vehicle: null, forcedReason: null, distanceKm: null, quoteId: null, maxDistanceKm: null, motorMaxItems: null, error: null, preference: null, chooseVehicle: vi.fn() },
  discountIdr: 0,
  grandTotalIdr: 200_000,
  setStep: vi.fn(),
  setCustomerName: vi.fn(),
  setWhatsappNumber: vi.fn(),
  setEmail: vi.fn(),
  setBirthday: vi.fn(),
  setShowBirthdayField: vi.fn(),
  setBranch: vi.fn(),
  handleFulfillmentChange: vi.fn(),
  setDeliveryDate: vi.fn(),
  setDeliveryTime: vi.fn(),
  setDeliveryAddress: vi.fn(),
  updateDeliveryDetails: vi.fn(),
  setOrderNote: vi.fn(),
  setGreetingMessage: vi.fn(),
  setGreetingCardName: vi.fn(),
  setVoucherCode: vi.fn(),
  setVoucherMessage: vi.fn(),
  setPaymentMethod: vi.fn(),
  handleApplyVoucher: vi.fn(),
  handleApplySuggestedVoucher: vi.fn(),
  handleRemoveVoucher: vi.fn(),
  handleContinueFromDetails: vi.fn(),
  handleConfirmOrder: vi.fn(),
  handleClose: vi.fn(),
})

describe('customer checkout CRM and voucher UI', () => {
  it('shows matched customer name, status, and admin-equivalent greeting fields', () => {
    render(<DetailsStep {...base()} />)
    expect(screen.getByText('Ibu Sari Wulandari')).toBeInTheDocument()
    expect(screen.getByText('VIP')).toBeInTheDocument()
    const greetingMessage = screen.getByLabelText('Card message')
    const greetingCardName = screen.getByLabelText('Name on greeting card')
    expect(greetingMessage).toHaveValue('Happy birthday!')
    expect(greetingCardName).toHaveValue('From Budi')
    expect(
      greetingMessage.compareDocumentPosition(greetingCardName) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('shows and applies eligible voucher chips on review', async () => {
    const user = userEvent.setup()
    const viewModel = base()
    render(<ReviewStep {...viewModel} />)
    await user.click(screen.getByRole('button', { name: 'VIP10 · 10% off' }))
    expect(viewModel.handleApplySuggestedVoucher).toHaveBeenCalledWith('VIP10')
    expect(screen.getByText('Happy birthday!')).toBeInTheDocument()
    expect(screen.getByText('From Budi')).toBeInTheDocument()
  })

  it('shows a WhatsApp-matched automatic promo and discounted total', () => {
    const viewModel = {
      ...base(),
      eligibleVouchers: [],
      automaticPromoLabel: 'Review reward · 10% off',
      discountIdr: 20_000,
      grandTotalIdr: 180_000,
    }
    render(<ReviewStep {...viewModel} />)
    expect(screen.getByText('Review reward · 10% off')).toBeInTheDocument()
    expect(screen.getByText('Automatically applied from your WhatsApp customer profile.')).toBeInTheDocument()
    expect(screen.getByText('Discount (Review reward · 10% off)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Place order/ })).toHaveTextContent('180.000')
  })
})

describe('QRIS at checkout', () => {
  const qris = { branchId: 'Kedamaian', legacyImagePath: null, linkedAccountId: 'bank-bca', isActive: true, merchantName: 'FLEURSTALES KEDAMAIAN', nmid: 'ID1000000000001', merchantCriteria: 'UMI', mcc: '5992', acquirer: 'ID.CO.SMOKEBANK.WWW' }

  it('offers only bank transfer when the branch has no QRIS', () => {
    render(<ReviewStep {...base()} />)
    expect(screen.getByRole('radio', { name: 'Bank transfer' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'QRIS' })).not.toBeInTheDocument()
  })

  it('lets the customer choose the branch QRIS without showing a static QR', async () => {
    const setPaymentChannel = vi.fn()
    const { rerender } = render(<ReviewStep {...base()} branchQris={qris} setPaymentChannel={setPaymentChannel} />)
    await userEvent.click(screen.getByRole('radio', { name: 'QRIS' }))
    expect(setPaymentChannel).toHaveBeenCalledWith('qris')
    rerender(<ReviewStep {...base()} branchQris={qris} paymentChannel="qris" setPaymentChannel={setPaymentChannel} />)
    expect(screen.getByRole('radio', { name: 'QRIS' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('img', { name: 'QRIS' })).not.toBeInTheDocument()
    expect(screen.getByText(/QR pembayaran dengan nominal pesanan Anda/)).toBeInTheDocument()
  })
})
