import { useState, type Dispatch, type FC, type ReactNode, type SetStateAction } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CatalogCategory, CatalogMaterial, CatalogProduct } from '../../store/catalogStoreTypes'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import type { CatalogFormState } from './CatalogItemFormSheet'
import { CatalogProductImagesField } from './CatalogProductImagesField'
import { isSizePhotoReplaced } from '../../domain/catalogSingleVariantPhoto'
import { toCatalogThumbnail } from '../../data/shared/catalogThumbnail'
import { useBilingualCopy } from '../../i18n/bilingualCopy'

interface Props {
  form: CatalogFormState
  product?: CatalogProduct | null
  categoryOptions: CatalogCategory[]
  arrangementTypeOptions: string[]
  setForm: Dispatch<SetStateAction<CatalogFormState>>
  readOnlyInputClass: string
  labelClass: string
  fieldErrors?: Partial<Record<'name' | 'category' | 'productType' | 'advanced', string>>
  /** Price and size fields of a one-size product. */
  priceSize?: ReactNode
  advancedOpenByDefault?: boolean
}

export const catalogInputClass = 'h-11 w-full rounded-xl border border-border bg-card px-3.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20'
const inputClass = catalogInputClass
const selectClass = 'h-11 rounded-xl border border-border bg-card px-3.5 text-sm shadow-none'

export const CatalogProductDetailsSection: FC<Props> = ({
  form,
  product,
  categoryOptions,
  arrangementTypeOptions,
  setForm,
  readOnlyInputClass,
  labelClass,
  fieldErrors = {},
  priceSize,
  advancedOpenByDefault = false,
}) => {
  const [advancedToggled, setAdvancedToggled] = useState<boolean | null>(null)
  const advancedOpen = Boolean(fieldErrors.advanced) || (advancedToggled ?? advancedOpenByDefault)
  const tr = useBilingualCopy()
  const update = <K extends keyof CatalogFormState>(field: K, value: CatalogFormState[K]) =>
    setForm((previous) => ({ ...previous, [field]: value }))

  // One-size products upload photos in one place; an older size photo is only shown here.
  const onlyVariant = form.variants.length === 1 ? form.variants[0] : undefined
  const sizePhoto = onlyVariant?.images[0]
  const sizePhotoReplaced = isSizePhotoReplaced(form.images, onlyVariant?.images ?? [], form.variants.length)

  const toggleOccasion = (occasion: CatalogCategory) => {
    setForm((previous) => {
      const current = new Set(previous.occasionTags)
      if (current.has(occasion)) current.delete(occasion)
      else current.add(occasion)
      current.add(previous.category)
      return { ...previous, occasionTags: [...current] }
    })
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div id="catalog-photos" tabIndex={-1} className="space-y-3 focus-visible:outline-none">
        <CatalogProductImagesField
          images={form.images}
          onChange={(images) => update('images', images)}
          productName={form.name}
          kind="catalog"
        />
        {sizePhoto ? (
          <div className="flex max-w-[220px] items-start gap-3 rounded-xl border border-border/70 p-2">
            <img src={toCatalogThumbnail(sizePhoto.url)} alt="" className={'aspect-[4/5] w-12 shrink-0 rounded-lg object-cover' + (sizePhotoReplaced ? ' opacity-40' : '')} />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-foreground">{tr('Size photo', 'Foto ukuran')}</p>
              <p className="text-2xs leading-4 text-muted-foreground">
                {sizePhotoReplaced
                  ? tr('Removed when you save; the catalog photo is used instead.', 'Dihapus saat disimpan, diganti foto katalog.')
                  : tr('Shown in the cart. Remove it to use the catalog photo.', 'Tampil di keranjang. Hapus agar foto katalog yang dipakai.')}
              </p>
              {!sizePhotoReplaced && form.images.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setForm((previous) => ({ ...previous, variants: previous.variants.map((variant) => ({ ...variant, images: [] })) }))}
                  className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-2xs font-medium text-destructive hover:bg-accent"
                >
                  {tr('Remove photo', 'Hapus foto ini')}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {product ? (
          <div className="space-y-1.5 sm:col-span-2">
            <label className={labelClass}>Product ID</label>
            <input value={product.productId} disabled className={readOnlyInputClass} />
          </div>
        ) : null}

        <div className="space-y-1.5 sm:col-span-2">
          <label className={labelClass}>Product name · Required</label>
          <input
            id="catalog-product-name"
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            placeholder="Example: Omakase - Bridal Bouquet"
            className={inputClass + (fieldErrors.name ? ' border-destructive focus:border-destructive focus:ring-destructive/20' : '')}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'catalog-product-name-error' : undefined}
          />
          {fieldErrors.name ? <p id="catalog-product-name-error" className="text-xs text-destructive" role="alert">{fieldErrors.name}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Primary moment · Required</label>
          <Select
            value={form.category}
            onValueChange={(value) => setForm((previous) => ({
              ...previous,
              category: value,
              occasionTags: [...new Set([value, ...previous.occasionTags])],
            }))}
          >
            <SelectTrigger
              id="catalog-product-category"
              className={selectClass + (fieldErrors.category ? ' border-destructive focus:ring-destructive/20' : '')}
              aria-invalid={Boolean(fieldErrors.category)}
              aria-describedby={fieldErrors.category ? 'catalog-product-category-error' : undefined}
            ><SelectValue placeholder="Select moment" /></SelectTrigger>
            <SelectContent>{categoryOptions.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
          </Select>
          {fieldErrors.category ? <p id="catalog-product-category-error" className="text-xs text-destructive" role="alert">{fieldErrors.category}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Material · Required</label>
          <Select value={form.material} onValueChange={(value) => update('material', value as CatalogMaterial)}>
            <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="fresh">Fresh</SelectItem>
              <SelectItem value="artificial">Artificial</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Arrangement type · Required</label>
          <Select value={form.productType} onValueChange={(value) => update('productType', value)}>
            <SelectTrigger
              id="catalog-product-type"
              className={selectClass + (fieldErrors.productType ? ' border-destructive focus:ring-destructive/20' : '')}
              aria-invalid={Boolean(fieldErrors.productType)}
              aria-describedby={fieldErrors.productType ? 'catalog-product-type-error' : undefined}
            ><SelectValue placeholder="Select arrangement type" /></SelectTrigger>
            <SelectContent>{arrangementTypeOptions.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
          </Select>
          {fieldErrors.productType ? <p id="catalog-product-type-error" className="text-xs text-destructive" role="alert">{fieldErrors.productType}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>{tr('How to order', 'Cara pesan')}</label>
          <Select value={form.orderType} onValueChange={(value) => update('orderType', value as CatalogFormState['orderType'])}>
            <SelectTrigger aria-label={tr('How to order', 'Cara pesan')} className={selectClass}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Catalog">{tr('Web checkout', 'Checkout web')}</SelectItem>
              <SelectItem value="Custom">{tr('WhatsApp only', 'WhatsApp saja')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {priceSize}

        <div className="space-y-2 sm:col-span-2">
          <label className={labelClass}>Moment tags</label>
          <div className="flex flex-wrap gap-2">
            {categoryOptions.map((occasion) => {
              const checked = form.occasionTags.includes(occasion)
              return (
                <button
                  key={occasion}
                  type="button"
                  onClick={() => toggleOccasion(occasion)}
                  className={'min-h-11 rounded-full border px-4 text-sm font-medium transition ' + (checked
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-muted')}
                >
                  {occasion}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-muted-foreground">Products can appear in multiple moments. The primary moment is always included.</p>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Availability · Required</label>
          <Select value={form.availability} onValueChange={(value) => update('availability', value as 'active' | 'inactive')}>
            <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Customization</label>
          <Select value={form.isCustomizable} onValueChange={(value) => update('isCustomizable', value as 'yes' | 'no')}>
            <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="no">Not customizable</SelectItem>
              <SelectItem value="yes">Customizable</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label className={labelClass}>Description</label>
          <textarea
            value={form.description}
            onChange={(event) => update('description', event.target.value)}
            placeholder="Write information customers and staff should know about this product."
            rows={4}
            className={inputClass + ' h-auto resize-y py-3 leading-5'}
          />
        </div>

        <div id="catalog-advanced" tabIndex={-1} className="rounded-xl border border-border/70 focus-visible:outline-none sm:col-span-2">
          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedToggled(!advancedOpen)}
            className="flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left"
          >
            <span>
              <span className="block text-sm font-medium text-foreground">{tr('Advanced settings', 'Pengaturan lanjutan')}</span>
              <span className="block text-xs text-muted-foreground">{tr('Price type, stock, car delivery, nationwide shipping', 'Tipe harga, stok, wajib mobil, kirim se-Indonesia')}</span>
            </span>
            <ChevronDown className={'size-4 shrink-0 text-muted-foreground transition-transform' + (advancedOpen ? ' rotate-180' : '')} />
          </button>
          {advancedOpen ? (
            <div className="grid gap-4 border-t border-border/70 p-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className={labelClass}>Pricing type</label>
          <Select value={form.pricingType} onValueChange={(value) => update('pricingType', value as CatalogFormState['pricingType'])}>
            <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Fixed">Fixed price</SelectItem>
              <SelectItem value="Starts From">Starts from</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <label className="flex items-start gap-2 sm:col-span-2">
          <input type="checkbox" checked={form.requiresCar} onChange={(event) => update('requiresCar', event.target.checked)} className="mt-0.5 size-4" />
          <span className="text-xs">
            <span className="font-semibold text-foreground">{tr('Must be delivered by car', 'Wajib dikirim dengan mobil')}</span>
            <span className="block text-muted-foreground">{tr('Checkout picks car automatically and locks motor when this product is in the cart.', 'Saat produk ini ada di keranjang, checkout otomatis memilih mobil dan mengunci motor.')}</span>
          </span>
        </label>

        <div className="space-y-3 rounded-xl border border-border/70 p-3 sm:col-span-2">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={form.material !== 'fresh' && form.shipsNationwide}
              disabled={form.material === 'fresh'}
              onChange={(event) => update('shipsNationwide', event.target.checked)}
              className="mt-0.5 size-4"
            />
            <span className="text-xs">
              <span className="font-semibold text-foreground">{tr('Ships across Indonesia', 'Bisa dikirim ke seluruh Indonesia')}</span>
              <span className="block text-muted-foreground">
                {form.material === 'fresh'
                  ? tr('Fresh flowers cannot be sent by expedition.', 'Bunga segar tidak bisa dikirim lewat ekspedisi.')
                  : tr('Customers can choose JNE or J&T at checkout.', 'Pelanggan bisa memilih JNE atau J&T saat checkout.')}
              </span>
            </span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {form.material !== 'fresh' && form.shipsNationwide ? (
              <div className="space-y-1.5">
                <label className={labelClass}>{tr('Shipping weight (grams)', 'Berat kirim (gram)')}</label>
                <input
                  inputMode="numeric"
                  value={form.shippingWeightG}
                  onChange={(event) => update('shippingWeightG', event.target.value.replace(/[^\d]/g, ''))}
                  className={inputClass}
                />
                <p className="text-xs text-muted-foreground">{tr('Charged per started kilogram.', 'Ongkir dihitung per kg; di bawah 1.000 g tetap 1 kg.')}</p>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <label className={labelClass}>{tr('Ready stock', 'Stok siap jual')}</label>
              <input
                inputMode="numeric"
                value={form.stockQty}
                placeholder={tr('Unlimited', 'Tidak dibatasi')}
                onChange={(event) => update('stockQty', event.target.value.replace(/[^\d]/g, ''))}
                className={inputClass}
              />
              <p className="text-xs text-muted-foreground">{tr('Empty = unlimited. Stock goes down with each order; 0 shows Sold out.', 'Kosong = tidak dibatasi. Berkurang otomatis tiap pesanan; 0 tampil Habis.')}</p>
            </div>
          </div>
        </div>

            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
