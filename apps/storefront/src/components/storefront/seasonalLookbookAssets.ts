/**
 * Curated lookbook photos per seasonal occasion (Owner's selection, 4:5).
 * When an occasion has curated photos they replace the automatic lookbook
 * (product slides). productId links a photo to its product; without one the
 * photo scrolls to the product list.
 */
import christmasCollection from '../../assets/seasonal-lookbook/christmas/01-koleksi.jpg'
import christmasEarlyBird from '../../assets/seasonal-lookbook/christmas/01-koleksi-early-bird.jpg'
import christmasBulkOrder from '../../assets/seasonal-lookbook/christmas/02-xmas-tree-bulk-order.jpg'
import christmasDeerVase from '../../assets/seasonal-lookbook/christmas/03-deer-vase.jpg'
import christmasDeerBasket from '../../assets/seasonal-lookbook/christmas/04-deer-basket.jpg'
import christmasWineBox from '../../assets/seasonal-lookbook/christmas/05-wine-box.jpg'
import type { LookbookShot } from './SeasonalLookbook'

/** Early Bird 10% runs through 20 Dec 2026 (WIB); afterwards the plain photo returns. */
const EARLY_BIRD_ENDS_AT = Date.parse('2026-12-21T00:00:00+07:00')

const christmasShots = (now: number): LookbookShot[] => [
  now < EARLY_BIRD_ENDS_AT
    ? { key: 'xmas-early-bird', url: christmasEarlyBird, productId: '', productName: 'Christmas collection', alt: 'Early Bird 10%, promo s/d 20 Desember' }
    : { key: 'xmas-collection', url: christmasCollection, productId: '', productName: 'Christmas collection' },
  { key: 'xmas-bulk-order', url: christmasBulkOrder, productId: 'XMS-000006', productName: 'Xmas Tree', alt: 'Bulk Order, Lebih Hemat! Ekstra 5% pakai XMAS5, ekstra 10% pakai XMAS10' },
  { key: 'xmas-deer-vase', url: christmasDeerVase, productId: 'XMS-000007', productName: 'Deer Vase L' },
  { key: 'xmas-deer-basket', url: christmasDeerBasket, productId: 'XMS-000008', productName: 'Deer Basket' },
  { key: 'xmas-wine-box', url: christmasWineBox, productId: 'XMS-000002', productName: 'Wine Box' },
]

const CURATED: Record<string, (now: number) => LookbookShot[]> = {
  christmas: christmasShots,
}

export const getCuratedLookbookShots = (occasionName: string, now = Date.now()): LookbookShot[] | null =>
  CURATED[occasionName.trim().toLowerCase()]?.(now) ?? null
