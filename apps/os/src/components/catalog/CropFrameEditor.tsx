import type { FC, KeyboardEvent, PointerEvent } from 'react'
import { useEffect, useRef } from 'react'
import type { CatalogImageCrop } from '../../domain/catalogImageDomain'
import { cropFromFrame, getCropFrame, resizeCropFromCorner, zoomCrop, type CropFrame } from '../../domain/catalogCropFrame'

interface Props {
  src: string
  naturalWidth: number
  naturalHeight: number
  /** width / height of the saved photo */
  aspect: number
  crop: CatalogImageCrop
  onChange: (crop: CatalogImageCrop) => void
  /** Shade what falls outside the centred 1:1 area. */
  safeZone?: boolean
}

type Corner = { x: -1 | 1; y: -1 | 1; className: string }

const CORNERS: Corner[] = [
  { x: -1, y: -1, className: 'left-0 top-0 cursor-nwse-resize border-l-4 border-t-4' },
  { x: 1, y: -1, className: 'right-0 top-0 cursor-nesw-resize border-r-4 border-t-4' },
  { x: -1, y: 1, className: 'bottom-0 left-0 cursor-nesw-resize border-b-4 border-l-4' },
  { x: 1, y: 1, className: 'bottom-0 right-0 cursor-nwse-resize border-b-4 border-r-4' },
]

export const CropFrameEditor: FC<Props> = ({ src, naturalWidth, naturalHeight, aspect, crop, onChange, safeZone = false }) => {
  const stageRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<{ x: number; y: number; frame: CropFrame; corner: Corner | null } | null>(null)
  const source = { width: naturalWidth, height: naturalHeight }
  const frame = getCropFrame(source, aspect, crop)
  const cropRef = useRef(crop)
  cropRef.current = crop

  // Wheel / trackpad zoom. Registered natively so the dialog does not scroll.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      onChange(zoomCrop({ width: naturalWidth, height: naturalHeight }, aspect, cropRef.current, Math.exp(-event.deltaY / 500)))
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [naturalWidth, naturalHeight, aspect, onChange])

  const toSource = (event: PointerEvent) => {
    const bounds = stageRef.current!.getBoundingClientRect()
    const scale = naturalWidth / (bounds.width || 1)
    return { x: (event.clientX - bounds.left) * scale, y: (event.clientY - bounds.top) * scale }
  }

  const onPointerDown = (event: PointerEvent, corner: Corner | null) => {
    event.preventDefault()
    event.stopPropagation()
    stageRef.current?.setPointerCapture?.(event.pointerId)
    const point = toSource(event)
    pointers.current.set(event.pointerId, point)
    drag.current = pointers.current.size === 1 ? { ...point, frame, corner } : null
  }

  const onPointerMove = (event: PointerEvent) => {
    const previous = pointers.current.get(event.pointerId)
    if (!previous) return
    const point = toSource(event)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, point)

    if (other) {
      // Pinch: spreading two fingers zooms in.
      const before = Math.hypot(previous.x - other.x, previous.y - other.y)
      const after = Math.hypot(point.x - other.x, point.y - other.y)
      if (before > 0 && after > 0) {
        const next = zoomCrop(source, aspect, cropRef.current, after / before)
        cropRef.current = next
        onChange(next)
      }
      return
    }

    const start = drag.current
    if (!start) return
    onChange(start.corner
      ? resizeCropFromCorner(source, aspect, start.frame, start.corner, point)
      : cropFromFrame(source, aspect, {
          x: start.frame.x + point.x - start.x,
          y: start.frame.y + point.y - start.y,
          width: start.frame.width,
        }))
  }

  const onPointerEnd = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId)
    drag.current = null
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step = frame.width * 0.02
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    }
    const move = moves[event.key]
    if (move) onChange(cropFromFrame(source, aspect, { x: frame.x + move[0], y: frame.y + move[1], width: frame.width }))
    else if (event.key === '+' || event.key === '=') onChange(zoomCrop(source, aspect, crop, 1.05))
    else if (event.key === '-') onChange(zoomCrop(source, aspect, crop, 1 / 1.05))
    else return
    event.preventDefault()
  }

  const percent = (value: number, total: number) => `${(value / total) * 100}%`
  // Height of each band outside the centred square, relative to the frame.
  const band = safeZone && aspect < 1 ? `${((1 - aspect) / 2) * 100}%` : null

  return (
    <div className="flex justify-center">
      <div
        ref={stageRef}
        className="relative inline-block touch-none select-none overflow-hidden rounded-lg bg-muted"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerDown={(event) => onPointerDown(event, null)}
      >
        <img src={src} alt="" draggable={false} className="pointer-events-none block max-h-[52vh] max-w-full" />
        <div
          role="group"
          tabIndex={0}
          aria-label="Bingkai potong: geser dengan tombol panah, ubah ukuran dengan plus atau minus"
          onKeyDown={onKeyDown}
          onPointerDown={(event) => onPointerDown(event, null)}
          className="absolute cursor-move border border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] outline-none focus-visible:border-primary"
          style={{
            left: percent(frame.x, naturalWidth),
            top: percent(frame.y, naturalHeight),
            width: percent(frame.width, naturalWidth),
            height: percent(frame.height, naturalHeight),
          }}
        >
          {band ? (['top-0 border-b', 'bottom-0 border-t'] as const).map((position) => (
            <div
              key={position}
              className={`pointer-events-none absolute inset-x-0 flex items-center justify-center overflow-hidden border-dashed border-white bg-black/50 text-2xs font-medium text-white ${position}`}
              style={{ height: band }}
            >
              Akan terpotong
            </div>
          )) : null}
          {CORNERS.map((corner) => (
            <span
              key={`${corner.x}:${corner.y}`}
              aria-hidden
              onPointerDown={(event) => onPointerDown(event, corner)}
              className={`absolute size-8 border-white ${corner.className}`}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
