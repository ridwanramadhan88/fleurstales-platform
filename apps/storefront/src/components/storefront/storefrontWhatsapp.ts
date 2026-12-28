import { useSettingsStore } from '../../store/settingsStore'

/** Branch whose WhatsApp answers product questions and national-shipping customers. */
export const NATIONAL_SHIPPING_CONTACT_BRANCH_ID = 'Kedamaian'

export const whatsappLink = (phone: string | undefined, message?: string): string | null => {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
  return message ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : `https://wa.me/${number}`
}

const STOREFRONT_URL = 'https://www.fleurstales.com'

interface ProductWhatsappMessageInput {
  intent: 'ask' | 'order'
  product: { productId: string; name: string }
  size?: string
  quantity?: number
}

/**
 * Prefilled chat about one product. The link sits on the last line so that
 * WhatsApp shows the product preview and the admin can open the exact product.
 */
export const productWhatsappMessage = ({ intent, product, size, quantity }: ProductWhatsappMessageInput): string => [
  intent === 'order' ? 'Halo Fleurstales, saya mau pesan produk ini:' : 'Halo Fleurstales, saya mau tanya tentang produk ini:',
  '',
  `*${product.name}*`,
  ...(size ? [`Ukuran: ${size}`] : []),
  ...(quantity ? [`Jumlah: ${quantity}`] : []),
  `${STOREFRONT_URL}/shop/product/${encodeURIComponent(product.productId)}`,
].join('\n')

/** WhatsApp link of the national-shipping contact branch, or null when it has no number. */
export const useNationalShippingWhatsapp = (message?: string): string | null => {
  const phone = useSettingsStore((state) =>
    state.branches.find((branch) => branch.id === NATIONAL_SHIPPING_CONTACT_BRANCH_ID)?.phone)
  return whatsappLink(phone, message)
}
