import type { FC } from 'react'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { getStorefrontProductGallery } from './storefrontProductImages'

export interface LookbookShot {
  key: string
  url: string
  productId: string
  productName: string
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

export const SeasonalLookbook: FC<Props> = ({ shots, onOpen }) => {
  if (shots.length === 0) return null
  return (
    <section className="seasonal-lookbook" aria-label="Lookbook">
      <h2 className="sf-section-title text-black">Lookbook</h2>
      <div className="seasonal-lookbook__rail" role="list">
        {shots.map((shot) => (
          <button
            key={shot.key}
            type="button"
            role="listitem"
            className="seasonal-lookbook__shot tap-scale"
            onClick={() => onOpen(shot.productId)}
            aria-label={`Open ${shot.productName}`}
          >
            <img src={shot.url} alt={shot.productName} loading="lazy" decoding="async" draggable={false} />
          </button>
        ))}
      </div>
    </section>
  )
}
