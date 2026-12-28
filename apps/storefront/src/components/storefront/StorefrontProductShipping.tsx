/**
 * @file StorefrontProductShipping.tsx
 * @description Product page block: a full-width WhatsApp button on every
 * product and, for ready-stock (nationwide) products, the cheapest shipping
 * fee to Jakarta and the rest of Jabodetabek from the public rate table.
 * Display only — the checkout still asks the server for the real fee.
 */

import type { FC } from 'react'
import { useEffect, useState } from 'react'
import { MessageCircle, Truck } from 'lucide-react'
import type { ShippingZone } from '../../data/shared/contracts'
import { bootstrapSharedData } from '../../data/shared/bootstrap'
import { createShippingRepository } from '../../data/shared/repositories'
import { estimateZoneShipping } from '../../domain/expeditionDomain'
import { useUiLanguage } from '../../i18n/uiLanguage'
import { formatIdr } from '../../lib/currency'

const JAKARTA_ZONE_ID = 'dki-jakarta'
const JABODETABEK_OTHER_ZONE_IDS = ['bodebek', 'tangerang-raya']

let zonesRequest: Promise<ShippingZone[]> | null = null

/** Loads the public rate table once per page load. */
const loadShippingZones = (): Promise<ShippingZone[]> => {
  if (zonesRequest) return zonesRequest
  const shared = bootstrapSharedData()
  if (!shared.enabled) return Promise.resolve([])
  zonesRequest = createShippingRepository(shared.repositories.client)
    .listZones()
    .catch(() => {
      zonesRequest = null
      return []
    })
  return zonesRequest
}

const useShippingZones = (enabled: boolean): ShippingZone[] => {
  const [zones, setZones] = useState<ShippingZone[]>([])
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void loadShippingZones().then((rows) => { if (!cancelled) setZones(rows) })
    return () => { cancelled = true }
  }, [enabled])
  return zones
}

interface Props {
  shipsNationwide: boolean
  soldOut: boolean
  weightG?: number
  whatsappHref: string | null
  formatter: Intl.NumberFormat
  onWhatsappClick?: () => void
}

export const StorefrontProductShipping: FC<Props> = ({
  shipsNationwide,
  soldOut,
  weightG,
  whatsappHref,
  formatter,
  onWhatsappClick,
}) => {
  const isIndonesian = useUiLanguage((state) => state.language) === 'id'
  const zones = useShippingZones(shipsNationwide)
  const jakarta = estimateZoneShipping(zones.find((zone) => zone.id === JAKARTA_ZONE_ID), weightG)
  const otherFees = JABODETABEK_OTHER_ZONE_IDS
    .map((id) => estimateZoneShipping(zones.find((zone) => zone.id === id), weightG)?.feeIdr)
    .filter((fee): fee is number => typeof fee === 'number')
  const otherFrom = otherFees.length > 0 ? Math.min(...otherFees) : null
  const etd = jakarta?.etdLabel
    ? isIndonesian ? jakarta.etdLabel : jakarta.etdLabel.replace(/hari/g, 'days')
    : null

  if (!shipsNationwide && !whatsappHref) return null

  return (
    <div className="space-y-3" data-no-translate>
      {shipsNationwide && (
        <div className="flex gap-3 rounded-[1rem] bg-black/[0.04] px-4 py-3">
          <Truck className="mt-0.5 size-5 shrink-0 text-black/60" strokeWidth={1.8} aria-hidden="true" />
          <div className="space-y-0.5 sf-type-1 text-black/62">
            {jakarta ? (
              <p className="sf-type-2 font-medium text-black">
                {isIndonesian ? 'Ongkir ke Jakarta mulai ' : 'Shipping to Jakarta from '}
                {formatIdr(jakarta.feeIdr, formatter)}
                {etd ? (isIndonesian ? ` · tiba ${etd}` : ` · arrives in ${etd}`) : ''}
              </p>
            ) : null}
            {jakarta && otherFrom !== null && (
              <p>
                {isIndonesian
                  ? `Bogor, Depok, Tangerang, Bekasi mulai ${formatIdr(otherFrom, formatter)}`
                  : `Bogor, Depok, Tangerang, Bekasi from ${formatIdr(otherFrom, formatter)}`}
              </p>
            )}
            <p>
              {isIndonesian
                ? 'Dikirim dari Bandar Lampung ke seluruh Indonesia lewat JNE atau J&T.'
                : 'Sent from Bandar Lampung across Indonesia via JNE or J&T.'}
            </p>
          </div>
        </div>
      )}
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noreferrer"
          onClick={onWhatsappClick}
          className="tap-scale inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#00813f] px-5 sf-type-2 font-medium text-[#00813f] transition hover:bg-[#00813f] hover:text-[#fdf6ef]"
        >
          <MessageCircle className="size-5" strokeWidth={2} aria-hidden="true" />
          {soldOut
            ? isIndonesian ? 'Tanya stok lewat WhatsApp' : 'Ask about stock on WhatsApp'
            : isIndonesian ? 'Tanya produk ini lewat WhatsApp' : 'Ask about this product on WhatsApp'}
        </a>
      )}
    </div>
  )
}
