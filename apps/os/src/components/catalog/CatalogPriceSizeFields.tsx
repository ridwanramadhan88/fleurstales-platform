import type { FC } from 'react'
import type { CatalogSizeGuideTemplate } from '../../store/catalogStoreTypes'
import { useBilingualCopy } from '../../i18n/bilingualCopy'
import type { VariantRow } from './CatalogItemFormSheet'

interface Props {
  variants: VariantRow[]
  sizeTemplateId: string
  sizeTemplates: CatalogSizeGuideTemplate[]
  /** Creates the only variant when the product has none yet. */
  onChange: (patch: Partial<VariantRow>, sizeTemplateId?: string) => void
  onOpenVariants: () => void
  sizeError?: string
  priceError?: string
  labelClass: string
  inputClass: string
}

const separator = '|'

/** Price and size of a one-size product, edited right in the main form. */
export const CatalogPriceSizeFields: FC<Props> = ({
  variants, sizeTemplateId, sizeTemplates, onChange, onOpenVariants, sizeError, priceError, labelClass, inputClass,
}) => {
  const tr = useBilingualCopy()
  const linkClass = 'inline-flex min-h-11 items-center text-xs font-semibold text-primary hover:underline'

  if (variants.length > 1) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-border/70 px-3 sm:col-span-2">
        <p className="text-sm text-foreground">{tr(`${variants.length} sizes, each with its own price`, `${variants.length} ukuran, harga diatur per ukuran`)}</p>
        <button type="button" onClick={onOpenVariants} className={linkClass}>{tr('Edit sizes', 'Atur ukuran')}</button>
      </div>
    )
  }

  const variant = variants[0]
  const template = sizeTemplates.find((item) => item.id === sizeTemplateId)
  const linked = Boolean(variant?.sizeOptionId && template?.sizes.some((size) => size.id === variant.sizeOptionId))
  const digits = variant?.price.replace(/[^\d]/g, '') ?? ''
  const errorClass = ' border-destructive focus:border-destructive focus:ring-destructive/20'

  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor="catalog-single-price" className={labelClass}>{tr('Selling price · Required', 'Harga jual · Wajib')}</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Rp</span>
          <input
            id="catalog-single-price"
            inputMode="numeric"
            autoComplete="off"
            value={digits ? new Intl.NumberFormat('id-ID').format(Number(digits)) : ''}
            onChange={(event) => onChange({ price: event.target.value.replace(/[^\d]/g, '').replace(/^0+/, '').slice(0, 10) })}
            placeholder="0"
            className={inputClass + ' pl-10' + (priceError ? errorClass : '')}
            aria-invalid={Boolean(priceError)}
            aria-describedby={priceError ? 'catalog-single-price-error' : undefined}
          />
        </div>
        {priceError ? <p id="catalog-single-price-error" className="text-xs text-destructive" role="alert">{priceError}</p> : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="catalog-single-size" className={labelClass}>{tr('Size · Required', 'Ukuran · Wajib')}</label>
        <select
          id="catalog-single-size"
          value={linked ? sizeTemplateId + separator + variant!.sizeOptionId : ''}
          onChange={(event) => {
            const [templateId, sizeId] = event.target.value.split(separator)
            const size = sizeTemplates.find((item) => item.id === templateId)?.sizes.find((item) => item.id === sizeId)
            if (size) onChange({ sizeOptionId: size.id, size: size.name }, templateId)
          }}
          className={inputClass + (sizeError ? errorClass : '')}
          aria-invalid={Boolean(sizeError)}
          aria-describedby={sizeError ? 'catalog-single-size-error' : undefined}
        >
          {/* An older size that was never linked to a chart stays valid until someone picks another. */}
          {linked ? null : <option value="">{variant?.size.trim() || tr('Select size', 'Pilih ukuran')}</option>}
          {sizeTemplates.map((item) => (
            <optgroup key={item.id} label={item.name}>
              {[...item.sizes]
                .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                .filter((size) => size.isActive !== false || size.id === variant?.sizeOptionId)
                .map((size) => <option key={size.id} value={item.id + separator + size.id}>{size.name}</option>)}
            </optgroup>
          ))}
        </select>
        {sizeError ? <p id="catalog-single-size-error" className="text-xs text-destructive" role="alert">{sizeError}</p> : null}
        {sizeTemplates.length === 0 ? <p className="text-xs text-muted-foreground">{tr('No size chart yet. Create one in Size charts.', 'Belum ada template ukuran. Buat dulu di Template ukuran.')}</p> : null}
      </div>

      <button type="button" onClick={onOpenVariants} className={linkClass + ' -mt-2 justify-start text-left sm:col-span-2'}>
        {tr('Add another size or a flower recipe', 'Tambah ukuran lain atau resep bunga')}
      </button>
    </>
  )
}
