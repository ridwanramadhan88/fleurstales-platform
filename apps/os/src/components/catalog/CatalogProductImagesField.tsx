import type { FC } from 'react'
import { Star, Trash2 } from 'lucide-react'
import type { CatalogProductImage } from '../../store/catalogStoreTypes'
import {
  CATALOG_EDITOR_IMAGE_MAX_COUNT,
  CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT,
  createLocalCatalogProductImage,
} from '../../domain/catalogImageDomain'
import { generateId } from '../../lib/id'
import { ImageDropInput } from './ImageDropInput'

interface Props {
  images: CatalogProductImage[]
  onChange: (images: CatalogProductImage[]) => void
  productName?: string
  kind?: 'catalog' | 'variant'
}

const normalizeOrder = (images: CatalogProductImage[], maxCount: number): CatalogProductImage[] =>
  images.slice(0, maxCount).map((image, index) => ({
    ...image,
    sortOrder: index,
    isPrimary: index === 0,
  }))

export const CatalogProductImagesField: FC<Props> = ({
  images,
  onChange,
  productName,
  kind = 'catalog',
}) => {
  const isVariant = kind === 'variant'
  // Variants keep one photo; the catalog default may carry extra storefront slides.
  const maxCount = isVariant ? CATALOG_EDITOR_IMAGE_MAX_COUNT : CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT
  const ordered = normalizeOrder(images, maxCount)
  const activeImage = ordered[0]
  const extraImages = ordered.slice(1)
  const fieldTitle = isVariant ? 'Foto varian' : 'Foto katalog'
  const inputLabel = isVariant ? 'Foto varian ukuran' : 'Foto katalog default'

  const newImage = (url: string, index: number): CatalogProductImage => createLocalCatalogProductImage({
    id: generateId('img'),
    url,
    altText: productName?.trim() || activeImage?.altText,
    sortOrder: index,
    isPrimary: index === 0,
  })

  const emit = (next: CatalogProductImage[]) => onChange(normalizeOrder(next, maxCount))

  const replacePrimary = (value: string | undefined) => {
    if (!value) {
      emit(ordered.slice(1))
      return
    }
    if (activeImage?.url === value) return
    emit([newImage(value, 0), ...ordered.slice(1)])
  }

  const addSlide = (value: string | undefined) => {
    if (!value || ordered.some((image) => image.url === value)) return
    emit([...ordered, newImage(value, ordered.length)])
  }

  const removeAt = (index: number) => emit(ordered.filter((_, imageIndex) => imageIndex !== index))

  const makePrimary = (index: number) => {
    const chosen = ordered[index]
    if (!chosen) return
    emit([chosen, ...ordered.filter((_, imageIndex) => imageIndex !== index)])
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-foreground">{fieldTitle}</p>
        <span className="text-2xs text-muted-foreground">{ordered.length}/{maxCount}</span>
      </div>

      <ImageDropInput
        key={activeImage?.id ?? kind}
        value={activeImage?.url}
        onChange={replacePrimary}
        label={inputLabel}
      />

      {!isVariant && activeImage ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground/90">Foto slide tambahan</p>
          {extraImages.length > 0 ? (
            <ul className="grid max-w-[220px] grid-cols-2 gap-2" aria-label="Foto slide tambahan">
              {extraImages.map((image, extraIndex) => {
                const index = extraIndex + 1
                return (
                  <li key={image.id} className="space-y-1">
                    <div className="aspect-[4/5] overflow-hidden rounded-lg bg-muted ring-1 ring-border/70">
                      <img src={image.url} alt={(productName?.trim() || 'Produk') + ' — slide ' + (index + 1)} className="h-full w-full object-cover" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => makePrimary(index)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-muted px-2 text-2xs font-medium text-foreground hover:bg-accent"
                        aria-label={'Jadikan foto utama: slide ' + (index + 1)}
                      >
                        <Star className="size-3" /> Utama
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAt(index)}
                        className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-destructive hover:bg-accent"
                        aria-label={'Hapus slide ' + (index + 1)}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : null}
          {ordered.length < maxCount ? (
            <ImageDropInput
              key={'add-' + ordered.length}
              value={undefined}
              onChange={addSlide}
              label="Tambah foto slide"
              compact
            />
          ) : null}
        </div>
      ) : null}

      <p className="max-w-[360px] text-2xs leading-4 text-muted-foreground">
        {isVariant
          ? 'Maksimal 1 foto untuk ukuran ini. Foto ini dipakai saat ukuran dipilih di Storefront.'
          : 'Maksimal ' + maxCount + ' foto. Foto pertama menjadi foto default katalog; foto lainnya tampil sebagai slide saat detail produk dibuka. Foto per ukuran hanya untuk produk dengan lebih dari satu ukuran.'}
      </p>
    </div>
  )
}
