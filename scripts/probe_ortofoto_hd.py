import ssl
import urllib.parse
import urllib.request

# TLS compatível com sit.itabira.mg.gov.br (mesmo escopo de lib/geoportal_sync.js)
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

# Travessa Pardal 39 em EPSG:31983 (689240, 7832596) — recorte 40m x 40m
cx, cy = 689240.0, 7832596.0
half = 20.0
bbox = f"{cx - half},{cy - half},{cx + half},{cy + half}"

tests = [
    ("Itabira:01_mosaico_urbano", 800),   # 5 cm/px
    ("Itabira:01_mosaico_urbano", 571),   # 7 cm/px
    ("Itabira:Hosted_Itabira_Ortofotos", 800),
    ("Itabira:mosaico_AE", 800),
]

for layer, px in tests:
    params = urllib.parse.urlencode({
        "service": "WMS",
        "version": "1.1.1",
        "request": "GetMap",
        "layers": layer,
        "styles": "",
        "srs": "EPSG:31983",
        "bbox": bbox,
        "width": px,
        "height": px,
        "format": "image/png",
    })
    url = f"https://sit.itabira.mg.gov.br/geoserver/ows?{params}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=15) as r:
            data = r.read()
            ctype = r.headers.get("Content-Type", "")
            print(f"OK {layer} {px}px ({4000/px:.1f} cm/px): {len(data)} bytes | {ctype}")
    except Exception as e:
        print(f"ERR {layer} {px}px: {e}")
