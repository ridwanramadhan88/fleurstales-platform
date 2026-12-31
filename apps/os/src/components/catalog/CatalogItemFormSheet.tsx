/**
 * @file CatalogItemFormSheet.tsx
 * @description Product editor with local draft semantics and size-template-backed variants.
 */

import type { FC, FormEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CatalogCategory, CatalogMaterial, CatalogProduct, CatalogProductImage, CatalogSizeGuideTarget, CatalogSizeGuideTemplate, CatalogVariantStatus } from '../../store/catalogStoreTypes'
import type { NewCatalogProductInput, NewCatalogVariantInput } from '../../store/catalogStore'
import { useCatalogStore } from '../../store/catalogStore'
import { isSizePhotoReplaced } from '../../domain/catalogSingleVariantPhoto'
import { CatalogPriceSizeFields } from './CatalogPriceSizeFields'
import { CatalogProductDetailsSection, catalogInputClass } from './CatalogProductDetailsSection'
import { CatalogVariantsSection } from './CatalogVariantsSection'
import { AppSheet } from '../ui/app-sheet'
import { ActionFooter } from '../ui/action-footer'
import { ConfirmActionDialog } from '../ui/confirm-action-dialog'
import { FormSection, ValidationSummary } from '../ui/form-patterns'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import { CATALOG_EDITOR_IMAGE_MAX_COUNT, CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT, getCatalogProductImageAliases, normalizeCatalogProductImages } from '../../domain/catalogImageDomain'

type SaveResult = boolean | void | Promise<boolean | void>

/** The size chart (Template ukuran) picked for the product, saved alongside it. */
export interface CatalogProductSizeChart {
  sizeTemplateId: string
}

export interface CatalogItemFormSheetProps {
  open: boolean
  onClose: () => void
  product?: CatalogProduct | null
  categoryOptions: CatalogCategory[]
  arrangementTypeOptions: string[]
  onCreate: (params: NewCatalogProductInput, sizeChart: CatalogProductSizeChart) => SaveResult
  onUpdate: (params: {
    productId: string
    name: string
    description?: string
    category: CatalogCategory
    material: CatalogMaterial
    occasionTags: CatalogCategory[]
    productType?: string
    collectionSeries?: string
    pricingType?: 'Fixed' | 'Starts From'
    orderType?: 'Catalog' | 'Custom'
    images: CatalogProductImage[]
    thumbnail?: string
    gallery?: string[]
    isCustomizable: boolean
    requiresCar: boolean
    shipsNationwide: boolean
    shippingWeightG: number
    stockQty: number | null
    isActive: boolean
    variants: NewCatalogVariantInput[]
  }, sizeChart: CatalogProductSizeChart) => SaveResult
}

export interface VariantRow {
  id?: string
  sku?: string
  sizeOptionId?: string
  size: string
  images: CatalogProductImage[]
  price: string
  cost: string
  status: CatalogVariantStatus
  flowerRecipe: Array<{ id: string; flowerName: string; quantity: string; unit: 'stem' | 'bunch' }>
}

export interface CatalogFormState {
  name: string
  description: string
  category: CatalogCategory
  material: CatalogMaterial
  occasionTags: CatalogCategory[]
  productType: string
  collectionSeries: string
  pricingType: 'Fixed' | 'Starts From'
  orderType: 'Catalog' | 'Custom'
  isCustomizable: 'yes' | 'no'
  requiresCar: boolean
  shipsNationwide: boolean
  /** Grams, as typed. */
  shippingWeightG: string
  /** Ready stock as typed; empty = unlimited. */
  stockQty: string
  availability: 'active' | 'inactive'
  images: CatalogProductImage[]
  sizeTemplateId: string
  variants: VariantRow[]
}

export const emptyVariantRow = (): VariantRow => ({
  size: '',
  images: [],
  price: '',
  cost: '',
  status: 'active',
  flowerRecipe: [],
})

const emptyForm = (defaultCategory: CatalogCategory): CatalogFormState => ({
  name: '',
  description: '',
  category: defaultCategory,
  material: 'fresh',
  occasionTags: defaultCategory ? [defaultCategory] : [],
  productType: '',
  collectionSeries: '',
  pricingType: 'Fixed',
  orderType: 'Catalog',
  isCustomizable: 'no',
  requiresCar: false,
  shipsNationwide: false,
  shippingWeightG: '1000',
  stockQty: '',
  availability: 'active',
  images: [],
  sizeTemplateId: '',
  variants: [],
})

/**
 * When the product switches size chart, carry each variant over to the size with the
 * same name in the new chart (Large -> Large). Variants already on the new chart are
 * kept; variants with no same-named, unused, active size are left for the user to pick.
 */
export const remapVariantsToSizeChart = (variants: VariantRow[], template: CatalogSizeGuideTemplate): VariantRow[] => {
  const chartIds = new Set(template.sizes.map((size) => size.id))
  const taken = new Set(variants.map((variant) => variant.sizeOptionId).filter((id): id is string => Boolean(id) && chartIds.has(id as string)))
  return variants.map((variant) => {
    if (variant.sizeOptionId && chartIds.has(variant.sizeOptionId)) return variant
    const name = variant.size.trim().toLowerCase()
    const match = template.sizes.find((size) =>
      size.isActive !== false && !taken.has(size.id) && size.name.trim().toLowerCase() === name)
    if (!match) return variant
    taken.add(match.id)
    return { ...variant, sizeOptionId: match.id, size: match.name }
  })
}

/**
 * Whether an active variant must use a size from the product's chart before saving.
 * Older variants whose size was never touched (still unlinked, or on another chart)
 * must not block an unrelated edit such as renaming the product. The rule applies to
 * new variants, variants whose size was changed, and every variant once the product
 * switches to a different chart.
 */
export const variantNeedsChartSize = (
  row: VariantRow,
  baselineVariants: VariantRow[],
  chartChanged: boolean,
): boolean => {
  if (chartChanged || !row.id) return true
  const saved = baselineVariants.find((variant) => variant.id === row.id)
  return !saved || saved.sizeOptionId !== row.sizeOptionId
}

const productSizeTemplateId = (productId: string, targets: CatalogSizeGuideTarget[]): string =>
  targets.find((target) => target.scope === 'product' && target.productId === productId)?.templateId ?? ''

const formFromProduct = (product: CatalogProduct, targets: CatalogSizeGuideTarget[]): CatalogFormState => ({
  name: product.name,
  description: product.description ?? '',
  category: product.category,
  material: product.material,
  occasionTags: product.occasionTags?.length ? product.occasionTags : [product.category],
  productType: product.productType ?? '',
  collectionSeries: product.collectionSeries ?? '',
  pricingType: product.pricingType ?? 'Fixed',
  orderType: product.orderType ?? 'Catalog',
  isCustomizable: product.isCustomizable ? 'yes' : 'no',
  requiresCar: product.requiresCar === true,
  shipsNationwide: product.shipsNationwide === true,
  shippingWeightG: String(product.shippingWeightG ?? 1000),
  stockQty: product.stockQty === null || product.stockQty === undefined ? '' : String(product.stockQty),
  availability: product.isActive ? 'active' : 'inactive',
  images: normalizeCatalogProductImages(product),
  sizeTemplateId: productSizeTemplateId(product.id, targets),
  variants: product.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    sizeOptionId: variant.sizeOptionId,
    size: variant.size,
    images: (variant.images ?? []).map((image, index) => ({ ...image, sortOrder: index, isPrimary: index === 0 })),
    price: variant.price.toString(),
    cost: variant.cost?.toString() ?? '',
    status: variant.status,
    flowerRecipe: (variant.flowerRecipe ?? []).map((item) => ({
      id: item.id,
      flowerName: item.flowerName,
      quantity: String(item.quantity),
      unit: item.unit,
    })),
  })),
})

/** Settings most products leave alone; the section opens by itself when one is in use. */
const hasAdvancedSettings = (form: CatalogFormState): boolean =>
  form.pricingType !== 'Fixed' || form.requiresCar || form.shipsNationwide || form.stockQty !== ''

const detailFingerprint = (form: CatalogFormState): string => {
  const { variants: _variants, sizeTemplateId: _sizeTemplateId, ...detail } = form
  return JSON.stringify(detail)
}
const variantFingerprint = (form: CatalogFormState): string => JSON.stringify([form.sizeTemplateId, form.variants])
const productFingerprint = (product?: CatalogProduct | null): string => JSON.stringify(product ?? null)

const readOnlyInputClass = 'h-11 w-full rounded-xl border border-border bg-muted px-3.5 text-sm text-muted-foreground'
const labelClass = 'text-sm font-medium text-foreground'
type CatalogFieldErrors = Partial<Record<'name' | 'category' | 'productType' | 'size' | 'price' | 'advanced', string>>
const SINGLE_SIZE_ERROR = 'Pilih ukuran produk.'
const SINGLE_PRICE_ERROR = 'Harga jual harus lebih dari Rp0.'

export const CatalogItemFormSheet: FC<CatalogItemFormSheetProps> = ({
  open,
  onClose,
  product,
  categoryOptions,
  arrangementTypeOptions,
  onCreate,
  onUpdate,
}) => {
  const sizeGuideTemplates = useCatalogStore((state) => state.sizeGuideTemplates)
  const isEditMode = Boolean(product)
  const defaultCategory = categoryOptions[0] ?? ''

  const initial = useMemo(
    () => product ? formFromProduct(product, useCatalogStore.getState().sizeGuideTargets) : emptyForm(defaultCategory),
    [product?.id, defaultCategory],
  )
  const [baseline, setBaseline] = useState<CatalogFormState>(initial)
  const [form, setForm] = useState<CatalogFormState>(initial)
  const [sourceAtOpen, setSourceAtOpen] = useState(productFingerprint(product))
  const [errors, setErrors] = useState<string[]>([])
  const [fieldErrors, setFieldErrors] = useState<CatalogFieldErrors>({})
  const [variantErrorIndexes, setVariantErrorIndexes] = useState<Set<number>>(new Set())
  const validationSummaryRef = useRef<HTMLDivElement | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [activeTab, setActiveTab] = useState<'info' | 'variants'>('info')
  const [isSaving, setIsSaving] = useState(false)

  const usableSizeTemplates = useMemo(
    () => sizeGuideTemplates.filter((template) => template.sizes.some((size) => size.isActive !== false)),
    [sizeGuideTemplates],
  )
  // The product picks its size chart directly; Arrangement Type is only a label.
  const sizeTemplate = sizeGuideTemplates.find((template) => template.id === form.sizeTemplateId)
  const sizeTemplateSizeIds = new Set(sizeTemplate?.sizes.map((size) => size.id) ?? [])
  // Keep the product's current chart selectable even if it no longer has active sizes.
  const sizeTemplateOptions = sizeTemplate && !usableSizeTemplates.includes(sizeTemplate)
    ? [...usableSizeTemplates, sizeTemplate]
    : usableSizeTemplates

  useEffect(() => {
    if (!open) return
    const next = product ? formFromProduct(product, useCatalogStore.getState().sizeGuideTargets) : emptyForm(defaultCategory)
    setBaseline(structuredClone(next))
    setForm(structuredClone(next))
    setSourceAtOpen(productFingerprint(product))
    setErrors([])
    setFieldErrors({})
    setVariantErrorIndexes(new Set())
    setConfirmClose(false)
    setActiveTab('info')
    setIsSaving(false)
  }, [open, product?.id, defaultCategory])

  const infoDirty = detailFingerprint(form) !== detailFingerprint(baseline)
  const variantsDirty = variantFingerprint(form) !== variantFingerprint(baseline)
  const isDirty = infoDirty || variantsDirty
  const sourceChanged = isEditMode && sourceAtOpen !== productFingerprint(product)

  useEffect(() => {
    if (!open || !isDirty || typeof window === 'undefined') return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty, open])

  const handleClose = () => {
    if (isSaving) return
    if (isDirty) setConfirmClose(true)
    else onClose()
  }

  if (!open) return null

  const updateVariant = (index: number, patch: Partial<VariantRow>) => {
    setForm((previous) => ({
      ...previous,
      variants: previous.variants.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row),
    }))
  }
  const addVariantRow = (variant: VariantRow = emptyVariantRow()) => {
    setForm((previous) => ({ ...previous, variants: [...previous.variants, variant] }))
  }
  /** One-size products edit their only variant from the main form. */
  const updateSingleVariant = (patch: Partial<VariantRow>, sizeTemplateId?: string) => {
    setForm((previous) => previous.variants.length > 1 ? previous : {
      ...previous,
      sizeTemplateId: sizeTemplateId ?? previous.sizeTemplateId,
      variants: [{ ...(previous.variants[0] ?? emptyVariantRow()), ...patch }],
    })
  }
  const removeVariantRow = (index: number) => {
    setForm((previous) => ({ ...previous, variants: previous.variants.filter((_, rowIndex) => rowIndex !== index) }))
  }

  const focusValidationIssue = (error: string) => {
    const variantMatch = /^Varian (\d+)/.exec(error)
    const variantIndex = variantMatch ? Number.parseInt(variantMatch[1], 10) - 1 : null
    const target = error === 'Product name is required.'
      ? { tab: 'info' as const, id: 'catalog-product-name' }
      : error === 'Primary moment is required.'
        ? { tab: 'info' as const, id: 'catalog-product-category' }
        : error === 'Arrangement type is required.'
          ? { tab: 'info' as const, id: 'catalog-product-type' }
          : error === SINGLE_SIZE_ERROR
            ? { tab: 'info' as const, id: 'catalog-single-size' }
          : error === SINGLE_PRICE_ERROR
            ? { tab: 'info' as const, id: 'catalog-single-price' }
          : /^(Berat kirim|Stok) /.test(error)
            ? { tab: 'info' as const, id: 'catalog-advanced' }
          : /^(Foto katalog|Maksimal \d+ foto)/.test(error)
            ? { tab: 'info' as const, id: 'catalog-photos' }
          : /template ukuran/i.test(error) && variantIndex === null
            ? { tab: 'variants' as const, id: 'catalog-size-template' }
          : {
              tab: 'variants' as const,
              id: variantIndex !== null && variantIndex >= 0
                ? 'catalog-variant-' + variantIndex
                : 'catalog-variants-section',
            }

    setActiveTab(target.tab)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const element = document.getElementById(target.id)
        if (typeof element?.scrollIntoView === 'function') {
          element.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }
        element?.focus()
      })
    })
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (isSaving) return

    if (sourceChanged) {
      setErrors(['Produk berubah dari sumber data setelah editor dibuka. Tutup editor, buka ulang produk, lalu terapkan perubahan pada versi terbaru.'])
      return
    }

    const nextErrors: string[] = []
    const nextFieldErrors: CatalogFieldErrors = {}
    let hasVariantError = false
    const nextVariantErrorIndexes = new Set<number>()

    if (!form.name.trim()) {
      nextFieldErrors.name = 'Product name is required.'
      nextErrors.push(nextFieldErrors.name)
    }
    if (!form.category) {
      nextFieldErrors.category = 'Primary moment is required.'
      nextErrors.push(nextFieldErrors.category)
    }
    if (!form.productType.trim()) {
      nextFieldErrors.productType = 'Arrangement type is required.'
      nextErrors.push(nextFieldErrors.productType)
    }
    const shippingWeight = Number(form.shippingWeightG)
    if (form.shipsNationwide && (!Number.isInteger(shippingWeight) || shippingWeight < 1 || shippingWeight > 50000)) {
      nextFieldErrors.advanced = 'Berat kirim harus angka bulat 1–50.000 gram.'
      nextErrors.push(nextFieldErrors.advanced)
    }
    if (form.stockQty.trim() !== '' && (!/^\d+$/.test(form.stockQty.trim()) || Number(form.stockQty) > 100000)) {
      nextFieldErrors.advanced = 'Stok harus angka bulat 0 atau lebih, atau dikosongkan (tidak dibatasi).'
      nextErrors.push(nextFieldErrors.advanced)
    }
    // An active product needs a default photo; extra slide photos are allowed (up to 5).
    if (form.availability === 'active' && form.images.length === 0) {
      nextErrors.push('Foto katalog default wajib diisi untuk produk aktif.')
    }
    // The database caps a product at 5 photos in total, size photos included.
    const sizePhotoCount = form.variants.filter((row) =>
      row.images.length > 0 && !isSizePhotoReplaced(form.images, row.images, form.variants.length)).length
    if (form.images.length + sizePhotoCount > CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT) {
      nextErrors.push('Maksimal ' + CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT + ' foto per produk, termasuk foto ukuran. Hapus beberapa foto dulu.')
    }
    const chartChanged = form.sizeTemplateId !== baseline.sizeTemplateId
    // An existing product that never had a chart can still be saved for other edits.
    const oneSize = form.variants.length <= 1
    const missingTemplate = !sizeTemplate && (!isEditMode || baseline.sizeTemplateId !== '')
    if (oneSize) {
      const row = form.variants[0]
      const price = Number.parseInt(row?.price ?? '', 10)
      if (missingTemplate || !row?.size.trim() || (
        row.status === 'active' && sizeTemplate
        && (!row.sizeOptionId || !sizeTemplateSizeIds.has(row.sizeOptionId))
        && variantNeedsChartSize(row, baseline.variants, chartChanged)
      )) {
        nextFieldErrors.size = SINGLE_SIZE_ERROR
        nextErrors.push(SINGLE_SIZE_ERROR)
      }
      if (!Number.isFinite(price) || price <= 0) {
        nextFieldErrors.price = SINGLE_PRICE_ERROR
        nextErrors.push(SINGLE_PRICE_ERROR)
      }
    } else if (missingTemplate) {
      nextErrors.push(usableSizeTemplates.length > 0
        ? 'Pilih template ukuran untuk produk ini.'
        : 'Buat template ukuran terlebih dahulu di Template ukuran.')
      hasVariantError = true
    }

    const seenSizeOptionIds = new Set<string>()
    const parsedVariants: NewCatalogVariantInput[] = []
    form.variants.forEach((row, index) => {
      const label = 'Varian ' + (index + 1)
      if (!oneSize && !row.size.trim()) {
        nextErrors.push(label + ': ukuran wajib tersedia.')
        nextVariantErrorIndexes.add(index)
        hasVariantError = true
      }
      if (row.sizeOptionId) {
        if (seenSizeOptionIds.has(row.sizeOptionId)) {
          nextErrors.push(label + ': ukuran template yang sama tidak boleh dipakai dua kali.')
          nextVariantErrorIndexes.add(index)
          hasVariantError = true
        }
        seenSizeOptionIds.add(row.sizeOptionId)
      }

      const price = Number.parseInt(row.price, 10)
      if (!oneSize && (!Number.isFinite(price) || price <= 0)) {
        nextErrors.push(label + ': harga jual harus lebih dari Rp0.')
        nextVariantErrorIndexes.add(index)
        hasVariantError = true
      }

      const costParsed = row.cost.trim() ? Number.parseInt(row.cost, 10) : undefined
      if (costParsed !== undefined && (!Number.isFinite(costParsed) || costParsed < 0)) {
        nextErrors.push(label + ': cost tidak valid.')
        nextVariantErrorIndexes.add(index)
        hasVariantError = true
      }

      if (
        !oneSize
        && row.status === 'active'
        && sizeTemplate
        && (!row.sizeOptionId || !sizeTemplateSizeIds.has(row.sizeOptionId))
        && variantNeedsChartSize(row, baseline.variants, chartChanged)
      ) {
        nextErrors.push(label + ': varian aktif harus memakai ukuran dari template ' + sizeTemplate.name + '.')
        nextVariantErrorIndexes.add(index)
        hasVariantError = true
      }

      const flowerRecipe = row.flowerRecipe.map((item, recipeIndex) => {
        const quantity = Number.parseFloat(item.quantity)
        if (!item.flowerName.trim()) {
          nextErrors.push(label + ', bunga ' + (recipeIndex + 1) + ': nama bunga wajib diisi.')
          nextVariantErrorIndexes.add(index)
          hasVariantError = true
        }
        if (!Number.isFinite(quantity) || quantity <= 0) {
          nextErrors.push(label + ', bunga ' + (recipeIndex + 1) + ': jumlah harus lebih dari 0.')
          nextVariantErrorIndexes.add(index)
          hasVariantError = true
        }
        return { id: item.id, flowerName: item.flowerName.trim(), quantity, unit: item.unit }
      }).filter((item) => item.flowerName && Number.isFinite(item.quantity) && item.quantity > 0)

      const sizePhotoReplaced = isSizePhotoReplaced(form.images, row.images, form.variants.length)
      const variantImages = (sizePhotoReplaced ? [] : row.images.slice(0, CATALOG_EDITOR_IMAGE_MAX_COUNT)).map((image, imageIndex) => ({
        ...image,
        altText: (form.name.trim() || 'Produk') + ' ' + row.size.trim(),
        sortOrder: imageIndex,
        isPrimary: imageIndex === 0,
      }))

      if (row.size.trim() && Number.isFinite(price) && price > 0) {
        parsedVariants.push({
          sizeOptionId: row.sizeOptionId,
          size: row.size.trim(),
          images: variantImages,
          price,
          cost: costParsed,
          status: row.status,
          flowerRecipe,
          ...(row.id ? { id: row.id } : {}),
          ...(row.sku ? { sku: row.sku } : {}),
        })
      }
    })

    const allUnavailable = oneSize
      ? form.variants[0]?.status === 'inactive'
      : !parsedVariants.some((variant) => variant.status === 'active')
    if (allUnavailable) {
      nextErrors.push('Minimal satu varian harus berstatus Dijual.')
      form.variants.forEach((_, index) => nextVariantErrorIndexes.add(index))
      hasVariantError = true
    }

    setErrors([...new Set(nextErrors)])
    setFieldErrors(nextFieldErrors)
    setVariantErrorIndexes(nextVariantErrorIndexes)
    if (nextErrors.length > 0) {
      setActiveTab(Object.keys(nextFieldErrors).length > 0 ? 'info' : hasVariantError ? 'variants' : 'info')
      window.requestAnimationFrame(() => validationSummaryRef.current?.focus())
      return
    }

    const collection = form.collectionSeries.trim()
    // Customers see exactly the typed name. Collection / Series is no longer editable
    // here; the saved value is passed through unchanged.
    const customerFacingName = form.name.trim()
    const normalizedImages = form.images.slice(0, CATALOG_EDITOR_PRODUCT_IMAGE_MAX_COUNT).map((image, index) => ({
      ...image,
      altText: customerFacingName,
      sortOrder: index,
      isPrimary: index === 0,
    }))
    const imageAliases = getCatalogProductImageAliases(normalizedImages)

    const common = {
      name: customerFacingName,
      description: form.description.trim() || undefined,
      category: form.category,
      occasionTags: [...new Set([form.category, ...form.occasionTags])],
      productType: form.productType.trim() || undefined,
      collectionSeries: collection || undefined,
      pricingType: form.pricingType,
      orderType: form.orderType,
      material: form.material,
      images: normalizedImages,
      ...imageAliases,
      isCustomizable: form.isCustomizable === 'yes',
      requiresCar: form.requiresCar,
      shipsNationwide: form.material !== 'fresh' && form.shipsNationwide,
      shippingWeightG: Number.isInteger(Number(form.shippingWeightG)) && Number(form.shippingWeightG) > 0 ? Number(form.shippingWeightG) : 1000,
      stockQty: form.stockQty.trim() === '' ? null : Number(form.stockQty.trim()),
      isActive: form.availability === 'active',
      variants: parsedVariants,
    }

    setIsSaving(true)
    try {
      const sizeChart = { sizeTemplateId: form.sizeTemplateId }
      const result = isEditMode && product
        ? await onUpdate({ productId: product.id, ...common }, sizeChart)
        : await onCreate(common, sizeChart)
      if (result === false) {
        setErrors(['Perubahan belum tersimpan. Periksa pesan sinkronisasi Katalog, lalu coba lagi.'])
        return
      }
      onClose()
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Produk gagal disimpan. Coba lagi.'])
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <AppSheet
        open={open}
        onOpenChange={(nextOpen) => { if (!nextOpen) handleClose() }}
        size="workspace"
        title={
          <span className="inline-flex items-center gap-2">
            {isEditMode ? 'Edit produk' : 'Tambah produk'}
            {isDirty ? <span className="rounded-full bg-warning/10 px-2 py-1 text-2xs font-semibold text-warning">Belum disimpan</span> : null}
          </span>
        }
        description="Data baru tersimpan saat tombol Simpan dipilih."
        contentClassName="h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92vh]"
        headerClassName="shrink-0 border-b border-border/70 pb-4"
      >
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as 'info' | 'variants')} className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-border/70 bg-surface-card px-0.5 py-2">
              <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
                <TabsTrigger value="info">
                  Informasi Produk{infoDirty || (variantsDirty && form.variants.length <= 1) ? <span className="ml-2 size-2 rounded-full bg-warning" aria-label="Informasi produk berubah" /> : null}
                </TabsTrigger>
                <TabsTrigger value="variants">
                  Varian & Ukuran{variantsDirty ? <span className="ml-2 size-2 rounded-full bg-warning" aria-label="Varian berubah" /> : null}
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-0.5 py-4 sm:px-1">
              {sourceChanged ? (
                <div className="mb-4 rounded-xl border border-warning/25 bg-warning/5 px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">Data produk berubah di sesi lain</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Draf ini tidak ditimpa otomatis. Tutup dan buka ulang editor sebelum menyimpan agar perubahan terbaru tidak tertimpa.</p>
                </div>
              ) : null}
              <ValidationSummary errors={errors} summaryRef={validationSummaryRef} onErrorClick={focusValidationIssue} />

              <TabsContent value="info" className="mt-0">
                <FormSection title="Informasi produk">
                  <CatalogProductDetailsSection
                    form={form}
                    product={product}
                    categoryOptions={categoryOptions}
                    arrangementTypeOptions={arrangementTypeOptions}
                    setForm={setForm}
                    readOnlyInputClass={readOnlyInputClass}
                    labelClass={labelClass}
                    fieldErrors={fieldErrors}
                    advancedOpenByDefault={hasAdvancedSettings(baseline)}
                    priceSize={(
                      <CatalogPriceSizeFields
                        variants={form.variants}
                        sizeTemplateId={form.sizeTemplateId}
                        sizeTemplates={sizeTemplateOptions}
                        onChange={updateSingleVariant}
                        onOpenVariants={() => setActiveTab('variants')}
                        sizeError={fieldErrors.size}
                        priceError={fieldErrors.price}
                        labelClass={labelClass}
                        inputClass={catalogInputClass}
                      />
                    )}
                  />
                </FormSection>
              </TabsContent>

              <TabsContent value="variants" className="mt-0">
                <FormSection
                  title="Varian & ukuran"
                  description="Pilih template ukuran, lalu tambahkan ukuran yang dijual."
                >
                  <label className="mb-4 block space-y-1.5">
                    <span className={labelClass}>Template ukuran</span>
                    <select
                      id="catalog-size-template"
                      value={form.sizeTemplateId}
                      onChange={(event) => {
                        const templateId = event.target.value
                        const nextTemplate = sizeGuideTemplates.find((template) => template.id === templateId)
                        setForm((previous) => ({
                          ...previous,
                          sizeTemplateId: templateId,
                          variants: nextTemplate ? remapVariantsToSizeChart(previous.variants, nextTemplate) : previous.variants,
                        }))
                      }}
                      className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground"
                    >
                      <option value="">Pilih template ukuran</option>
                      {sizeTemplateOptions.map((template) => (
                        <option key={template.id} value={template.id}>
                          {template.name} · {template.sizes.filter((size) => size.isActive !== false).map((size) => size.name).join(', ')}
                        </option>
                      ))}
                    </select>
                    {usableSizeTemplates.length === 0 ? (
                      <span className="block text-xs text-muted-foreground">Belum ada template ukuran dengan ukuran aktif. Buat dulu di Template ukuran.</span>
                    ) : null}
                  </label>
                  <div id="catalog-variants-section" tabIndex={-1} className="focus-visible:outline-none">
                  <CatalogVariantsSection
                    variants={form.variants}
                    sizeTemplate={sizeTemplate}
                    updateVariant={updateVariant}
                    addVariant={addVariantRow}
                    removeVariant={removeVariantRow}
                    productName={form.name}
                    validationErrorIndexes={variantErrorIndexes}
                  />
                  </div>
                </FormSection>
              </TabsContent>
            </div>
          </Tabs>

          <ActionFooter className="shrink-0 border-t border-border bg-card pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" onClick={handleClose} disabled={isSaving} className="inline-flex h-11 w-full items-center justify-center rounded-full px-[18px] text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 sm:w-auto">Batal</button>
            <button type="submit" disabled={isSaving || sourceChanged} className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-[18px] text-sm font-semibold text-primary-foreground shadow-ios-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
              {isSaving ? 'Menyimpan…' : isEditMode ? 'Simpan perubahan' : 'Simpan produk'}
            </button>
          </ActionFooter>
        </form>
      </AppSheet>

      <ConfirmActionDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Buang perubahan?"
        description="Perubahan draf produk yang belum disimpan akan hilang. Foto yang baru dipilih belum diunggah ke server."
        confirmLabel="Buang perubahan"
        cancelLabel="Lanjut edit"
        destructive
        onConfirm={onClose}
      />
    </>
  )
}

export default CatalogItemFormSheet
