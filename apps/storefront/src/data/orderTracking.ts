import { bootstrapSharedData } from './shared/bootstrap'
import type { Json, OrderFulfillment, OrderStatus, PaymentMethod, PaymentStatus } from './shared/databaseTypes'
import { normalizeOrderNumberInput } from '../domain/orderNumberInput'
import type { QrisPayment } from './shared/qrisPayment'

export interface PublicOrderTrackingItem {
  name: string
  variant?: string | null
  quantity: number
  unitPriceIdr: number
}

export interface PublicPaymentAccountSnapshot {
  accountId: string
  bankName: string
  accountNumber: string
  accountHolder: string
  type?: string
  /** 'qris' when the customer chose the branch QRIS (paid into accountId). */
  channel?: 'qris'
  qrisImagePath?: string
}

export interface PublicReviewQuestion {
  id: string
  question: string
  displayOrder: number
}

export interface PublicReviewProfile {
  domicile?: string | null
  ageRange?: 'under_18' | '18_24' | '25_34' | '35_plus' | null
  gender?: 'male' | 'female' | null
  occupation?: string | null
  acquisitionSource?: string | null
  promoPreferences?: string[]
}

export interface PublicReviewProfileInput extends PublicReviewProfile {
  name?: string
  email?: string
  birthday?: string
}

export interface PublicSubmittedReview {
  note?: string | null
  submittedAt: string
  surveyData?: Record<string, unknown> | null
  answers: Array<{
    questionId: string
    question: string
    score: number
  }>
}

export interface PublicReviewReward {
  /** null for Rupiah rewards (see amountOffIdr). */
  percentOff: number | null
  /** Fixed Rupiah reward (Owner setting, e.g. 20.000). */
  amountOffIdr?: number | null
  minOrderIdr: number
  status: 'available' | 'redeemed'
  issuedAt: string
  redeemedAt?: string | null
}

export interface PublicOrderTrackingDetails {
  orderNumber: string
  status: OrderStatus
  fulfillment: OrderFulfillment
  branchId: string
  branchName?: string | null
  branchAddress?: string | null
  customerName: string
  customerWhatsapp?: string | null
  customerEmail?: string | null
  customerBirthday?: string | null
  customerProfile?: PublicReviewProfile | null
  contactWhatsapp?: string | null
  deliveryAddress?: string | null
  deliveryInstructions?: string | null
  recipientName?: string | null
  recipientPhone?: string | null
  deliveryLandmark?: string | null
  /** Gojek link, only while the order is on the way. */
  deliveryTrackingUrl?: string | null
  deliveryProvider?: 'gojek' | 'internal' | 'expedition' | null
  /** Kirim ekspedisi (JNE/J&T). */
  deliveryMethod?: 'local' | 'expedition' | null
  /** Every item is ready stock (Christmas): no florist steps. */
  readyStock?: boolean | null
  shippingCourier?: 'jne_reg' | 'jnt_ez' | null
  shippingEtd?: string | null
  /** Resi, only once the parcel is on its way. */
  shippingTrackingNumber?: string | null
  deliveryLatitude?: number | null
  deliveryLongitude?: number | null
  scheduleDate?: string | null
  scheduleTime?: string | null
  requestedPickupDate?: string | null
  requestedPickupTime?: string | null
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethod | null
  paymentAccountSnapshot?: PublicPaymentAccountSnapshot | null
  /** Amount-embedded QRIS for an unpaid QRIS order; null otherwise. */
  qrisPayment?: QrisPayment | null
  itemsSubtotalIdr: number
  deliveryFeeIdr: number
  discountIdr: number
  totalIdr: number
  cancellationReason?: string | null
  finishPhotoUrl?: string | null
  reviewSubmitted?: boolean
  reviewQuestions?: PublicReviewQuestion[]
  review?: PublicSubmittedReview | null
  reviewReward?: PublicReviewReward | null
  items: PublicOrderTrackingItem[]
}

export interface PublicOrderStatusSummary {
  orderNumber: string
  status: OrderStatus
  fulfillment: OrderFulfillment
  branchName?: string | null
  scheduleDate?: string | null
  scheduleTime?: string | null
  requestedPickupDate?: string | null
  requestedPickupTime?: string | null
}

export interface TrackingAccessResult {
  orderNumber: string
  publicTrackingId: string
}

export interface SubmitReviewResult {
  reviewSubmitted: true
  reviewId: string
  reward?: {
    id: string
    percentOff: number | null
    amountOffIdr?: number | null
    minOrderIdr: number
    status: 'available'
  } | null
}

const trackingDetailsCache = new Map<string, PublicOrderTrackingDetails>()
const reviewSyncFallbackIds = new Set<string>()

const getPublicClient = () => {
  const shared = bootstrapSharedData()
  if (!shared.enabled) throw new Error('Order tracking is unavailable right now.')
  return shared.repositories.client
}

const getCommittedReviewFallback = (trackingId: string): PublicOrderTrackingDetails | null => {
  if (!reviewSyncFallbackIds.has(trackingId)) return null
  const cached = trackingDetailsCache.get(trackingId)
  return cached?.reviewSubmitted ? cached : null
}

export const getPublicOrderTracking = async (trackingId: string): Promise<PublicOrderTrackingDetails | null> => {
  try {
    const result = await getPublicClient().rpc<PublicOrderTrackingDetails | null>('get_order_public_status', {
      p_tracking_id: trackingId,
    })
    const fallback = getCommittedReviewFallback(trackingId)
    if (fallback && !result?.reviewSubmitted) return fallback
    if (result) {
      trackingDetailsCache.set(trackingId, result)
      reviewSyncFallbackIds.delete(trackingId)
    }
    return result
  } catch (cause) {
    const fallback = getCommittedReviewFallback(trackingId)
    if (fallback) return fallback
    throw cause
  }
}

export const searchPublicOrderStatus = async (orderNumber: string): Promise<PublicOrderStatusSummary | null> =>
  getPublicClient().rpc<PublicOrderStatusSummary | null>('search_order_public_status', {
    p_order_number: normalizeOrderNumberInput(orderNumber),
  })

export const verifyPublicOrderTrackingAccess = async (
  orderNumber: string,
  whatsappNumber: string,
): Promise<TrackingAccessResult | null> =>
  getPublicClient().rpc<TrackingAccessResult | null>('verify_order_tracking_access', {
    p_order_number: normalizeOrderNumberInput(orderNumber),
    p_whatsapp_number: whatsappNumber.trim(),
  })

export const submitPublicOrderReview = async (
  trackingId: string,
  answers: Array<{ questionId: string; score: number }>,
  note?: string,
  profile: PublicReviewProfileInput = {},
): Promise<SubmitReviewResult> => {
  const result = await getPublicClient().rpc<SubmitReviewResult>('submit_order_review', {
    p_tracking_id: trackingId,
    p_answers: answers,
    p_note: note?.trim() || null,
    p_profile: profile as unknown as Json,
  })

  const cached = trackingDetailsCache.get(trackingId)
  if (cached) {
    const submittedAt = new Date().toISOString()
    const questionById = new Map((cached.reviewQuestions ?? []).map((question) => [question.id, question.question]))
    trackingDetailsCache.set(trackingId, {
      ...cached,
      reviewSubmitted: true,
      reviewQuestions: [],
      review: {
        note: note?.trim() || null,
        submittedAt,
        answers: answers.map((answer) => ({
          ...answer,
          question: questionById.get(answer.questionId) ?? answer.questionId,
        })),
      },
      reviewReward: result.reward
        ? {
            percentOff: result.reward.percentOff,
            amountOffIdr: result.reward.amountOffIdr ?? null,
            minOrderIdr: result.reward.minOrderIdr,
            status: result.reward.status,
            issuedAt: submittedAt,
          }
        : cached.reviewReward,
    })
    reviewSyncFallbackIds.add(trackingId)
  }

  return result
}

/** "Rp20.000" for Rupiah rewards, "10%" for percent rewards. */
export const formatReviewRewardValue = (reward: Pick<PublicReviewReward, 'percentOff' | 'amountOffIdr'>): string =>
  (reward.amountOffIdr ?? 0) > 0
    ? `Rp${Number(reward.amountOffIdr).toLocaleString('id-ID')}`
    : `${Number(reward.percentOff ?? 0)}%`
