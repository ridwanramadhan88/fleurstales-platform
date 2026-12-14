import { useRef, useState, type FC } from 'react'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { getStorefrontProductGallery } from './storefrontProductImages'

export interface LookbookShot {
  key: string
  url: string
  productId: string
  productName: string
  /** Image description when the photo carries designed promo text. */
  alt?: string
}

/**
 * Lookbook shots for a seasonal range: every extra catalog photo (the styled
 * and model shots that follow the default product photo), in catalog order.
 * Products with a single photo contribute that photo so none is left out.
 */
export const getSeasonalLookbookShots = (products: CatalogProduct[], limit = 18): LookbookShot[] => {
  const shots: LookbookShot[] = []
  for (const product of products) {
    const gallery = getStorefrontProductGallery(product)
    const extras = gallery.length > 1 ? gallery.slice(1) : []
    for (const [index, url] of extras.entries()) {
      shots.push({ key: `${product.id}-${index}`, url, productId: product.productId, productName: product.name })
    }
  }
  return shots.slice(0, limit)
}

interface Props {
  shots: LookbookShot[]
  onOpen: (productId: string) => void
}

/**
 * Full-bleed lookbook carousel tucked under the seasonal banner's zigzag edge,
 * with the same zigzag at its own bottom. One 4:5 shot per screen on mobile,
 * three on desktop; dots on mobile, arrows on desktop.
 */
export const SeasonalLookbook: FC<Props> = ({ shots, onOpen }) => {
  const railRef = useRef<HTMLDivElement | null>(null)
  const [active, setActive] = useState(0)

  const onScroll = () => {
    const rail = railRef.current
    if (!rail) return
    const first = rail.firstElementChild as HTMLElement | null
    const step = first ? first.getBoundingClientRect().width : rail.clientWidth
    if (step > 0) setActive(Math.round(rail.scrollLeft / step))
  }

  const scrollByPage = (direction: 1 | -1) => {
    const rail = railRef.current
    if (!rail) return
    rail.scrollBy({ left: direction * rail.clientWidth, behavior: 'smooth' })
  }

  if (shots.length === 0) return null
  return (
    <section className="seasonal-lookbook" aria-label="Lookbook">
      <div ref={railRef} className="seasonal-lookbook__rail" role="list" onScroll={onScroll}>
        {shots.map((shot) => (
          <button
            key={shot.key}
            type="button"
            role="listitem"
            className="seasonal-lookbook__shot"
            onClick={() => onOpen(shot.productId)}
            aria-label={`Open ${shot.productName}`}
          >
            <img src={shot.url} alt={shot.alt ?? shot.productName} loading="lazy" decoding="async" draggable={false} />
          </button>
        ))}
      </div>
      {shots.length > 1 && (
        <>
          <div className="seasonal-lookbook__dots" aria-hidden="true">
            {shots.map((shot, index) => (
              <span key={shot.key} className={index === active ? 'is-active' : undefined} />
            ))}
          </div>
          <button type="button" className="seasonal-lookbook__arrow seasonal-lookbook__arrow--prev" onClick={() => scrollByPage(-1)} aria-label="Previous photos">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M27 14.5H11.9l4.7-5.15-2.15-1.95L6.6 16l7.85 8.6 2.15-1.95-4.7-5.15H27v-3Z" fill="currentColor" /></svg>
          </button>
          <button type="button" className="seasonal-lookbook__arrow seasonal-lookbook__arrow--next" onClick={() => scrollByPage(1)} aria-label="Next photos">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 14.5h15.1l-4.7-5.15 2.15-1.95L25.4 16l-7.85 8.6-2.15-1.95 4.7-5.15H5v-3Z" fill="currentColor" /></svg>
          </button>
        </>
      )}
    </section>
  )
}
