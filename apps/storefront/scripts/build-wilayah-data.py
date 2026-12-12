#!/usr/bin/env python3
"""Build the checkout address lists (kota/kabupaten -> kecamatan -> kelurahan/desa
with kode pos) per shipping zone, into public/wilayah/<zone>.json.

Sources (download them first, then pass their paths):
  - idn-area-data (npm, ODbL): data/regencies.csv, districts.csv, villages.csv
    Kemendagri codes and names, 38 provinces.
  - sooluh/kodepos (GitHub, Apache-2.0): data/kodepos.json, kode pos per desa.

Usage: python3 build-wilayah-data.py <idn-area-data/data> <kodepos.json> <out dir>
"""
import csv, json, os, re, sys, collections

AREA, KODEPOS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

# Shipping zones (public.shipping_zones) -> province code, plus regency
# filters for the zones that split a province.
BODEBEK = {'32.01', '32.71', '32.76', '32.16', '32.75'}
TANGERANG = {'36.03', '36.71', '36.74'}
ZONES = {
  'dki-jakarta': ('31', None, None),
  'bodebek': ('32', BODEBEK, None),
  'jawa-barat': ('32', None, BODEBEK),
  'tangerang-raya': ('36', TANGERANG, None),
  'banten': ('36', None, TANGERANG),
  'jawa-tengah': ('33', None, None),
  'di-yogyakarta': ('34', None, None),
  'jawa-timur': ('35', None, None),
  'lampung': ('18', None, {'18.71'}),
  'sumatera-selatan': ('16', None, None),
  'bengkulu': ('17', None, None),
  'jambi': ('15', None, None),
  'sumatera-barat': ('13', None, None),
  'bangka-belitung': ('19', None, None),
  'kepri-batam': ('21', {'21.71'}, None),
  'kepri-lainnya': ('21', None, {'21.71'}),
  'riau': ('14', None, None),
  'sumatera-utara': ('12', None, None),
  'aceh': ('11', None, None),
  'bali': ('51', None, None),
  'ntb': ('52', None, None),
  'ntt': ('53', None, None),
  'kalimantan-barat': ('61', None, None),
  'kalimantan-tengah': ('62', None, None),
  'kalimantan-selatan': ('63', None, None),
  'kalimantan-timur': ('64', None, None),
  'kalimantan-utara': ('65', None, None),
  'sulawesi-utara': ('71', None, None),
  'sulawesi-tengah': ('72', None, None),
  'sulawesi-selatan': ('73', None, None),
  'sulawesi-tenggara': ('74', None, None),
  'gorontalo': ('75', None, None),
  'sulawesi-barat': ('76', None, None),
  'maluku': ('81', None, None),
  'maluku-utara': ('82', None, None),
  'papua': ('91', None, None),
  'papua-barat': ('92', None, None),
  'papua-selatan': ('93', None, None),
  'papua-tengah': ('94', None, None),
  'papua-pegunungan': ('95', None, None),
  'papua-barat-daya': ('96', None, None),
}

def rows(name):
    with open(os.path.join(AREA, name), newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))

def norm(text):
    text = re.sub(r'^(kabupaten|kota|kab\.)\s+', '', text.strip().lower())
    return re.sub(r'[^a-z0-9]', '', text)

regencies = rows('regencies.csv')
districts = rows('districts.csv')
villages = rows('villages.csv')
provinces = {r['code']: r['name'] for r in rows('provinces.csv')}

# Kode pos: by (province, kecamatan, desa); fall back to the kecamatan's most common code.
postal_by_village = {}
postal_by_district = collections.defaultdict(collections.Counter)
for entry in json.load(open(KODEPOS, encoding='utf-8')):
    province, district, village = norm(entry['province']), norm(entry['district']), norm(entry['village'])
    code = str(entry['code']).zfill(5)
    postal_by_village.setdefault((province, district, village), code)
    postal_by_district[(province, district)][code] += 1

province_alias = {'daerahkhususibukotajakarta': 'dkijakarta'}
def province_key(code):
    key = norm(provinces[code])
    return province_alias.get(key, key)

districts_by_regency = collections.defaultdict(list)
for d in districts:
    districts_by_regency[d['regency_code']].append(d)
villages_by_district = collections.defaultdict(list)
for v in villages:
    villages_by_district[v['district_code']].append(v)

stats = collections.Counter()
os.makedirs(OUT, exist_ok=True)
for zone, (province, only, without) in ZONES.items():
    pkey = province_key(province)
    out = []
    for r in sorted((r for r in regencies if r['province_code'] == province), key=lambda r: r['name']):
        if only and r['code'] not in only: continue
        if without and r['code'] in without: continue
        ds = []
        for d in sorted(districts_by_regency[r['code']], key=lambda d: d['name']):
            dkey = norm(d['name'])
            fallback = postal_by_district.get((pkey, dkey))
            fallback_code = fallback.most_common(1)[0][0] if fallback else ''
            vs = []
            for v in sorted(villages_by_district[d['code']], key=lambda v: v['name']):
                code = postal_by_village.get((pkey, dkey, norm(v['name'])))
                stats['exact' if code else ('district' if fallback_code else 'none')] += 1
                vs.append([v['name'], code or fallback_code])
            ds.append({'name': d['name'], 'villages': vs})
        out.append({'name': r['name'], 'districts': ds})
    with open(os.path.join(OUT, f'{zone}.json'), 'w', encoding='utf-8') as f:
        json.dump({'zone': zone, 'regencies': out}, f, ensure_ascii=False, separators=(',', ':'))
print(dict(stats))
