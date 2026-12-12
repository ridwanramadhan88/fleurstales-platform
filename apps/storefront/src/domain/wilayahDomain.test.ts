import { describe, expect, it } from 'vitest'
import { composeExpeditionAddress, findDistrict, findRegency, postalCodeFor, type WilayahZone } from './wilayahDomain'
import jakarta from '../../public/wilayah/dki-jakarta.json'
import lampung from '../../public/wilayah/lampung.json'
import bodebek from '../../public/wilayah/bodebek.json'
import jawaBarat from '../../public/wilayah/jawa-barat.json'

describe('checkout address lists', () => {
  it('fills the postal code from the village', () => {
    const regency = findRegency(jakarta as WilayahZone, 'Kota Administrasi Jakarta Selatan')
    const district = findDistrict(regency, 'Kebayoran Baru')
    expect(postalCodeFor(district, 'Gunung')).toBe('12120')
  })

  it('follows the shipping zones', () => {
    const names = (data: unknown) => (data as WilayahZone).regencies.map((regency) => regency.name)
    expect(names(lampung)).not.toContain('Kota Bandar Lampung')
    expect(names(bodebek)).toEqual(['Kabupaten Bekasi', 'Kabupaten Bogor', 'Kota Bekasi', 'Kota Bogor', 'Kota Depok'])
    expect(names(jawaBarat)).not.toContain('Kota Depok')
    expect(names(jawaBarat)).toContain('Kota Bandung')
  })

  it('adds the village to the street line once', () => {
    expect(composeExpeditionAddress('Jl. Melati 5', 'Gunung')).toBe('Jl. Melati 5, Kel./Desa Gunung')
    expect(composeExpeditionAddress('Jl. Melati 5, Gunung', 'Gunung')).toBe('Jl. Melati 5, Gunung')
    expect(composeExpeditionAddress('Jl. Melati 5', '')).toBe('Jl. Melati 5')
  })
})
