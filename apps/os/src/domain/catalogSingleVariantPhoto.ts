import type { CatalogProductImage } from '../store/catalogStoreTypes'
import { hasCatalogThumbnail } from '../data/shared/catalogThumbnail'

/** A photo made with the 4:5 crop frame: just picked, or stored with a thumbnail. */
const isNewFormatPhoto = (image: CatalogProductImage): boolean =>
  image.storagePath ? hasCatalogThumbnail(image.storagePath) : image.url.startsWith('data:image/')

/**
 * A product sold in one size has one place to upload photos: the catalog photos.
 * The cart prefers a size photo when one exists, so an older size photo must go
 * once the catalog photo is new; otherwise customers keep seeing the old one.
 * Size photos of multi-size products are never touched.
 */
export const isSizePhotoReplaced = (
  catalogImages: CatalogProductImage[],
  sizeImages: CatalogProductImage[],
  variantCount: number,
): boolean => {
  const main = catalogImages[0]
  const sizePhoto = sizeImages[0]
  return variantCount === 1 && Boolean(main && sizePhoto) && isNewFormatPhoto(main!) && !isNewFormatPhoto(sizePhoto!)
}
