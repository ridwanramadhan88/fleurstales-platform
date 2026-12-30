import { CATALOG_IMAGE_MAX_ZOOM, type CatalogImageCrop } from './catalogImageDomain'

/** Crop frame in source-image pixels. Mirrors the maths of drawCatalogImageCrop. */
export interface CropFrame { x: number; y: number; width: number; height: number }
export interface SourceSize { width: number; height: number }

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

const widestFrame = (source: SourceSize, aspect: number): number => Math.min(source.width, source.height * aspect)

export const getCropFrame = (source: SourceSize, aspect: number, crop: CatalogImageCrop): CropFrame => {
  const width = widestFrame(source, aspect) / clamp(crop.zoom, 1, CATALOG_IMAGE_MAX_ZOOM)
  const height = width / aspect
  return {
    x: ((source.width - width) / 2) * (1 - clamp(crop.offsetX, -1, 1)),
    y: ((source.height - height) / 2) * (1 - clamp(crop.offsetY, -1, 1)),
    width,
    height,
  }
}

/** Frame position and width back to the stored crop; keeps the frame inside the photo. */
export const cropFromFrame = (source: SourceSize, aspect: number, frame: { x: number; y: number; width: number }): CatalogImageCrop => {
  const widest = widestFrame(source, aspect)
  const zoom = clamp(widest / frame.width, 1, CATALOG_IMAGE_MAX_ZOOM)
  const width = widest / zoom
  const offset = (position: number, room: number): number =>
    room > 0.5 ? 1 - (2 * clamp(position, 0, room)) / room : 0
  return { zoom, offsetX: offset(frame.x, source.width - width), offsetY: offset(frame.y, source.height - width / aspect) }
}

/** Zoom while keeping the frame centred where it is. */
export const zoomCrop = (source: SourceSize, aspect: number, crop: CatalogImageCrop, factor: number): CatalogImageCrop => {
  const frame = getCropFrame(source, aspect, crop)
  const widest = widestFrame(source, aspect)
  const width = widest / clamp((widest / frame.width) * factor, 1, CATALOG_IMAGE_MAX_ZOOM)
  return cropFromFrame(source, aspect, {
    x: frame.x + (frame.width - width) / 2,
    y: frame.y + (frame.height - width / aspect) / 2,
    width,
  })
}

/** Drag one corner to (px, py); the opposite corner stays put. */
export const resizeCropFromCorner = (
  source: SourceSize,
  aspect: number,
  start: CropFrame,
  corner: { x: -1 | 1; y: -1 | 1 },
  point: { x: number; y: number },
): CatalogImageCrop => {
  const anchorX = corner.x === 1 ? start.x : start.x + start.width
  const anchorY = corner.y === 1 ? start.y : start.y + start.height
  const room = Math.min(
    corner.x === 1 ? source.width - anchorX : anchorX,
    (corner.y === 1 ? source.height - anchorY : anchorY) * aspect,
  )
  const wanted = Math.max((point.x - anchorX) * corner.x, (point.y - anchorY) * corner.y * aspect)
  const width = clamp(wanted, widestFrame(source, aspect) / CATALOG_IMAGE_MAX_ZOOM, room)
  return cropFromFrame(source, aspect, {
    x: corner.x === 1 ? anchorX : anchorX - width,
    y: corner.y === 1 ? anchorY : anchorY - width / aspect,
    width,
  })
}
