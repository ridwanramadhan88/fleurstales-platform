import type {
  CatalogMaterial,
  CatalogOrderType,
  CatalogVariantStatus,
  CustomerCreatedSource,
  FinanceVerificationStatus,
  Json,
  OrderFulfillment,
  OrderPaymentEventType,
  OrderSource,
  OrderStatus,
  PaymentAccountType,
  PaymentMethod,
  PaymentStatus,
  PricingType,
  StaffRole,
} from './databaseTypes'

export interface SharedOccasion {
  id: string
  name: string
  prefix: string
  sortOrder: number
  isActive: boolean
}

export interface SharedArrangementType {
  name: string
  sortOrder: number
}

export interface SharedArrangementTypesReplaceResult {
  count: number
}

export interface SharedFlowerRecipeItem {
  id: string
  flowerName: string
  quantity: number
  unit: 'stem' | 'bunch'
  sortOrder: number
}

export interface SharedProductVariant {
  id: string
  productId: string
  sku: string
  /** Stable Size Template child identity. Null/omitted only for historical legacy rows. */
  sizeOptionId?: string
  size: string
  priceIdr: number
  status: CatalogVariantStatus
  sortOrder: number
  /** Only present in authenticated Finance/Owner reads. Never part of the public catalog contract. */
  costIdr?: number | null
  /** Variant-owned flower recipe. Public for active Storefront variants; snapshotted into orders at purchase time. */
  flowerRecipe?: SharedFlowerRecipeItem[]
}

export interface SharedProductImage {
  id: string
  productId: string
  storagePath: string
  publicUrl: string
  altText?: string
  sortOrder: number
  isPrimary: boolean
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  byteSize?: number
  width?: number
  height?: number
}

export interface SharedProductImageMetadataInput {
  id: string
  storagePath: string
  altText?: string
  sortOrder: number
  isPrimary: boolean
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  byteSize?: number
  width?: number
  height?: number
}

export interface SharedProductImagesReplaceResult {
  revision: number
  productId: string
  imageCount: number
}

export interface SharedSizeGuideTemplate {
  id: string
  name: string
  storagePath: string
  publicUrl: string
  mimeType: 'image/jpeg'
  byteSize: number
  width: 800
  height: 800
  createdAt?: string
  updatedAt?: string
}

export type SharedSizeGuideTarget =
  | { id: string; templateId: string; scope: 'product_type'; productType: string }
  | { id: string; templateId: string; scope: 'product'; productId: string }

export interface SharedSizeGuideLibraryReplaceResult {
  templateCount: number
  targetCount: number
}

export interface SharedProduct {
  id: string
  productCode: string
  primaryOccasionId?: string
  occasionIds: string[]
  material: CatalogMaterial
  name: string
  description?: string
  productType?: string
  /** Size chart chosen in the product editor; validated by replace_catalog_snapshot. */
  sizeTemplateId?: string
  collectionSeries?: string
  pricingType?: PricingType
  orderType?: CatalogOrderType
  isFeatured: boolean
  isActive: boolean
  /** Must be delivered by car (Owner decision 8, 8 Nov 2026). */
  requiresCar?: boolean
  /** May be sent across Indonesia by expedition (never fresh flowers). */
  shipsNationwide?: boolean
  /** Chargeable expedition weight per unit, grams (default 1000). */
  shippingWeightG?: number
  /** Ready stock; null/undefined = unlimited. */
  stockQty?: number | null
  promoLabel?: string
  originalPriceIdr?: number
  isCustomizable: boolean
  sortOrder: number
  variants: SharedProductVariant[]
  images: SharedProductImage[]
}

export interface SharedCatalogAdminState {
  revision: number
  deletedProductCodes: string[]
}

export interface SharedCatalogReplaceResult {
  revision: number
  productCount: number
  occasionCount: number
}

export interface SharedStoreProfile {
  id: 'primary'
  storeName: string
  legalName?: string
  logoUrl?: string
  phone: string
  whatsapp: string
  email: string
  address: string
  currency: 'IDR'
  timezone: 'Asia/Jakarta'
}

export interface BranchDayHours {
  isOpen: boolean
  opensAt?: string
  closesAt?: string
  /** Pickup & delivery window (optional; falls back to opensAt/closesAt). */
  fulfillmentStartsAt?: string
  fulfillmentEndsAt?: string
}

export type BranchOpeningHours = Record<string, BranchDayHours>

export interface DeliveryVehicleTariff {
  baseIdr: number
  includedKm: number
  perKmIdr: number
}

/** Distance-based delivery fee (Owner decisions 1, 7, 9, 8 Nov 2026). */
export interface DeliveryTariff {
  enabled: boolean
  motor: DeliveryVehicleTariff
  car: DeliveryVehicleTariff
  maxKm: number
  /** Above this total quantity the order goes by car. null = no limit. */
  motorMaxItems: number | null
}

export type DeliveryVehicle = 'motor' | 'car'

export interface DeliveryFeeQuote {
  tariffEnabled: boolean
  feeIdr: number
  vehicle?: DeliveryVehicle
  forcedCar?: boolean
  forcedReason?: 'product' | 'quantity' | null
  distanceKm?: number
  maxDistanceKm?: number
  motorMaxItems?: number | null
}

export interface DeliveryDistanceResult {
  quoteId?: string
  distanceKm?: number
  maxDistanceKm?: number
  error?: 'DELIVERY_OUT_OF_RANGE' | 'DISTANCE_SERVICE_UNAVAILABLE' | 'NO_ROUTE' | 'BRANCH_LOCATION_MISSING' | 'BRANCH_UNAVAILABLE' | 'INVALID_REQUEST'
}

export interface DeliveryFeeQuoteInput {
  branchId: string
  quoteId?: string
  vehicle?: DeliveryVehicle
  items: Array<{ productId?: string; quantity: number }>
  latitude?: number
  longitude?: number
}

export interface SharedBranch {
  id: string
  name: string
  code: string
  address: string
  phone: string
  isActive: boolean
  isDefault: boolean
  sortOrder: number
  deliveryFeeIdr: number
  openingHours: BranchOpeningHours
  latitude?: number
  longitude?: number
  deliveryTariff?: DeliveryTariff
  /** Finance account the real Gojek cost is paid from (D3). */
  courierPaymentAccountId?: string
}

export interface SharedPaymentAccount {
  id: string
  bankName: string
  accountNumber: string
  accountHolder: string
  type: PaymentAccountType
  isActive: boolean
  isDefault: boolean
  displayOrder: number
  isCustomerVisible: boolean
  branchIds: string[]
}

export interface SharedStoreSnapshot {
  profile: SharedStoreProfile
  branches: SharedBranch[]
  paymentAccounts: SharedPaymentAccount[]
  paymentInstructions: string
}

export interface SharedStoreAdminState {
  revision: number
  updatedAt?: string
}

export interface SharedStoreReplaceResult {
  revision: number
  branchCount: number
  paymentAccountCount: number
}

export interface SharedCustomer {
  id: string
  revision: number
  name: string
  whatsappNumber: string
  normalizedWhatsappNumber: string
  email?: string
  birthday?: string
  preferredBranchId?: string
  tags: string[]
  notes?: string
  promoCode?: string
  createdSource: CustomerCreatedSource
  lastOrderAt?: string
  createdAt: string
  updatedAt: string
}

export interface SharedCustomerIntakeInput {
  name: string
  whatsappNumber: string
  email?: string
  birthday?: string
  preferredBranchId?: string
}

export interface SharedCustomerProfileSuggestions {
  birthday?: string
  email?: string
  preferredBranchId?: string
}

export interface SharedCustomerIntakeResult {
  customer: SharedCustomer
  isNew: boolean
  suggestions: SharedCustomerProfileSuggestions
}

export interface SharedCustomerAddress {
  id: string
  customerId: string
  label?: string
  recipientName?: string
  whatsappNumber?: string
  address: string
  city?: string
  postalCode?: string
  deliveryNotes?: string
  isDefault: boolean
}

export interface SharedOrderItem {
  id: string
  orderId: string
  productId?: string
  variantId?: string
  productCodeSnapshot?: string
  productNameSnapshot: string
  variantSkuSnapshot?: string
  variantSizeSnapshot?: string
  quantity: number
  unitPriceIdr: number
  flowerRecipeSnapshot?: Array<{ flowerName: string; quantity: number; unit: 'stem' | 'bunch' }>
}

export interface SharedOrderPaymentEvent {
  id: string
  type: OrderPaymentEventType
  amountIdr: number
  previousPaidAmountIdr: number
  resultingPaidAmountIdr: number
  resultingStatus: PaymentStatus
  method?: PaymentMethod
  reference?: string
  proofId?: string
  note?: string
  actorId?: string
  actorName: string
  occurredAt: string
  idempotencyKey: string
  ledgerTransactionId?: string
}

export interface SharedOrder {
  id: string
  orderNumber: string
  revision: number
  storefrontIdempotencyKey?: string
  customerId?: string
  customerNameSnapshot: string
  customerWhatsappSnapshot?: string
  customerEmailSnapshot?: string
  customerProfileSuggestions?: SharedCustomerProfileSuggestions
  source: OrderSource
  fulfillment: OrderFulfillment
  status: OrderStatus
  branchId: string
  totalIdr: number
  itemsSubtotalIdr: number
  discountIdr: number
  deliveryFeeIdr: number
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethod
  /** Set when a storefront transfer was paid through the branch QRIS. */
  paymentChannel?: 'qris'
  /** QRIS amount last handed to the customer (flags "QR diperbarui"). */
  qrisAmountShown?: number
  /** QRIS unique-code discount applied at payment confirmation (part of discountIdr). */
  qrisUniqueDiscountIdr?: number
  paidAmountIdr: number
  paymentHistory?: SharedOrderPaymentEvent[]
  refundAmountIdr?: number
  refundReason?: string
  refundInitiatedBy?: string
  refundInitiatedAt?: string
  refundCompletedBy?: string
  refundCompletedAt?: string
  refundCancelledBy?: string
  refundCancelledAt?: string
  refundCancellationReason?: string
  scheduleLabel?: string
  scheduleDate?: string
  scheduleTime?: string
  requestedPickupDate?: string
  requestedPickupTime?: string
  actualPickedUpAt?: string
  finishPhotoUrl?: string
  finishPhotoUploadedBy?: string
  finishPhotoUploadedAt?: string
  paymentProofUrl?: string
  orderNote?: string
  greetingMessage?: string
  greetingCardName?: string
  deliveryAddress?: string
  deliveryInstructions?: string
  /** Who receives a delivery (may differ from the customer). */
  recipientName?: string
  recipientPhone?: string
  /** Map pin of the delivery address. */
  deliveryLatitude?: number
  deliveryLongitude?: number
  /** Landmark / house detail for the courier. */
  deliveryLandmark?: string
  deliveryVehicle?: DeliveryVehicle
  deliveryDistanceKm?: number
  /** How the order is sent (D3). */
  deliveryProvider?: DeliveryProvider
  /** Internal courier, plain text until courier accounts exist. */
  deliveryCourierName?: string
  /** Real courier cost (Gojek), booked as a Finance expense. */
  deliveryActualCostIdr?: number
  /** Gojek tracking link shown to the customer while on the way. */
  deliveryTrackingUrl?: string
  /** 'expedition' = Kirim ekspedisi (JNE/J&T) from the Kedamaian branch. */
  deliveryMethod?: 'local' | 'expedition'
  /** Every item is ready stock (e.g. Christmas): no florist steps. */
  readyStock?: boolean
  shippingZoneId?: string
  shippingCourier?: 'jne_reg' | 'jnt_ez'
  shippingCity?: string
  shippingDistrict?: string
  shippingPostalCode?: string
  shippingWeightG?: number
  shippingEtd?: string
  /** Courier resi, shown to the customer once the parcel is on its way. */
  shippingTrackingNumber?: string
  deliveryShippedAt?: string
  /** Courier account (staff employee id) assigned to deliver this order. */
  deliveryCourierEmployeeId?: string
  /** Private proof-of-delivery photo path. Internal only; never shown to customers. */
  deliveryProofPhotoPath?: string
  deliveryProofUploadedAt?: string
  promoCode?: string
  floristDisplayName?: string
  floristAssignedEmployeeId?: string
  floristAssignedAt?: string
  floristAssignedForDate?: string
  floristAssignedForTime?: string
  floristAssignedByEmployeeId?: string
  floristAssignedByName?: string
  floristScheduleOverride?: boolean
  floristScheduleOverrideReason?: string
  floristScheduledBranchId?: string
  floristAssignedBranchId?: string
  floristScheduledShiftStart?: string
  floristScheduledShiftEnd?: string
  processingStartedAt?: string
  adminHandledEmployeeId?: string
  adminHandledByName?: string
  completedAt?: string
  financeReferenceCode?: string
  financeVerified?: boolean
  financeVerifiedBy?: string
  financeVerifiedAt?: string
  financeVerificationStatus?: FinanceVerificationStatus
  financeVerificationNote?: string
  financeVerificationActor?: string
  financeVerificationAt?: string
  financeResubmittedBy?: string
  financeResubmittedAt?: string
  financeResubmissionNote?: string
  financeSubmissionRevision?: number
  cancellationReason?: string
  cancelledBy?: string
  cancelledAt?: string
  pendingChangeRequest?: Json
  editUnlocked?: boolean
  createdAt: string
  updatedAt: string
  items: SharedOrderItem[]
}

export interface StorefrontCheckoutCustomerInput {
  name: string
  whatsappNumber: string
  email?: string
  birthday?: string
}

export interface StorefrontCheckoutItemInput {
  productId: string
  variantId: string
  quantity: number
}

/** Recipient, map pin and landmark of a delivery order. */
export interface DeliveryDetailsInput {
  recipientName?: string
  recipientPhone?: string
  latitude?: number
  longitude?: number
  landmark?: string
  /** Chosen vehicle and the distance quote it was priced from. */
  vehicle?: DeliveryVehicle
  quoteId?: string
  /** Kirim ekspedisi (JNE/J&T) from the national-shipping branch; replaces pin and vehicle. */
  expedition?: ExpeditionDetailsInput
}

export type ExpeditionCourier = 'jne_reg' | 'jnt_ez'

export interface ExpeditionDetailsInput {
  zoneId: string
  courier: ExpeditionCourier
  recipientName: string
  recipientPhone: string
  city: string
  district: string
  postalCode: string
  address: string
}

export interface ShippingZone {
  id: string
  name: string
  sortOrder: number
  jneRegIdr: number | null
  jntEzIdr: number | null
  etdLabel: string
}

export interface ExpeditionQuoteOption {
  courier: ExpeditionCourier
  label: string
  ratePerKgIdr: number
  feeIdr: number
  etd: string
}

/** What the website sells (Owner toggles). Products are never changed by these. */
export interface StorefrontCatalogSettings {
  sellRegular: boolean
  sellSeasonal: boolean
  /** Occasions whose products are seasonal (e.g. Christmas). */
  seasonalOccasionIds: string[]
  hiddenOccasionIds: string[]
  hiddenArrangementTypes: string[]
}

export const DEFAULT_STOREFRONT_CATALOG_SETTINGS: StorefrontCatalogSettings = {
  sellRegular: true,
  sellSeasonal: true,
  seasonalOccasionIds: [],
  hiddenOccasionIds: [],
  hiddenArrangementTypes: [],
}

export interface ExpeditionQuote {
  zoneId: string
  zoneName: string
  weightG: number
  chargeableKg: number
  options: ExpeditionQuoteOption[]
}

export interface CreateStorefrontOrderInput {
  idempotencyKey: string
  customer: StorefrontCheckoutCustomerInput
  branchId: string
  fulfillment: OrderFulfillment
  scheduleDate: string
  scheduleTime: string
  items: StorefrontCheckoutItemInput[]
  deliveryAddress?: string
  deliveryInstructions?: string
  deliveryDetails?: DeliveryDetailsInput
  orderNote?: string
  greetingMessage?: string
  greetingCardName?: string
  paymentMethod?: PaymentMethod
  /** Storefront transfer channel: bank account (default) or the branch QRIS. */
  paymentChannel?: 'bank_transfer' | 'qris'
  /** Stored as an order snapshot. Discount remains server/internal-domain derived. */
  promoCode?: string
}

export interface StorefrontCheckoutQuoteResult {
  itemsSubtotalIdr: number
  deliveryFeeIdr: number
  discountIdr: number
  totalIdr: number
  promoCode?: string
  promoAccepted: boolean
  promoMessage?: string
}

export interface CreateInternalOrderItemInput {
  mode: 'catalog' | 'custom'
  productId?: string
  variantId?: string
  productName: string
  quantity: number
  unitPriceIdr?: number
}

export interface CreateInternalOrderInput {
  idempotencyKey: string
  customer: {
    id?: string
    name: string
    whatsappNumber: string
    email?: string
    birthday?: string
    acceptedProfileUpdates?: {
      email?: string
      birthday?: string
      preferredBranchId?: string
    }
  }
  branchId: string
  source: 'whatsapp' | 'walk_in'
  fulfillment: 'delivery' | 'pickup'
  scheduleDate: string
  scheduleTime: string
  items: CreateInternalOrderItemInput[]
  deliveryAddress?: string
  deliveryInstructions?: string
  deliveryDetails?: DeliveryDetailsInput
  orderNote?: string
  greetingMessage?: string
  greetingCardName?: string
  paymentMethod?: 'cash' | 'transfer'
  /** 'qris' = paid by the branch's amount-embedded QRIS (recorded as a transfer). */
  paymentChannel?: 'qris'
  paymentStatus: 'unpaid' | 'partial' | 'paid'
  depositAmountIdr: number
  promoCode?: string
  expectedQuote?: {
    itemsSubtotalIdr: number
    deliveryFeeIdr: number
    discountIdr: number
    totalIdr: number
    promoAccepted: boolean
  }
}

export interface CreateInternalOrderResult {
  orderId: string
  orderNumber: string
  customerId: string
  itemsSubtotalIdr: number
  deliveryFeeIdr: number
  discountIdr: number
  totalIdr: number
  paidAmountIdr: number
  deduplicated: boolean
}

export type DeliveryProvider = 'gojek' | 'internal' | 'expedition'

export interface SaveOrderShipmentInput {
  provider: DeliveryProvider
  /** Internal only: courier account (staff employee id). Wins over `courierName`. */
  courierEmployeeId?: string
  /** Gojek only: the real cost in IDR. */
  actualCostIdr?: number
  /** Gojek only: https tracking link. */
  trackingUrl?: string
  /** Internal courier: plain text name. */
  courierName?: string
  /** Expedition only: resi (required) and courier (defaults to the customer's choice). */
  trackingNumber?: string
  courier?: 'jne_reg' | 'jnt_ez'
}

export interface SaveOrderShipmentResult {
  orderId: string
  revision: number
  deliveryProvider?: DeliveryProvider | null
  deliveryCourierName?: string | null
  deliveryCourierEmployeeId?: string | null
  deliveryActualCostIdr?: number | null
  deliveryTrackingUrl?: string | null
  shippingCourier?: 'jne_reg' | 'jnt_ez' | null
  shippingTrackingNumber?: string | null
  /** False when the cost could not be booked (e.g. no courier account yet). */
  financeRecorded: boolean
  financeReason?: string | null
}

export interface SaveOrderDeliveryDetailsInput extends DeliveryDetailsInput {
  address?: string
}

export interface SaveOrderDeliveryDetailsResult {
  orderId: string
  revision: number
  deliveryAddress?: string | null
  recipientName?: string | null
  recipientPhone?: string | null
  deliveryLandmark?: string | null
  deliveryLatitude?: number | null
  deliveryLongitude?: number | null
}

export interface CreateStorefrontOrderResult {
  orderId: string
  orderNumber: string
  /** Present for real Supabase checkout results; local simulation may omit it. */
  publicTrackingId?: string
  customerId: string
  itemsSubtotalIdr: number
  deliveryFeeIdr: number
  discountIdr: number
  totalIdr: number
  deduplicated: boolean
}


export interface CustomerBusinessMetric {
  customerId: string
  lifetimeSpendIdr: number
  orderCount: number
  segment: 'new' | 'regular' | 'vip'
}

export interface SharedStaffAccessProfile {
  userId: string
  employeeId?: string
  displayName: string
  role: StaffRole
  username?: string
  email?: string
  branchId?: string
  isActive: boolean
}
