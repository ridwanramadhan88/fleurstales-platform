/**
 * Curated lookbook photos per seasonal occasion (Owner's selection, 4:5).
 * When an occasion has curated photos they replace the automatic lookbook
 * (product slides). productId links a photo to its product; without one the
 * photo scrolls to the product list.
 */
import christmasCollection from '../../assets/seasonal-lookbook/christmas/01-koleksi.jpg'
import christmasXmasTree from '../../assets/seasonal-lookbook/christmas/02-xmas-tree.jpg'
import christmasDeerVase from '../../assets/seasonal-lookbook/christmas/03-deer-vase.jpg'
import christmasDeerBasket from '../../assets/seasonal-lookbook/christmas/04-deer-basket.jpg'
import christmasWineBox from '../../assets/seasonal-lookbook/christmas/05-wine-box.jpg'
import type { LookbookShot } from './SeasonalLookbook'

const CURATED: Record<string, LookbookShot[]> = {
  christmas: [
    { key: 'xmas-collection', url: christmasCollection, productId: '', productName: 'Christmas collection' },
    { key: 'xmas-tree', url: christmasXmasTree, productId: 'XMS-000006', productName: 'Xmas Tree' },
    { key: 'xmas-deer-vase', url: christmasDeerVase, productId: 'XMS-000007', productName: 'Deer Vase L' },
    { key: 'xmas-deer-basket', url: christmasDeerBasket, productId: 'XMS-000008', productName: 'Deer Basket' },
    { key: 'xmas-wine-box', url: christmasWineBox, productId: 'XMS-000002', productName: 'Wine Box' },
  ],
}

export const getCuratedLookbookShots = (occasionName: string): LookbookShot[] | null =>
  CURATED[occasionName.trim().toLowerCase()] ?? null
