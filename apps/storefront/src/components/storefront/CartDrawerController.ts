import { useEffect, useMemo, useRef, useState } from 'react'
import { useDeliveryFee } from '../../hooks/useDeliveryFee'
import { calculateOrderTotal, formatVoucherValue, validateVoucherCode } from '../../domain/voucherDomain'
import {
  EMPTY_DELIVERY_DETAILS,
  toDeliveryDetailsInput,
  type DeliveryDetailsDraft,
} from '../../domain/deliveryDetailsDomain'
import { buildCustomerMetrics, getOrdersForCustomer } from '../../domain/customerDomain'
import { useDismissableModal } from '../../hooks/useDismissableModal'
import { useCustomerStore } from '../../store/customerStore'
import { useCatalogStore } from '../../store/catalogStore'
import { useOrdersStore } from '../../store/ordersStore'
import { useSettingsStore } from '../../store/settingsStore'
import type { BankAccountDetail } from '../../types/settings'
import { useVoucherStore } from '../../store/voucherStore'
import type { BranchId, OrderLineItem } from '../../types/orders'
import type { BranchSettings } from '../../types/settings'
import { describeBranchHoursForDate } from '../../domain/branchOpeningHoursDomain'
import { getStorefrontAvailableTimeSlots, isStorefrontDateUnavailable, validateStorefrontCheckoutDetails } from '../../domain/storefrontCheckoutDomain'
import type { CartDrawerProps } from './CartDrawer'
import { generateId } from '../../lib/id'
import type { CreateStorefrontOrderInput, StorefrontCheckoutQuoteResult } from '../../data/shared/contracts'
import { bootstrapSharedData } from '../../data/shared/bootstrap'
import { createBranchQrisRepository, type BranchQris } from '../../data/shared/repositories'
import { resolveStorefrontOrderPricing } from '../../data/shared/orderDomain'
import { resolvedPricingToOrderLineItems } from '../../data/shared/orderLocalAdapter'
import { normalizeWhatsappNumber } from '../../lib/formatters'
import { buildOrderCustomerSnapshot, findCustomerByWhatsapp } from '../../domain/customerIntakeDomain'
import { getCustomerVisiblePaymentAccounts } from '../../domain/settings/paymentMethodSettingsDomain'
import { firstStorefrontCartIssueMessage, getStorefrontCartIssues, type StorefrontCartIssue } from '../../domain/storefrontCartAvailabilityDomain'
import type { CustomerProfile } from '../../store/customerStoreTypes'
import type { Voucher } from '../../store/voucherStore'
import { createShippingRepository } from '../../data/shared/repositories'
import type { ExpeditionQuote, ShippingZone } from '../../data/shared/contracts'
import { trackInitiateCheckout, trackPurchase, type MetaPixelLine } from '../../lib/metaPixel'
import {
  EMPTY_EXPEDITION_DRAFT,
  EXPEDITION_BRANCH_ID,
  cartShipsNationwide,
  toExpeditionInput,
  validateExpeditionDraft,
  type ExpeditionDraft,
  cartHasReadyStock,
  checkoutBranchesForCart,
} from '../../domain/expeditionDomain'
import { cartFixedSchedule, withFixedScheduleNote, type FixedScheduleCampaign } from '../../domain/fixedScheduleCampaignDomain'

type CheckoutStep = 'cart' | 'details' | 'review' | 'summary'
type PaymentMethod = 'cash' | 'transfer'
type StorefrontCheckoutQuoteWithAutoPromo = StorefrontCheckoutQuoteResult & {
  reviewRewardApplied?: boolean
  reviewRewardPercentOff?: number | null
  reviewRewardAmountOffIdr?: number | null
  reviewRewardMinOrderIdr?: number
}

export interface CartDrawerViewModel extends CartDrawerProps {
  step: CheckoutStep
  customerName: string
  whatsappNumber: string
  email: string
  birthday: string
  showBirthdayField: boolean
  branch: BranchId
  activeBranches: BranchSettings[]
  selectedBranch: BranchSettings | null
  availableTimeSlots: string[]
  branchHoursLabel: string
  isDateUnavailable: (date: Date) => boolean
  fulfillment: 'delivery' | 'pickup'
  /** Kirim ekspedisi (JNE/J&T) — a delivery order sent from the Kedamaian branch. */
  expedition: boolean
  /** Every cart product may be sent across Indonesia. */
  expeditionAvailable: boolean
  expeditionDraft: ExpeditionDraft
  updateExpeditionDraft: (patch: Partial<ExpeditionDraft>) => void
  shippingZones: ShippingZone[]
  expeditionQuote: ExpeditionQuote | null
  expeditionQuoteError: string | null
  expeditionQuoteLoading: boolean
  deliveryDate: string
  deliveryTime: string
  /** Set when the cart holds a fixed-day campaign product (Mother's Day): no date/time picker. */
  fixedSchedule: FixedScheduleCampaign | null
  deliveryAddress: string
  deliveryDetails: DeliveryDetailsDraft
  orderNote: string
  greetingMessage: string
  greetingCardName: string
  matchedCustomer: CustomerProfile | null
  matchedCustomerSegment: 'vip' | 'regular' | 'new' | null
  eligibleVouchers: Voucher[]
  detailsError: string | null
  cartIssues: StorefrontCartIssue[]
  cartHasUnavailableItems: boolean
  voucherCode: string
  appliedVoucherCode: string | null
  automaticPromoLabel: string | null
  voucherMessage: string | null
  paymentMethod: PaymentMethod
  placedOrderNumber: string | null
  bankAccounts: BankAccountDetail[]
  /** Active QRIS of the selected branch, if the Owner set one. */
  branchQris: BranchQris | null
  paymentChannel: 'bank_transfer' | 'qris'
  setPaymentChannel: (value: 'bank_transfer' | 'qris') => void
  paymentInstructions: string
  itemsTotalIdr: number
  itemCount: number
  deliveryFeeIdr: number
  /** Distance-based delivery pricing (Motor/Mobil). tariffEnabled=false means the flat fee applies. */
  deliveryTariffEnabled: boolean
  deliveryFee: ReturnType<typeof useDeliveryFee>
  discountIdr: number
  grandTotalIdr: number
  setStep: (value: CheckoutStep) => void
  setCustomerName: (value: string) => void
  setWhatsappNumber: (value: string) => void
  setEmail: (value: string) => void
  setBirthday: (value: string) => void
  setShowBirthdayField: (value: boolean) => void
  setBranch: (value: BranchId) => void
  handleFulfillmentChange: (value: 'delivery' | 'pickup' | 'expedition') => void
  setDeliveryDate: (value: string) => void
  setDeliveryTime: (value: string) => void
  setDeliveryAddress: (value: string) => void
  updateDeliveryDetails: (patch: Partial<DeliveryDetailsDraft>) => void
  setOrderNote: (value: string) => void
  setGreetingMessage: (value: string) => void
  setGreetingCardName: (value: string) => void
  setVoucherCode: (value: string) => void
  setVoucherMessage: (value: string | null) => void
  setPaymentMethod: (value: PaymentMethod) => void
  handleApplyVoucher: () => void
  handleApplySuggestedVoucher: (code: string) => void
  handleRemoveVoucher: () => void
  handleContinueFromDetails: () => void
  handleConfirmOrder: () => void
  handleClose: () => void
}

export const useCartDrawerController = (
  props: CartDrawerProps,
): CartDrawerViewModel => {
  const { open, onClose, lines, onOrderPlaced } = props
  const [step, setStep] = useState<CheckoutStep>('cart')
  const [customerName, setCustomerName] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [email, setEmail] = useState('')
  const [birthday, setBirthday] = useState('')
  const [showBirthdayField, setShowBirthdayField] = useState(false)
  const branches = useSettingsStore((state) => state.branches)
  const [branch, setBranch] = useState<BranchId>('')
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery')
  const [expedition, setExpedition] = useState(false)
  const [expeditionDraft, setExpeditionDraft] = useState<ExpeditionDraft>(EMPTY_EXPEDITION_DRAFT)
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([])
  const [expeditionQuote, setExpeditionQuote] = useState<ExpeditionQuote | null>(null)
  const [expeditionQuoteError, setExpeditionQuoteError] = useState<string | null>(null)
  const [expeditionQuoteLoading, setExpeditionQuoteLoading] = useState(false)
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryDetails, setDeliveryDetails] = useState<DeliveryDetailsDraft>(EMPTY_DELIVERY_DETAILS)
  const [orderNote, setOrderNote] = useState('')
  const [greetingMessage, setGreetingMessage] = useState('')
  const [greetingCardName, setGreetingCardName] = useState('')
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [voucherCode, setVoucherCode] = useState('')
  const [appliedVoucherCode, setAppliedVoucherCode] = useState<string | null>(null)
  const [voucherMessage, setVoucherMessage] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer')
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null)
  const [paymentChannel, setPaymentChannel] = useState<'bank_transfer' | 'qris'>('bank_transfer')
  const [branchQrisList, setBranchQrisList] = useState<BranchQris[]>([])
  const sharedData = useMemo(() => bootstrapSharedData(), [])
  const remoteCheckoutEnabled = sharedData.enabled
  const [remoteQuote, setRemoteQuote] = useState<StorefrontCheckoutQuoteWithAutoPromo | null>(null)
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState(() => generateId('checkout-attempt'))
  const [placedOrderTotals, setPlacedOrderTotals] = useState<{
    itemsTotalIdr: number
    deliveryFeeIdr: number
    discountIdr: number
    grandTotalIdr: number
  } | null>(null)

  const createOrder = useOrdersStore((state) => state.createOrder)
  const catalogProducts = useCatalogStore((state) => state.products)
  // Christmas / ready-stock products are kept at Kedamaian only.
  const cartReadyStock = useMemo(() => cartHasReadyStock(lines, catalogProducts), [catalogProducts, lines])
  const fixedSchedule = useMemo(() => cartFixedSchedule(lines, catalogProducts), [catalogProducts, lines])
  const activeBranches = useMemo(() => {
    const open = branches.filter((item) => item.isActive)
    if (fixedSchedule) return open.filter((item) => item.id === fixedSchedule.branchId)
    return checkoutBranchesForCart(open, cartReadyStock)
  }, [branches, cartReadyStock, fixedSchedule])
  const sizeGuideTemplates = useCatalogStore((state) => state.sizeGuideTemplates)
  const sizeGuideTargets = useCatalogStore((state) => state.sizeGuideTargets)
  const customers = useCustomerStore((state) => state.customers)
  const segmentRules = useCustomerStore((state) => state.segmentRules)
  const allOrders = useOrdersStore((state) => state.orders)
  const createOrUpdateCustomerFromStorefront = useCustomerStore(
    (state) => state.createOrUpdateCustomerFromStorefront,
  )
  const paymentMethodSettings = useSettingsStore((state) => state.paymentMethods)
  const paymentInstructions = useSettingsStore(
    (state) => state.paymentMethods.paymentInstructions,
  )
  const vouchers = useVoucherStore((state) => state.vouchers)

  useDismissableModal(open, onClose)

  const itemsTotalIdr = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPriceIdr * line.quantity, 0),
    [lines],
  )
  const itemCount = useMemo(
    () => lines.reduce((sum, line) => sum + line.quantity, 0),
    [lines],
  )
  const cartIssues = useMemo(
    () => getStorefrontCartIssues(lines, catalogProducts, sizeGuideTemplates, sizeGuideTargets),
    [catalogProducts, lines, sizeGuideTargets, sizeGuideTemplates],
  )

  // Meta Pixel: product codes (e.g. XMS-000002) identify cart contents.
  const pixelLines = (): MetaPixelLine[] => lines.map((line) => {
    const product = catalogProducts.find((item) => item.id === line.productId)
    return {
      id: product?.productId ?? line.productId,
      quantity: line.quantity,
      unitPriceIdr: line.unitPriceIdr,
      category: product?.category,
      occasionTags: product?.occasionTags,
      productType: product?.productType,
    }
  })
  const checkoutTrackedRef = useRef(false)
  useEffect(() => {
    if (step === 'cart' || step === 'summary') {
      if (step === 'summary') checkoutTrackedRef.current = false
      return
    }
    if (checkoutTrackedRef.current || lines.length === 0) return
    checkoutTrackedRef.current = true
    trackInitiateCheckout(pixelLines())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])
  const cartHasUnavailableItems = cartIssues.length > 0
  const cartIssueMessage = firstStorefrontCartIssueMessage(cartIssues)
  const expeditionAvailable = useMemo(
    () => cartShipsNationwide(lines, catalogProducts) && activeBranches.some((item) => item.id === EXPEDITION_BRANCH_ID),
    [activeBranches, catalogProducts, lines],
  )
  const selectedBranch = activeBranches.find((item) => item.id === branch) ?? null
  const bankAccounts = getCustomerVisiblePaymentAccounts(paymentMethodSettings, selectedBranch?.id)
  useEffect(() => {
    if (!sharedData.enabled) return
    let cancelled = false
    createBranchQrisRepository(sharedData.repositories.client).list()
      .then((items) => { if (!cancelled) setBranchQrisList(items.filter((item) => item.isActive)) })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [sharedData])
  const branchQris = branchQrisList.find((item) => item.branchId === selectedBranch?.id) ?? null
  // QRIS only when the selected branch has one; otherwise bank transfer.
  const effectivePaymentChannel: 'bank_transfer' | 'qris' = paymentChannel === 'qris' && branchQris ? 'qris' : 'bank_transfer'
  const availableTimeSlots = getStorefrontAvailableTimeSlots(selectedBranch, deliveryDate)
  const branchHoursLabel = deliveryDate ? describeBranchHoursForDate(selectedBranch, deliveryDate) : 'Select a date to see branch hours.'
  const isDateUnavailable = (date: Date) => isStorefrontDateUnavailable(selectedBranch, date)
  const deliveryTariffEnabled = fulfillment === 'delivery' && !expedition && sharedData.enabled && selectedBranch?.deliveryTariff?.enabled === true
  const deliveryFee = useDeliveryFee({
    enabled: deliveryTariffEnabled,
    branchId: branch,
    pin: deliveryDetails.pin,
    items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    measure: async (input) => sharedData.enabled
      ? sharedData.repositories.checkout.measureDeliveryDistance(input)
      : { error: 'DISTANCE_SERVICE_UNAVAILABLE' as const },
    quote: async (input) => sharedData.enabled
      ? sharedData.repositories.checkout.quoteDeliveryFee(input)
      : { tariffEnabled: false, feeIdr: 0 },
  })
  const tariffFeeIdr = deliveryTariffEnabled ? (deliveryFee.feeIdr ?? 0) : null
  const expeditionOption = expedition
    ? expeditionQuote?.options.find((option) => option.courier === expeditionDraft.courier) ?? null
    : null
  const deliveryFeeIdr = expedition
    ? (expeditionOption?.feeIdr ?? 0)
    : fulfillment === 'delivery' ? (tariffFeeIdr ?? selectedBranch?.deliveryFeeIdr ?? 15_000) : 0

  // Expedition: zones once, then a server quote whenever the zone or cart changes.
  useEffect(() => {
    if (!expedition || !sharedData.enabled || shippingZones.length > 0) return
    let cancelled = false
    createShippingRepository(sharedData.repositories.client).listZones()
      .then((zones) => { if (!cancelled) setShippingZones(zones) })
      .catch(() => { if (!cancelled) setExpeditionQuoteError('Shipping regions could not be loaded. Please try again.') })
    return () => { cancelled = true }
  }, [expedition, sharedData, shippingZones.length])

  const expeditionItemsKey = lines.map((line) => `${line.productId}:${line.quantity}`).join('|')
  useEffect(() => {
    if (!expedition || !sharedData.enabled || !expeditionDraft.zoneId) {
      setExpeditionQuote(null)
      return
    }
    let cancelled = false
    setExpeditionQuoteLoading(true)
    setExpeditionQuoteError(null)
    createShippingRepository(sharedData.repositories.client)
      .quote({ zoneId: expeditionDraft.zoneId, items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })) })
      .then((quote) => {
        if (cancelled) return
        setExpeditionQuote(quote)
        setExpeditionDraft((current) => (
          quote.options.some((option) => option.courier === current.courier)
            ? current
            : { ...current, courier: quote.options[0]?.courier ?? '' }
        ))
        if (quote.options.length === 0) setExpeditionQuoteError('No courier serves this region yet. Please contact us on WhatsApp.')
      })
      .catch(() => {
        if (cancelled) return
        setExpeditionQuote(null)
        setExpeditionQuoteError('The shipping fee could not be calculated. Please try again.')
      })
      .finally(() => { if (!cancelled) setExpeditionQuoteLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expedition, expeditionDraft.zoneId, expeditionItemsKey, sharedData])

  // A cart that no longer ships nationwide falls back to local delivery.
  useEffect(() => {
    if (expedition && !expeditionAvailable) setExpedition(false)
  }, [expedition, expeditionAvailable])

  // Christmas carts start on "Pengiriman (Seluruh Indonesia)" until the
  // customer picks another option.
  const fulfillmentChosenRef = useRef(false)
  useEffect(() => {
    if (expeditionAvailable && !expedition && !fulfillmentChosenRef.current) applyFulfillment('expedition')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expeditionAvailable])

  const updateExpeditionDraft = (patch: Partial<ExpeditionDraft>) =>
    setExpeditionDraft((current) => ({ ...current, ...patch }))
  const expeditionRecipient = {
    name: deliveryDetails.sendToOther ? deliveryDetails.recipientName : customerName,
    phone: deliveryDetails.sendToOther ? deliveryDetails.recipientPhone : whatsappNumber,
  }
  const expeditionError = () => validateExpeditionDraft({
    draft: expeditionDraft,
    address: deliveryAddress,
    recipientName: expeditionRecipient.name,
    recipientPhone: expeditionRecipient.phone,
  }) ?? (expeditionQuoteLoading ? 'Calculating the shipping fee. Please wait a moment.' : null)
    ?? (!expeditionOption ? (expeditionQuoteError ?? 'Please choose JNE or J&T.') : null)
  // Base checks (name, phone, branch, date, time) without the map pin.
  const validateDetails = () => expedition
    ? validateStorefrontCheckoutDetails({ customerName, whatsappNumber, fulfillment: 'pickup', deliveryAddress, deliveryDetails, date: deliveryDate, time: deliveryTime, branch: selectedBranch }) ?? expeditionError()
    : validateStorefrontCheckoutDetails({ customerName, whatsappNumber, fulfillment, deliveryAddress, deliveryDetails, date: deliveryDate, time: deliveryTime, branch: selectedBranch })
  const buildDeliveryDetails = () => expedition
    ? {
        expedition: toExpeditionInput({
          draft: expeditionDraft,
          address: deliveryAddress,
          recipientName: expeditionRecipient.name,
          recipientPhone: expeditionRecipient.phone,
        }),
      }
    : {
        ...toDeliveryDetailsInput(deliveryDetails, { name: customerName, whatsappNumber }),
        ...(deliveryTariffEnabled && deliveryFee.quoteId && deliveryFee.vehicle
          ? { vehicle: deliveryFee.vehicle, quoteId: deliveryFee.quoteId }
          : {}),
      }

  const matchedCustomer = useMemo<CustomerProfile | null>(() => {
    // Public Storefront must never expose CRM lookup by phone number. Existing
    // customer matching happens privately inside the checkout RPC.
    if (remoteCheckoutEnabled) return null
    const normalizedInput = normalizeWhatsappNumber(whatsappNumber)
    if (normalizedInput.length < 8) return null
    return findCustomerByWhatsapp(customers, whatsappNumber)
  }, [customers, remoteCheckoutEnabled, whatsappNumber])

  const matchedCustomerSegment = useMemo(() => {
    if (!matchedCustomer) return null
    return buildCustomerMetrics(
      getOrdersForCustomer(matchedCustomer, allOrders),
      segmentRules,
    ).segment
  }, [allOrders, matchedCustomer, segmentRules])

  useEffect(() => {
    if (remoteCheckoutEnabled || !matchedCustomer) return
    setCustomerName((current) => current.trim() || matchedCustomer.name)
    setEmail((current) => current.trim() || matchedCustomer.email || '')
    setBirthday((current) => current || matchedCustomer.birthday || '')
    setShowBirthdayField((current) => current || Boolean(matchedCustomer.birthday))
    if (matchedCustomer.preferredBranch && activeBranches.some((item) => item.id === matchedCustomer.preferredBranch)) {
      setBranch(matchedCustomer.preferredBranch)
    }
  }, [activeBranches, matchedCustomer, remoteCheckoutEnabled])

  useEffect(() => {
    if (!activeBranches.some((item) => item.id === branch)) {
      setBranch('')
      setDeliveryDate('')
      setDeliveryTime('')
    }
  }, [activeBranches, branch])

  useEffect(() => {
    if (deliveryTime && !availableTimeSlots.includes(deliveryTime)) setDeliveryTime('')
  }, [availableTimeSlots, deliveryTime])

  // Fixed-day campaign: branch and date are set for the customer, and the first
  // open slot of that day stands in for the time (the admin arranges the hour).
  useEffect(() => {
    if (!fixedSchedule) return
    if (branch !== fixedSchedule.branchId && activeBranches.some((item) => item.id === fixedSchedule.branchId)) setBranch(fixedSchedule.branchId)
    if (deliveryDate !== fixedSchedule.date) setDeliveryDate(fixedSchedule.date)
  }, [activeBranches, branch, deliveryDate, fixedSchedule])
  useEffect(() => {
    if (!fixedSchedule || deliveryDate !== fixedSchedule.date) return
    const first = availableTimeSlots[0] ?? ''
    if (deliveryTime !== first) setDeliveryTime(first)
  }, [availableTimeSlots, deliveryDate, deliveryTime, fixedSchedule])

  // A server quote is valid only for the exact customer/cart/branch/schedule/payment
  // inputs that produced it. Any change clears the quote and applied promo so stale
  // totals can never be shown or submitted.
  useEffect(() => {
    if (!remoteCheckoutEnabled) return
    setRemoteQuote(null)
    setAppliedVoucherCode(null)
    setVoucherMessage(null)
  }, [
    remoteCheckoutEnabled,
    customerName,
    whatsappNumber,
    email,
    birthday,
    branch,
    fulfillment,
    deliveryDate,
    deliveryTime,
    fixedSchedule,
    deliveryAddress,
    paymentMethod,
    lines,
  ])

  const eligibleVouchers = useMemo(
    () => remoteCheckoutEnabled ? [] : vouchers.filter(
      (voucher) => validateVoucherCode(voucher.code, vouchers, {
        orderSubtotalIdr: itemsTotalIdr,
        customer: matchedCustomer,
      }).ok,
    ),
    [itemsTotalIdr, matchedCustomer, remoteCheckoutEnabled, vouchers],
  )
  const voucherValidation = !remoteCheckoutEnabled && appliedVoucherCode
    ? validateVoucherCode(appliedVoucherCode, vouchers, {
        orderSubtotalIdr: itemsTotalIdr,
        customer: matchedCustomer,
      })
    : null
  const discountIdr = remoteCheckoutEnabled
    ? (remoteQuote?.discountIdr ?? 0)
    : voucherValidation?.ok && voucherValidation.discountIdr
      ? voucherValidation.discountIdr
      : 0

  const automaticPromoLabel = remoteQuote?.reviewRewardApplied
    ? `Review reward${remoteQuote.reviewRewardAmountOffIdr ? ` · Rp${remoteQuote.reviewRewardAmountOffIdr.toLocaleString('id-ID')} off` : remoteQuote.reviewRewardPercentOff ? ` · ${remoteQuote.reviewRewardPercentOff}% off` : ''}`
    : !appliedVoucherCode && remoteQuote?.promoAccepted && remoteQuote.promoCode
      ? `Voucher ${remoteQuote.promoCode}`
      : null

  const { grandTotalIdr } = calculateOrderTotal({
    itemsTotalIdr,
    discountIdr,
    deliveryFeeIdr,
  })

  const resetForm = () => {
    setStep('cart')
    setCustomerName('')
    setWhatsappNumber('')
    setEmail('')
    setBirthday('')
    setShowBirthdayField(false)
    setBranch('')
    setFulfillment('delivery')
    setExpedition(false)
    fulfillmentChosenRef.current = false
    setExpeditionDraft(EMPTY_EXPEDITION_DRAFT)
    setExpeditionQuote(null)
    setDeliveryDate('')
    setDeliveryTime('')
    setDeliveryAddress('')
    setDeliveryDetails(EMPTY_DELIVERY_DETAILS)
    setOrderNote('')
    setGreetingMessage('')
    setGreetingCardName('')
    setVoucherCode('')
    setAppliedVoucherCode(null)
    setVoucherMessage(null)
    setPaymentMethod('transfer')
    setPlacedOrderNumber(null)
    setPlacedOrderTotals(null)
    setRemoteQuote(null)
    setCheckoutIdempotencyKey(generateId('checkout-attempt'))
  }

  const handleFulfillmentChange = (value: 'delivery' | 'pickup' | 'expedition') => {
    fulfillmentChosenRef.current = true
    applyFulfillment(value)
  }

  function applyFulfillment(value: 'delivery' | 'pickup' | 'expedition') {
    if (value === 'expedition') {
      setExpedition(true)
      setFulfillment('delivery')
      setPaymentMethod('transfer')
      if (branch !== EXPEDITION_BRANCH_ID) {
        setBranch(EXPEDITION_BRANCH_ID)
        setDeliveryDate('')
        setDeliveryTime('')
      }
      return
    }
    setExpedition(false)
    setFulfillment(value)
    // Delivery orders must be paid by bank transfer (no cash-on-the-road
    // handling by couriers), so switching to delivery forces the payment
    // method and locks out "cash" until fulfillment changes back to pickup.
    if (value === 'delivery') {
      setPaymentMethod('transfer')
    }
  }

  const buildQuoteRequest = (promoCode?: string): CreateStorefrontOrderInput => ({
    idempotencyKey: checkoutIdempotencyKey,
    customer: { name: customerName.trim(), whatsappNumber: whatsappNumber.trim(), email: email.trim() || undefined, birthday: birthday.trim() || undefined },
    branchId: branch, fulfillment, scheduleDate: deliveryDate, scheduleTime: deliveryTime,
    items: lines.map((line) => {
      const product = catalogProducts.find((item) => item.id === line.productId)
      const activeVariants = product?.variants.filter((variant) => variant.status === 'active') ?? []
      const variantId = line.variantId ?? (activeVariants.length === 1 ? activeVariants[0]?.id : undefined) ?? ''
      return { productId: line.productId, variantId, quantity: line.quantity }
    }),
    deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
    orderNote: withFixedScheduleNote(fixedSchedule, orderNote), greetingMessage: greetingMessage.trim() || undefined,
    greetingCardName: greetingCardName.trim() || undefined, paymentMethod, paymentChannel: effectivePaymentChannel, promoCode,
  })

  const applyVoucherCode = async (code: string) => {
    if (cartHasUnavailableItems) {
      setVoucherMessage(cartIssueMessage ?? 'Please review unavailable cart items first.')
      return
    }
    if (remoteCheckoutEnabled && sharedData.enabled) {
      const error = validateDetails()
      if (error) { setVoucherMessage(`Complete checkout details first. ${error}`); return }
      try {
        const quote = await sharedData.repositories.checkout.quoteOrder(buildQuoteRequest(code.trim())) as StorefrontCheckoutQuoteWithAutoPromo
        setRemoteQuote(quote)
        if (quote.reviewRewardApplied) {
          setAppliedVoucherCode(null)
          setVoucherMessage(quote.reviewRewardAmountOffIdr || quote.reviewRewardPercentOff
            ? `Your automatic review reward (${quote.reviewRewardAmountOffIdr ? `Rp${quote.reviewRewardAmountOffIdr.toLocaleString('id-ID')}` : `${quote.reviewRewardPercentOff}%`} off) gives the best discount and stays applied.`
            : 'Your automatic review reward gives the best discount and stays applied.')
          return
        }
        if (!quote.promoAccepted) { setAppliedVoucherCode(null); setVoucherMessage(quote.promoMessage ?? 'This voucher code is not valid.'); return }
        setAppliedVoucherCode(quote.promoCode ?? code.trim().toUpperCase())
        setVoucherMessage(quote.promoMessage ?? 'Voucher applied.')
      } catch (error) {
        setAppliedVoucherCode(null)
        setVoucherMessage(error instanceof Error ? error.message : 'Unable to validate voucher.')
      }
      return
    }
    const result = validateVoucherCode(code, vouchers, { orderSubtotalIdr: itemsTotalIdr, customer: matchedCustomer })
    if (!result.ok || !result.voucher) { setAppliedVoucherCode(null); setVoucherMessage(result.reason ?? 'This voucher code is not valid.'); return }
    setAppliedVoucherCode(result.voucher.code)
    setVoucherMessage(`Voucher "${result.voucher.code}" applied — -${formatVoucherValue(result.voucher)} off.`)
  }

  const handleApplyVoucher = () => { void applyVoucherCode(voucherCode) }

  const handleApplySuggestedVoucher = (code: string) => {
    setVoucherCode(code)
    void applyVoucherCode(code)
  }

  const handleRemoveVoucher = () => {
    setAppliedVoucherCode(null)
    setVoucherCode('')
    setVoucherMessage(null)
    if (remoteCheckoutEnabled && sharedData.enabled) {
      void sharedData.repositories.checkout.quoteOrder(buildQuoteRequest())
        .then((quote) => setRemoteQuote(quote as StorefrontCheckoutQuoteWithAutoPromo))
        .catch(() => setRemoteQuote(null))
      return
    }
    setRemoteQuote(null)
  }

  const handleContinueFromDetails = async () => {
    if (cartHasUnavailableItems) {
      setDetailsError(cartIssueMessage ?? 'Please review unavailable cart items before checkout.')
      setStep('cart')
      return
    }
    const error = validateDetails()
    if (error) {
      setDetailsError(error)
      return
    }
    setDetailsError(null)

    if (remoteCheckoutEnabled && sharedData.enabled) {
      try {
        const quote = await sharedData.repositories.checkout.quoteOrder(buildQuoteRequest()) as StorefrontCheckoutQuoteWithAutoPromo
        setRemoteQuote(quote)
        setAppliedVoucherCode(null)
        setVoucherMessage(null)
      } catch (cause) {
        setDetailsError(cause instanceof Error ? cause.message : 'Unable to calculate your checkout total.')
        return
      }
    }

    setStep('review')
  }

  const handleConfirmOrder = async () => {
    if (cartHasUnavailableItems) {
      setDetailsError(cartIssueMessage ?? 'Please review unavailable cart items before checkout.')
      setStep('cart')
      return
    }
    const validationError = validateDetails()
    const distanceError = !expedition && deliveryTariffEnabled && deliveryFee.status !== 'ready'
      ? (deliveryFee.error === 'OUT_OF_RANGE'
        ? 'This address is outside our delivery range. Please contact the branch on WhatsApp.'
        : deliveryFee.status === 'loading'
          ? 'Calculating the delivery fee. Please wait a moment.'
          : 'We could not calculate the delivery fee. Please check the map pin and try again.')
      : null
    const paymentError = distanceError ?? (paymentMethod === 'transfer' && bankAccounts.length === 0
      ? 'Bank transfer is unavailable for this branch.'
      : null)
    if (lines.length === 0 || validationError || paymentError) {
      setDetailsError(validationError ?? paymentError)
      setStep('details')
      return
    }

    const checkoutRequest: CreateStorefrontOrderInput = {
      idempotencyKey: checkoutIdempotencyKey,
      customer: {
        name: customerName.trim(),
        whatsappNumber: whatsappNumber.trim(),
        email: email.trim() || undefined,
        birthday: birthday.trim() || undefined,
      },
      branchId: branch,
      fulfillment,
      scheduleDate: deliveryDate,
      scheduleTime: deliveryTime,
      items: lines.map((line) => {
        const product = catalogProducts.find((item) => item.id === line.productId)
        const activeVariants = product?.variants.filter((variant) => variant.status === 'active') ?? []
        const fallbackVariant = activeVariants.length === 1 ? activeVariants[0] : undefined
        const variantId = line.variantId ?? fallbackVariant?.id
        return { productId: line.productId, variantId: variantId ?? '', quantity: line.quantity }
      }),
      deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      deliveryDetails: fulfillment === 'delivery' ? buildDeliveryDetails() : undefined,
      orderNote: withFixedScheduleNote(fixedSchedule, orderNote),
      greetingMessage: greetingMessage.trim() || undefined,
      greetingCardName: greetingCardName.trim() || undefined,
      paymentMethod,
      paymentChannel: effectivePaymentChannel,
      promoCode: appliedVoucherCode ?? undefined,
    }

    const shared = sharedData
    if (shared.enabled) {
      try {
        const quote = await shared.repositories.checkout.quoteOrder(checkoutRequest) as StorefrontCheckoutQuoteWithAutoPromo
        if (appliedVoucherCode && !quote.promoAccepted && !quote.reviewRewardApplied) {
          setAppliedVoucherCode(null)
          setRemoteQuote(quote)
          setVoucherMessage(quote.promoMessage ?? 'The voucher is no longer valid.')
          setDetailsError(quote.promoMessage ?? 'The voucher is no longer valid.')
          setStep('details')
          return
        }
        if (quote.reviewRewardApplied) setAppliedVoucherCode(null)
        setRemoteQuote(quote)
        const order = await shared.repositories.checkout.createOrder(checkoutRequest)
        setPlacedOrderTotals({
          itemsTotalIdr: order.itemsSubtotalIdr,
          deliveryFeeIdr: order.deliveryFeeIdr,
          discountIdr: order.discountIdr,
          grandTotalIdr: order.totalIdr,
        })
        trackPurchase(order.orderNumber, pixelLines(), order.totalIdr)
        setPlacedOrderNumber(order.orderNumber)
        setDetailsError(null)
        onOrderPlaced(order.orderNumber)
        setStep('summary')
      } catch (error) {
        setDetailsError(
          error instanceof Error
            ? (/PRODUCT_OUT_OF_STOCK/.test(error.message)
                ? 'Some products in your cart are no longer in stock. Reduce the quantity or remove them, then try again.'
                : /READY_STOCK_BRANCH_ONLY/.test(error.message)
                  ? 'Christmas products are available from the Kedamaian branch only. Choose Kedamaian, then try again.'
                  : error.message)
            : 'We could not place your order. Please check your connection and try again.',
        )
      }
      return
    }

    let resolved
    try {
      resolved = resolveStorefrontOrderPricing({
        request: checkoutRequest,
        products: catalogProducts,
        branches,
        trustedDiscountIdr: discountIdr,
      })
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : 'The order could not be validated.')
      setStep('details')
      return
    }

    const intake = createOrUpdateCustomerFromStorefront({
      name: customerName.trim(),
      whatsappNumber: whatsappNumber.trim(),
      email: email.trim() || undefined,
      birthday: birthday.trim() || undefined,
      preferredBranch: branch,
      createdSource: 'storefront',
    })
    const savedCustomer = intake.customer

    const items: OrderLineItem[] = resolvedPricingToOrderLineItems(
      resolved,
      () => generateId('line'),
    )
    const productSummary =
      items.length === 1
        ? `${items[0].productNameSnapshot ?? items[0].productName ?? 'Product'} x${items[0].quantity}`
        : `${items[0].productNameSnapshot ?? items[0].productName ?? 'Product'} +${items.length - 1} more`

    const order = createOrder({
      branch,
      storefrontIdempotencyKey: checkoutIdempotencyKey,
      customerId: savedCustomer.id,
      customerSnapshot: buildOrderCustomerSnapshot(savedCustomer, {
        name: customerName,
        whatsappNumber,
        email: email || undefined,
        birthday: birthday || undefined,
        preferredBranch: branch,
      }),
      customerProfileSuggestions: intake.isNew ? undefined : intake.suggestions,
      customerName: customerName.trim() || savedCustomer.name,
      orderType: 'customer_created',
      fulfillmentType: fulfillment,
      depositAmount: 0,
      paymentStatus: 'unpaid',
      orderNote: withFixedScheduleNote(fixedSchedule, orderNote),
      totalIdr: resolved.totalIdr,
      itemsSubtotalIdr: resolved.itemsSubtotalIdr,
      discountIdr: resolved.discountIdr,
      deliveryFeeIdr: resolved.deliveryFeeIdr,
      paymentMethod,
      source: 'customer_app',
      items,
      productId: items.length === 1 ? items[0].productId : undefined,
      variantId: items.length === 1 ? items[0].variantId : undefined,
      productName: lines.length === 1 ? undefined : productSummary,
      scheduleDate: deliveryDate || undefined,
      scheduleTime: deliveryTime || undefined,
      scheduleLabel: fixedSchedule ? `${deliveryDate} · jam diatur admin` : deliveryTime ? `${deliveryDate} · ${deliveryTime}` : undefined,
      greetingMessage: greetingMessage.trim() || undefined,
      greetingCardName: greetingCardName.trim() || undefined,
      deliveryAddress:
        fulfillment === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      ...(fulfillment === 'delivery'
        ? (() => {
            const details = toDeliveryDetailsInput(deliveryDetails, { name: customerName, whatsappNumber })
            return {
              recipientName: details.recipientName || undefined,
              recipientPhone: details.recipientPhone || undefined,
              deliveryLatitude: details.latitude,
              deliveryLongitude: details.longitude,
              deliveryLandmark: details.landmark || undefined,
            }
          })()
        : {}),
      promoCode: appliedVoucherCode ?? undefined,
    })

    setPlacedOrderTotals({
      itemsTotalIdr: resolved.itemsSubtotalIdr,
      deliveryFeeIdr: resolved.deliveryFeeIdr,
      discountIdr: resolved.discountIdr,
      grandTotalIdr: resolved.totalIdr,
    })
    trackPurchase(order.orderNumber, pixelLines(), resolved.totalIdr)
    setPlacedOrderNumber(order.orderNumber)
    onOrderPlaced(order.orderNumber)
    setStep('summary')
  }

  const handleClose = () => {
    onClose()
    if (placedOrderNumber) {
      resetForm()
    }
  }

  return {
    ...props,
    step,
    customerName,
    whatsappNumber,
    email,
    birthday,
    showBirthdayField,
    branch,
    activeBranches,
    selectedBranch,
    availableTimeSlots,
    branchHoursLabel,
    isDateUnavailable,
    fulfillment,
    expedition,
    expeditionAvailable,
    expeditionDraft,
    updateExpeditionDraft,
    shippingZones,
    expeditionQuote,
    expeditionQuoteError,
    expeditionQuoteLoading,
    deliveryDate,
    deliveryTime,
    fixedSchedule,
    deliveryAddress,
    deliveryDetails,
    orderNote,
    greetingMessage,
    greetingCardName,
    matchedCustomer,
    matchedCustomerSegment,
    eligibleVouchers,
    detailsError,
    cartIssues,
    cartHasUnavailableItems,
    voucherCode,
    appliedVoucherCode,
    automaticPromoLabel,
    voucherMessage,
    paymentMethod,
    placedOrderNumber,
    bankAccounts,
    branchQris,
    paymentChannel: effectivePaymentChannel,
    setPaymentChannel,
    paymentInstructions,
    itemsTotalIdr: placedOrderTotals?.itemsTotalIdr ?? (remoteCheckoutEnabled ? remoteQuote?.itemsSubtotalIdr ?? itemsTotalIdr : itemsTotalIdr),
    itemCount,
    // Kirim ekspedisi: the courier fee from the zone quote, never the local distance tariff.
    deliveryFeeIdr: placedOrderTotals?.deliveryFeeIdr ?? (expedition ? deliveryFeeIdr : tariffFeeIdr ?? (remoteCheckoutEnabled ? remoteQuote?.deliveryFeeIdr ?? deliveryFeeIdr : deliveryFeeIdr)),
    deliveryTariffEnabled,
    deliveryFee,
    discountIdr: placedOrderTotals?.discountIdr ?? discountIdr,
    grandTotalIdr: placedOrderTotals?.grandTotalIdr ?? (expedition
      ? Math.max(0, (remoteQuote?.itemsSubtotalIdr ?? itemsTotalIdr) - (remoteQuote?.discountIdr ?? discountIdr) + deliveryFeeIdr)
      : tariffFeeIdr !== null
      ? Math.max(0, (remoteQuote?.itemsSubtotalIdr ?? itemsTotalIdr) - (remoteQuote?.discountIdr ?? discountIdr) + tariffFeeIdr)
      : remoteCheckoutEnabled ? remoteQuote?.totalIdr ?? grandTotalIdr : grandTotalIdr),
    setStep,
    setCustomerName,
    setWhatsappNumber,
    setEmail,
    setBirthday,
    setShowBirthdayField,
    setBranch: (value) => { setBranch(value); setDeliveryDate(''); setDeliveryTime(''); setDetailsError(null) },
    handleFulfillmentChange,
    setDeliveryDate: (value) => { setDeliveryDate(value); setDeliveryTime(''); setDetailsError(null) },
    setDeliveryTime,
    setDeliveryAddress,
    updateDeliveryDetails: (patch) => { setDeliveryDetails((current) => ({ ...current, ...patch })); setDetailsError(null) },
    setOrderNote,
    setGreetingMessage,
    setGreetingCardName,
    setVoucherCode,
    setVoucherMessage,
    setPaymentMethod,
    handleApplyVoucher,
    handleApplySuggestedVoucher,
    handleRemoveVoucher,
    handleContinueFromDetails,
    handleConfirmOrder,
    handleClose,
  }
}
