# Daftar wilayah checkout (Kirim ekspedisi)

One file per shipping zone (`public.shipping_zones.id`): kota/kabupaten →
kecamatan → kelurahan/desa with kode pos. Built by
`apps/storefront/scripts/build-wilayah-data.py`.

Sources and licences:

- Regions and names: [idn-area-data](https://github.com/fityannugroho/idn-area-data)
  (Kemendagri codes, 38 provinces), Open Database License (ODbL) 1.0.
  These derived files are shared under the same licence.
- Kode pos: [sooluh/kodepos](https://github.com/sooluh/kodepos), Apache License 2.0.

Kode pos is matched per kelurahan/desa (about 97% exact); the rest use the
kecamatan's most common code or stay empty for the customer to type.
