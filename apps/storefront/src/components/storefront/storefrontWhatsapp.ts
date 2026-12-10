import { useSettingsStore } from '../../store/settingsStore'

/** Branch whose WhatsApp answers national-shipping (Christmas) customers. */
export const NATIONAL_SHIPPING_CONTACT_BRANCH_ID = 'Kedamaian'

export const whatsappLink = (phone: string | undefined, message?: string): string | null => {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits
  return message ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : `https://wa.me/${number}`
}

/** WhatsApp link of the national-shipping contact branch, or null when it has no number. */
export const useNationalShippingWhatsapp = (message?: string): string | null => {
  const phone = useSettingsStore((state) =>
    state.branches.find((branch) => branch.id === NATIONAL_SHIPPING_CONTACT_BRANCH_ID)?.phone)
  return whatsappLink(phone, message)
}
