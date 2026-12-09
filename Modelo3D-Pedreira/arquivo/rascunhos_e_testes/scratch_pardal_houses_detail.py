import json, math

TV_LAT = -19.59258
TV_LON = -43.19575
m_lat = 111320
m_lon = 111320 * math.cos(math.radians(TV_LAT))

with open('saida/overture_buildings.geojson', encoding='utf-8') as f:
    gj = json.load(f)

with open('saida/sv_map.json', encoding='utf-8') as f:
    sv_map = json.load(f)

casas_tv = []
for feat in gj['features']:
    coords = feat['geometry']['coordinates'][0]
    blat = sum(p[1] for p in coords) / len(coords)
    blon = sum(p[0] for p in coords) / len(coords)
    d = math.hypot((blat - TV_LAT) * m_lat, (blon - TV_LON) * m_lon)
    if d < 55:
        casas_tv.append((d, feat, blat, blon))

casas_tv.sort(key=lambda x: x[0])
print(f"=== {len(casas_tv)} CASAS NA TRAVESSA PARDAL (<55m) ===")
for d, feat, blat, blon in casas_tv:
    bid = feat['id']
    coords = feat['geometry']['coordinates'][0]
    has_tex = bid in sv_map
    tex_file = sv_map[bid]['file'] if has_tex else "SEM TEXTURA"
    date = sv_map[bid].get('date', '') if has_tex else ""
    # Calcula area aproximada
    xs = [(p[0] - TV_LON) * m_lon for p in coords]
    ys = [(p[1] - TV_LAT) * m_lat for p in coords]
    area = 0.5 * abs(sum(xs[i]*ys[i+1] - xs[i+1]*ys[i] for i in range(len(xs)-1)))
    print(f"ID {bid[:8]} | dist={d:4.1f}m | area={area:5.1f}m² | lat={blat:.6f}, lon={blon:.6f} | Tex: {tex_file} ({date})")
