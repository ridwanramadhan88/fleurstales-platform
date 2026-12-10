import type {
  CreateInternalOrderInput,
  DeliveryDistanceResult,
  DeliveryFeeQuote,
  DeliveryFeeQuoteInput,
  CustomerBusinessMetric,
  CreateInternalOrderResult,
  SaveOrderDeliveryDetailsInput,
  SaveOrderDeliveryDetailsResult,
  SaveOrderShipmentInput,
  SaveOrderShipmentResult,
  CreateStorefrontOrderInput,
  CreateStorefrontOrderResult,
  StorefrontCheckoutQuoteResult,
  SharedBranch,
  SharedArrangementType,
  SharedArrangementTypesReplaceResult,
  SharedCatalogAdminState,
  SharedCatalogReplaceResult,
  SharedCustomer,
  SharedCustomerAddress,
  SharedOccasion,
  SharedOrder,
  SharedPaymentAccount,
  SharedProduct,
  SharedProductImage,
  SharedProductImageMetadataInput,
  SharedProductImagesReplaceResult,
  SharedSizeGuideLibraryReplaceResult,
  SharedSizeGuideTarget,
  SharedSizeGuideTemplate,
  SharedStoreProfile,
  SharedStoreAdminState,
  SharedStoreReplaceResult,
  SharedStoreSnapshot,
  SharedStaffAccessProfile,
} from './contracts'
import type { QrisPayment } from './qrisPayment'

export interface StaffAccessRepository {
  /** Current authenticated Supabase user mapped through staff_access_profiles. */
  getCurrentProfile(): Promise<SharedStaffAccessProfile | null>
  /** Owner-only in the future live backend; RLS remains authoritative. */
  listProfiles(): Promise<SharedStaffAccessProfile[]>
}

export interface CatalogReadRepository {
  listOccasions(options?: { includeInactive?: boolean }): Promise<SharedOccasion[]>
  listArrangementTypes(): Promise<SharedArrangementType[]>
  listProducts(options?: { includeInactive?: boolean; includeCosts?: boolean }): Promise<SharedProduct[]>
  getProduct(productId: string): Promise<SharedProduct | null>
  listSizeGuideTemplates(): Promise<SharedSizeGuideTemplate[]>
  listSizeGuideTargets(): Promise<SharedSizeGuideTarget[]>
}

export interface CatalogAdminRepository extends CatalogReadRepository {
  getAdminState(): Promise<SharedCatalogAdminState>
  replaceSnapshot(input: {
    baseRevision: number
    occasions: SharedOccasion[]
    products: SharedProduct[]
  }): Promise<SharedCatalogReplaceResult>
  replaceArrangementTypes(names: string[]): Promise<SharedArrangementTypesReplaceResult>
  saveProductNationalShipping(input: {
    productId: string
    shipsNationwide: boolean
    shippingWeightG: number
  }): Promise<{ productId: string; shipsNationwide: boolean; shippingWeightG: number }>
  setProductStock(input: {
    productId: string
    stockQty: number | null
  }): Promise<{ productId: string; stockQty: number | null }>
  replaceFlowerRecipes(input: {
    baseRevision: number
    products: SharedProduct[]
  }): Promise<{ recipeCount: number }>
  uploadProductImage(input: {
    productId: string
    image: SharedProductImageMetadataInput
    blob: Blob
  }): Promise<SharedProductImage>
  replaceProductImagesMetadata(input: {
    baseRevision: number
    productId: string
    images: SharedProductImageMetadataInput[]
  }): Promise<SharedProductImagesReplaceResult>
  removeProductImageObjects(paths: string[]): Promise<void>
  uploadSizeGuide(input: { template: SharedSizeGuideTemplate; blob: Blob }): Promise<SharedSizeGuideTemplate>
  replaceSizeGuideLibrary(input: {
    templates: SharedSizeGuideTemplate[]
    targets: SharedSizeGuideTarget[]
  }): Promise<SharedSizeGuideLibraryReplaceResult>
  removeSizeGuideObjects(paths: string[]): Promise<void>
}

export interface StoreReadRepository {
  getStoreProfile(): Promise<SharedStoreProfile | null>
  listBranches(options?: { includeInactive?: boolean }): Promise<SharedBranch[]>
  listPublicPaymentAccounts(options?: { branchId?: string; includeInactive?: boolean; includeHidden?: boolean }): Promise<SharedPaymentAccount[]>
  getPaymentInstructions(): Promise<string>
}

export interface StoreAdminRepository extends StoreReadRepository {
  getAdminState(): Promise<SharedStoreAdminState>
  replaceSnapshot(input: {
    baseRevision: number
    snapshot: SharedStoreSnapshot
  }): Promise<SharedStoreReplaceResult>
}

export interface CustomerAdminRepository {
  listCustomers(): Promise<SharedCustomer[]>
  listBusinessMetrics(customerId?: string): Promise<CustomerBusinessMetric[]>
  getCustomer(customerId: string): Promise<SharedCustomer | null>
  listCustomerAddresses(customerId: string): Promise<SharedCustomerAddress[]>
  findCustomerByWhatsapp(whatsappNumber: string): Promise<SharedCustomer | null>
  saveCustomer(customer: SharedCustomer, baseRevision?: number): Promise<SharedCustomer>
  deleteCustomer(customerId: string, baseRevision: number): Promise<void>
}

export interface OrdersReadRepository {
  listOrders(options?: { branchId?: string; customerId?: string }): Promise<SharedOrder[]>
  getOrder(orderId: string): Promise<SharedOrder | null>
}

export interface DeliveryQuoteRepository {
  /** Road distance from the branch to the pin (Google, via Edge Function). */
  measureDeliveryDistance(input: { branchId: string; latitude: number; longitude: number }): Promise<DeliveryDistanceResult>
  /** Fee for one vehicle, recomputed by the server from a measured quote. */
  quoteDeliveryFee(input: DeliveryFeeQuoteInput): Promise<DeliveryFeeQuote>
}

export interface OrdersAdminRepository extends OrdersReadRepository, DeliveryQuoteRepository {
  quoteInternalOrder(input: CreateInternalOrderInput): Promise<StorefrontCheckoutQuoteResult>
  createInternalOrder(input: CreateInternalOrderInput): Promise<CreateInternalOrderResult>
  /** Amount-embedded QRIS for an unpaid QRIS order (Owner, Admin, Finance); null otherwise. */
  getOrderQrisPayment(orderId: string): Promise<QrisPayment | null>
  /** Admin sent the customer the updated QR: clears "QR diperbarui". */
  markOrderQrisSent(orderId: string): Promise<{ orderId: string; revision: number; qrisAmountShown: number }>
  saveOrderDeliveryDetails(
    orderId: string,
    expectedRevision: number,
    details: SaveOrderDeliveryDetailsInput,
  ): Promise<SaveOrderDeliveryDetailsResult>
  saveOrderShipment(
    orderId: string,
    expectedRevision: number,
    shipment: SaveOrderShipmentInput,
  ): Promise<SaveOrderShipmentResult>
}

export interface StorefrontCheckoutRepository extends DeliveryQuoteRepository {
  quoteOrder(input: CreateStorefrontOrderInput): Promise<StorefrontCheckoutQuoteResult>
  createOrder(input: CreateStorefrontOrderInput): Promise<CreateStorefrontOrderResult>
}
