import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useUiLanguage } from '../../i18n/uiLanguage'
import type { CatalogProduct } from '../../store/catalogStoreTypes'
import { CatalogProductDetailSheet } from './CatalogProductDetailSheet'

const photo = (id: string) => ({ id, url: `https://cdn.test/${id}.jpg`, storagePath: `p/${id}.jpg`, sortOrder: 0, isPrimary: true })
const product = (patch: Partial<CatalogProduct> = {}): CatalogProduct => ({
  id: 'p1', productId: 'BDY-1', category: 'Birthday', productType: 'Bouquet', material: 'artificial', name: 'Rosy', isActive: true,
  images: [photo('main')],
  variants: [{ id: 'v1', sku: 'S', size: 'Small', price: 100000, status: 'active', images: [photo('small')], flowerRecipe: [] }],
  ...patch,
})
const show = (item: CatalogProduct) => render(
  <CatalogProductDetailSheet open product={item} formatter={new Intl.NumberFormat('id-ID')} onClose={() => undefined} onEditRequest={() => undefined} onToggleActive={() => undefined} />,
)

describe('Product detail', () => {
  beforeEach(() => useUiLanguage.setState({ language: 'id' }))

  it('shows size photos after the catalog photo, with their size', async () => {
    show(product())
    expect(screen.queryByText(/Foto ukuran/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'View product photo 2' }))
    expect(screen.getByText('Foto ukuran · Small')).toBeInTheDocument()
  })

  it('shows stock and shipping', () => {
    show(product({ stockQty: 0, requiresCar: true, shipsNationwide: true, shippingWeightG: 1500 }))
    expect(screen.getByText('Habis')).toBeInTheDocument()
    expect(screen.getByText('Wajib mobil')).toBeInTheDocument()
    expect(screen.getByText('Bisa · 1.500 gram')).toBeInTheDocument()
  })

  it('shows unlimited stock and never offers nationwide shipping for fresh flowers', () => {
    show(product({ stockQty: null, material: 'fresh', shipsNationwide: true }))
    expect(screen.getByText('Tidak dibatasi')).toBeInTheDocument()
    expect(screen.getByText('Tidak')).toBeInTheDocument()
  })

  it('still opens a product without any photo', () => {
    show(product({ images: [], variants: [{ ...product().variants[0]!, images: undefined }] }))
    expect(screen.getByText('Rosy')).toBeInTheDocument()
  })
})
