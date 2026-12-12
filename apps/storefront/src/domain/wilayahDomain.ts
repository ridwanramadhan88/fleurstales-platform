/**
 * Checkout address lists for Kirim ekspedisi: kota/kabupaten -> kecamatan ->
 * kelurahan/desa with kode pos, one file per shipping zone in
 * public/wilayah/<zone>.json (built by scripts/build-wilayah-data.py from
 * Kemendagri codes and a kode pos list; see public/wilayah/README.md).
 */
export interface WilayahDistrict {
  name: string
  /** [kelurahan/desa, kode pos ('' when unknown)] */
  villages: Array<[string, string]>
}

export interface WilayahRegency {
  name: string
  districts: WilayahDistrict[]
}

export interface WilayahZone {
  zone: string
  regencies: WilayahRegency[]
}

export const findRegency = (data: WilayahZone | null, name: string): WilayahRegency | undefined =>
  data?.regencies.find((regency) => regency.name === name)

export const findDistrict = (regency: WilayahRegency | undefined, name: string): WilayahDistrict | undefined =>
  regency?.districts.find((district) => district.name === name)

/** Kode pos of a kelurahan/desa, or '' when the list has none. */
export const postalCodeFor = (district: WilayahDistrict | undefined, village: string): string =>
  district?.villages.find(([name]) => name === village)?.[1] ?? ''

/** The full street line sent with the order: street, then kelurahan/desa. */
export const composeExpeditionAddress = (street: string, village: string): string => {
  const line = street.trim()
  const place = village.trim()
  if (!place) return line
  if (line.toLowerCase().includes(place.toLowerCase())) return line
  return line ? `${line}, Kel./Desa ${place}` : `Kel./Desa ${place}`
}
