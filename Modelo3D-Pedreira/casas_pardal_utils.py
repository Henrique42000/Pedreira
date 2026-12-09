import json, math

# Centro de Tv Pardal
TV_LAT = -19.5926
TV_LON = -43.1957

with open('saida/overture_buildings.geojson', encoding='utf-8') as f:
    gj = json.load(f)

m_lat = 111320
m_lon = 111320 * math.cos(math.radians(TV_LAT))

casas_pardal = []
for feat in gj['features']:
    coords = feat['geometry']['coordinates'][0]
    blat = sum(p[1] for p in coords) / len(coords)
    blon = sum(p[0] for p in coords) / len(coords)
    dist = math.hypot((blat - TV_LAT) * m_lat, (blon - TV_LON) * m_lon)
    if dist < 120:  # num raio de 120m ao redor da Tv Pardal / Rua Pardal
        casas_pardal.append((dist, feat, blat, blon))

casas_pardal.sort(key=lambda x: x[0])
print(f"Total de casas encontradas a menos de 120m de Tv Pardal: {len(casas_pardal)}")

# Imprime as 25 mais proximas
for dist, f, blat, blon in casas_pardal[:25]:
    bid = f.get('id')
    npts = len(f['geometry']['coordinates'][0])
    area = len(f['geometry']['coordinates'][0]) # aprox
    print(f"Casa {bid[:8]}: dist={dist:.1f}m | lat={blat:.6f}, lon={blon:.6f} | vertices={npts}")
