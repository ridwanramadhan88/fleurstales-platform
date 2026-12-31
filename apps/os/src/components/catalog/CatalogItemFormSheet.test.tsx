import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useUiLanguage } from '../../i18n/uiLanguage'
import { useUserStore } from '../../store/userStore'
import { useCatalogStore } from '../../store/catalogStore'
import type { CatalogProduct, CatalogSizeGuideTemplate } from '../../store/catalogStoreTypes'
import { CatalogItemFormSheet } from './CatalogItemFormSheet'

const chart: CatalogSizeGuideTemplate = {
  id: 'guide-bouquet', name: 'Bouquet Standard', imageUrl: '', byteSize: 0, width: 800, height: 800,
  createdAt: '2026-10-03T00:00:00.000Z', updatedAt: '2026-10-03T00:00:00.000Z',
  sizes: [{ id: 'bouquet-standard-medium', name: 'Medium', sortOrder: 0, isActive: true }],
}

// Mirrors production products whose older size was never linked to the chart.
const legacyProduct = (): CatalogProduct => ({
  id: 'catalog_rosy_grande_096',
  productId: 'BDY-000096',
  category: 'Birthday',
  productType: 'Bouquet',
  material: 'fresh',
  name: 'Rosy Grande',
  isActive: true,
  images: [{ id: 'img-1', url: 'https://cdn.test/rosy.jpg', storagePath: 'catalog/rosy.jpg', sortOrder: 0, isPrimary: true }],
  variants: [{
    id: 'var-rosy-xl',
    sku: 'BDY-ROSY-XL',
    size: 'XL',
    price: 900000,
    status: 'active',
    images: [],
    flowerRecipe: [{ id: 'rose', flowerName: 'Mawar', quantity: 50, unit: 'stem' }],
  }],
})

const renderEditor = (product: CatalogProduct, onUpdate = vi.fn(async () => true)) => {
  render(
    <CatalogItemFormSheet
      open
      onClose={() => undefined}
      product={product}
      categoryOptions={['Birthday']}
      arrangementTypeOptions={['Bouquet']}
      onCreate={vi.fn()}
      onUpdate={onUpdate}
    />,
  )
  return onUpdate
}

describe('Editing an existing product', () => {
  beforeEach(() => {
    useUiLanguage.setState({ language: 'id' })
    useUserStore.getState().setRole('owner')
    useCatalogStore.setState({
      products: [legacyProduct()],
      sizeGuideTemplates: [chart],
      sizeGuideTargets: [{ id: 't-rosy', templateId: chart.id, scope: 'product', productId: 'catalog_rosy_grande_096' }],
    })
  })

  it('saves a name change even when an older size was never linked to the chart', async () => {
    const user = userEvent.setup()
    const onUpdate = renderEditor(legacyProduct())

    const name = screen.getByDisplayValue('Rosy Grande')
    await user.clear(name)
    await user.type(name, 'Rosy Grande Deluxe')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ productId: 'catalog_rosy_grande_096', name: 'Rosy Grande Deluxe' }),
      { sizeTemplateId: 'guide-bouquet' },
    )
  })

  it('saves an active product that has slide photos besides the default photo', async () => {
    const product = {
      ...legacyProduct(),
      images: [
        { id: 'img-1', url: 'https://cdn.test/rosy.jpg', storagePath: 'catalog/rosy.jpg', sortOrder: 0, isPrimary: true },
        { id: 'img-2', url: 'https://cdn.test/rosy-2.jpg', storagePath: 'catalog/rosy-2.jpg', sortOrder: 1, isPrimary: false },
      ],
    }
    useCatalogStore.setState({ products: [product] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(product)

    const name = screen.getByDisplayValue('Rosy Grande')
    await user.clear(name)
    await user.type(name, 'Rosy Two Photos')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))

    expect(screen.queryByText('Foto katalog default wajib diisi untuk produk aktif.')).not.toBeInTheDocument()
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rosy Two Photos' }), expect.anything())
  })

  it('saves a name change for a product that has no size chart yet', async () => {
    useCatalogStore.setState({ sizeGuideTargets: [] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(legacyProduct())

    const name = screen.getByDisplayValue('Rosy Grande')
    await user.clear(name)
    await user.type(name, 'Rosy')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))

    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rosy' }), { sizeTemplateId: '' })
  })

  it('saves the name exactly as typed without adding the collection in front', async () => {
    const product = { ...legacyProduct(), name: 'Thumbelina - Baby Thumbelina', collectionSeries: 'Thumbelina' }
    useCatalogStore.setState({ products: [product] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(product)

    const name = screen.getByDisplayValue('Thumbelina - Baby Thumbelina')
    await user.clear(name)
    await user.type(name, 'Baby Thumbelina')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Baby Thumbelina', collectionSeries: 'Thumbelina' }),
      { sizeTemplateId: 'guide-bouquet' },
    )
  })

  const withPhotos = (catalogPath: string, sizeCount = 1): CatalogProduct => {
    const base = legacyProduct()
    const sizePhoto = { id: 'img-size', url: 'https://cdn.test/size.jpg', storagePath: 'catalog/size.jpg', sortOrder: 0, isPrimary: true }
    return {
      ...base,
      images: [{ id: 'img-1', url: `https://cdn.test/${catalogPath}`, storagePath: catalogPath, sortOrder: 0, isPrimary: true }],
      variants: Array.from({ length: sizeCount }, (_, index) => ({
        ...base.variants[0]!, id: `var-${index}`, size: `S${index}`, flowerRecipe: [], images: [{ ...sizePhoto, id: `img-size-${index}` }],
      })),
    }
  }
  const save = async (product: CatalogProduct, before?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>) => {
    useCatalogStore.setState({ products: [product] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(product)
    await before?.(user)
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(onUpdate).toHaveBeenCalledTimes(1)
    return (onUpdate.mock.calls as unknown as Array<[{ variants: Array<{ images: unknown[]; flowerRecipe: unknown[] }> }]>)[0]![0].variants
  }

  it('drops the old size photo of a one-size product once its catalog photo is new, without a recipe', async () => {
    const variants = await save(withPhotos('catalog/new-hd.jpg'))
    expect(variants[0]).toMatchObject({ images: [], flowerRecipe: [] })
  })

  it('keeps an old size photo when the catalog photo was not replaced', async () => {
    const variants = await save(withPhotos('catalog/old.jpg'))
    expect(variants[0]!.images).toHaveLength(1)
  })

  it('lets staff remove the old size photo by hand', async () => {
    const variants = await save(withPhotos('catalog/old.jpg'), (user) => user.click(screen.getByRole('button', { name: 'Hapus foto ini' })))
    expect(variants[0]!.images).toEqual([])
  })

  it('never drops size photos of a multi-size product', async () => {
    const variants = await save(withPhotos('catalog/new-hd.jpg', 2))
    expect(variants.map((variant) => variant.images.length)).toEqual([1, 1])
  })

  it('explains the 5-photo limit instead of failing in the database', async () => {
    const product = withPhotos('catalog/old.jpg')
    product.images = Array.from({ length: 5 }, (_, index) => ({ ...product.images![0]!, id: `img-${index}`, url: `https://cdn.test/${index}.jpg`, storagePath: `catalog/${index}.jpg`, sortOrder: index, isPrimary: index === 0 }))
    useCatalogStore.setState({ products: [product] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(product)
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(screen.getByText(/Maksimal 5 foto per produk, termasuk foto ukuran/)).toBeInTheDocument()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('no longer shows Collection / Series', () => {
    renderEditor(legacyProduct())
    expect(screen.queryByText(/Collection|Koleksi/)).toBeNull()
  })

  it('edits the price of a one-size product in the main form, even when its older size is not linked', async () => {
    const user = userEvent.setup()
    const onUpdate = renderEditor(legacyProduct())
    const price = screen.getByLabelText('Harga jual · Wajib')
    expect(price).toHaveValue('900.000')
    await user.clear(price)
    await user.type(price, '950000')
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ variants: [expect.objectContaining({ id: 'var-rosy-xl', size: 'XL', price: 950000, sizeOptionId: undefined, flowerRecipe: [expect.objectContaining({ flowerName: 'Mawar' })] })] }),
      { sizeTemplateId: 'guide-bouquet' },
    )
  })

  it('leaves every other field alone when a product is saved unchanged', async () => {
    const product = { ...legacyProduct(), orderType: 'Custom' as const, pricingType: 'Starts From' as const, requiresCar: true, stockQty: 4 }
    useCatalogStore.setState({ products: [product] })
    const user = userEvent.setup()
    const onUpdate = renderEditor(product)
    // In-use advanced settings open by themselves.
    expect(screen.getByText('Wajib dikirim dengan mobil')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ orderType: 'Custom', pricingType: 'Starts From', requiresCar: true, stockQty: 4 }), expect.anything())
  })

  it('sends multi-size products to the sizes tab instead of showing one price', async () => {
    renderEditor(withPhotos('catalog/old.jpg', 2))
    expect(screen.queryByLabelText('Harga jual · Wajib')).toBeNull()
    expect(screen.getByText('2 ukuran, harga diatur per ukuran')).toBeInTheDocument()
  })

  it('creates a one-size product from the main form only', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn(async () => true)
    render(<CatalogItemFormSheet open onClose={() => undefined} categoryOptions={['Birthday']} arrangementTypeOptions={['Bouquet']} onCreate={onCreate} onUpdate={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Simpan produk' }))
    expect(screen.getAllByText('Harga jual harus lebih dari Rp0.').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pilih ukuran produk.').length).toBeGreaterThan(0)
    expect(screen.queryByText('Wajib dikirim dengan mobil')).toBeNull()
    expect(onCreate).not.toHaveBeenCalled()
  })
})
