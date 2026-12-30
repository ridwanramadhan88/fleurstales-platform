/**
 * Small copy of a catalog photo for grids and lists. Photos whose Storage path
 * ends in `-hd.jpg` always have a sibling `-thumb.jpg`; older photos do not.
 */
export const CATALOG_THUMBNAIL_SIZE = { width: 600, height: 750 } as const
export const CATALOG_THUMBNAIL_MAX_BYTES = 90 * 1024

const FULL_SUFFIX = /-hd\.jpg(?=$|\?)/

export const hasCatalogThumbnail = (pathOrUrl: string): boolean => FULL_SUFFIX.test(pathOrUrl)

/** Thumbnail path or URL; photos without one are returned unchanged. */
export const toCatalogThumbnail = (pathOrUrl: string): string => pathOrUrl.replace(FULL_SUFFIX, '-thumb.jpg')

export const createCatalogThumbnail = async (photo: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(photo)
  const canvas = document.createElement('canvas')
  canvas.width = CATALOG_THUMBNAIL_SIZE.width
  canvas.height = CATALOG_THUMBNAIL_SIZE.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Gambar kecil tidak dapat dibuat di browser ini.')
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  for (let quality = 0.86; quality >= 0.3; quality -= 0.08) {
    const result = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (result && result.size <= CATALOG_THUMBNAIL_MAX_BYTES) return result
  }
  throw new Error('Gambar kecil tidak dapat dibuat dari foto ini.')
}
