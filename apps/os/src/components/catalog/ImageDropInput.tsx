/**
 * @file ImageDropInput.tsx
 * @description Catalog image input with a required crop-frame step.
 * Product photos are 1200x1500 (4:5, max 300 KB); size guides 800x800 (max 100 KB). JPEG.
 */

import type { FC, ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Crop, ImageOff, Pencil, Trash2, UploadCloud } from 'lucide-react'
import {
  CATALOG_IMAGE_MAX_BYTES,
  CATALOG_PRODUCT_IMAGE_SIZE,
  CATALOG_SQUARE_IMAGE_MAX_BYTES,
  CATALOG_SQUARE_IMAGE_SIZE,
  type CatalogImageCrop,
  drawCatalogImageCrop,
  exportCatalogImage,
  getDataUrlByteSize,
} from '../../domain/catalogImageDomain'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'
import { CropFrameEditor } from './CropFrameEditor'
import { getCropFrame } from '../../domain/catalogCropFrame'

export interface ImageDropInputProps {
  value?: string
  onChange: (value: string | undefined) => void
  label?: string
  editorTitle?: string
  dropHint?: string
  previewAlt?: string
  /** Small dashed "add" tile instead of the square drop zone (extra catalog slides). */
  compact?: boolean
  /** 'product' = 4:5 with a 1:1 safe zone; 'square' = 1:1. */
  shape?: 'product' | 'square'
}

const INITIAL_CROP: CatalogImageCrop = { zoom: 1, offsetX: 0, offsetY: 0 }
const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('File tidak dapat dibaca.'))
    reader.onerror = () => reject(new Error('File tidak dapat dibaca. Coba lagi.'))
    reader.readAsDataURL(file)
  })

export const ImageDropInput: FC<ImageDropInputProps> = ({
  value,
  onChange,
  label = 'Foto produk',
  editorTitle = 'Potong foto produk',
  dropHint,
  previewAlt,
  compact = false,
  shape = 'product',
}) => {
  const size = shape === 'product' ? CATALOG_PRODUCT_IMAGE_SIZE : CATALOG_SQUARE_IMAGE_SIZE
  const maxBytes = shape === 'product' ? CATALOG_IMAGE_MAX_BYTES : CATALOG_SQUARE_IMAGE_MAX_BYTES
  const frameClass = shape === 'product' ? 'aspect-[4/5]' : 'aspect-square'
  const [isDragActive, setIsDragActive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null)
  const [crop, setCrop] = useState<CatalogImageCrop>(INITIAL_CROP)
  const [processing, setProcessing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const exportCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!sourceUrl) {
      setSourceImage(null)
      return
    }
    const image = new Image()
    image.onload = () => setSourceImage(image)
    image.onerror = () => setError('Gambar tidak dapat dibuka.')
    image.src = sourceUrl
  }, [sourceUrl])

  const resetEditor = () => {
    setCrop(INITIAL_CROP)
    setSourceImage(null)
    setSourceUrl(null)
  }

  const openFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)

    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar.')
      return
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      setError('Ukuran gambar sumber terlalu besar (maksimal 10 MB).')
      return
    }

    try {
      const nextSource = await readFileAsDataUrl(file)
      setCrop(INITIAL_CROP)
      setSourceUrl(nextSource)
      setEditorOpen(true)
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'File tidak dapat dibaca.')
    }
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void openFile(event.target.files?.[0])
    event.target.value = ''
  }

  const applyCrop = () => {
    if (!sourceImage || !exportCanvasRef.current) return
    setProcessing(true)
    setError(null)
    try {
      drawCatalogImageCrop(exportCanvasRef.current, sourceImage, crop, size)
      const result = exportCatalogImage(exportCanvasRef.current, maxBytes)
      onChange(result)
      setEditorOpen(false)
      resetEditor()
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Gambar tidak dapat diproses.')
    } finally {
      setProcessing(false)
    }
  }

  const sizeLabel = value && value.startsWith('data:image/jpeg')
    ? `${Math.ceil(getDataUrlByteSize(value) / 1024)} KB · JPEG`
    : null

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground/90">{label}</label>

      {value ? (
        <div className="space-y-1.5">
          <div className={`relative ${frameClass} w-full max-w-[220px] overflow-hidden rounded-xl bg-muted ring-1 ring-border/70`}>
            <img src={value} alt={previewAlt ?? label} className="h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/60 p-2.5">
              <button type="button" onClick={() => inputRef.current?.click()} className="inline-flex h-11 items-center gap-2 rounded-full bg-card/95 px-[18px] text-sm font-medium text-foreground ring-1 ring-border/60 hover:bg-accent">
                <Pencil className="size-3" /> Ganti
              </button>
              <button type="button" onClick={() => onChange(undefined)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white/95 px-[18px] text-sm font-medium text-destructive shadow-ios-sm hover:bg-white">
                <Trash2 className="size-3" /> Hapus
              </button>
            </div>
          </div>
          {sizeLabel && <p className="text-2xs text-muted-foreground">{sizeLabel}</p>}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label={`${label}: pilih atau tarik gambar`}
          aria-describedby="catalog-image-requirements"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragOver={(event) => { event.preventDefault(); setIsDragActive(true) }}
          onDragLeave={() => setIsDragActive(false)}
          onDrop={(event) => {
            event.preventDefault()
            setIsDragActive(false)
            void openFile(event.dataTransfer.files?.[0])
          }}
          className={`flex ${compact ? 'h-20' : frameClass} w-full max-w-[220px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 text-center transition ${isDragActive ? 'border-primary bg-primary/5' : 'border-border bg-muted hover:border-primary/40 hover:bg-accent/40'}`}
        >
          {isDragActive ? <UploadCloud className="size-6 text-primary" /> : compact ? <UploadCloud className="size-5 text-muted-foreground" /> : <ImageOff className="size-6 text-muted-foreground" />}
          <p className="text-2xs font-medium text-foreground">{compact ? '+ Tambah foto' : 'Tarik & lepas gambar'}</p>
          {!compact && <p className="text-2xs text-muted-foreground">{dropHint ?? `Potong ke rasio ${shape === 'product' ? '4:5' : '1:1'} sebelum digunakan`}</p>}
          {!compact && <p id="catalog-image-requirements" className="text-2xs text-muted-foreground">{size.width}×{size.height} JPEG · maksimal {maxBytes / 1024} KB</p>}
        </div>
      )}

      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleInputChange} />
      {error && <p className="text-2xs text-destructive" role="alert" aria-live="assertive">{error}</p>}

      <Dialog open={editorOpen} onOpenChange={(open) => {
        setEditorOpen(open)
        if (!open) resetEditor()
      }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Crop className="size-4" /> {editorTitle}</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            {sourceImage && sourceUrl ? (
              <CropFrameEditor
                src={sourceUrl}
                naturalWidth={sourceImage.naturalWidth}
                naturalHeight={sourceImage.naturalHeight}
                aspect={size.width / size.height}
                crop={crop}
                onChange={setCrop}
                safeZone={shape === 'product'}
              />
            ) : null}
            {sourceImage && getCropFrame({ width: sourceImage.naturalWidth, height: sourceImage.naturalHeight }, size.width / size.height, crop).width < size.width * 0.75 ? (
              <p className="text-xs font-medium text-destructive" role="status">
                Area yang dipilih terlalu kecil, hasilnya bisa pecah. Perbesar bingkai atau pakai foto yang lebih besar.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Geser bingkai untuk memindahkan, tarik sudutnya untuk mengatur ukuran.
              {shape === 'product' ? ' Pastikan bunga berada di area tengah (1:1). Hasil: foto 4:5, ' : ' Hasil: foto persegi, '}
              {size.width}×{size.height} JPEG, maksimal {maxBytes / 1024} KB.
            </p>
          </div>

          <canvas ref={exportCanvasRef} className="hidden" />
          <DialogFooter>
            <button type="button" onClick={() => setEditorOpen(false)} className="h-11 rounded-full border border-border px-[18px] text-sm font-medium">Batal</button>
            <button type="button" onClick={applyCrop} disabled={!sourceImage || processing} className="rounded-full bg-primary text-sm font-medium text-primary-foreground disabled:opacity-50 rounded-full px-[18px] whitespace-nowrap h-11 rounded-full px-[18px] gap-2 whitespace-nowrap">
              {processing ? 'Memproses…' : 'Terapkan potongan'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ImageDropInput
