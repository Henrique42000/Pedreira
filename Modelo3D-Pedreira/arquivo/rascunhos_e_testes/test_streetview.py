import requests, json, sys, os

if sys.stdout and hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

KEY = "AIzaSyCiXXqStOHg3I-TyCDXrjkwa8Q7vLhNGaY"

# Varios pontos do bairro Pedreira para testar cobertura
PONTOS = [
    ("Centro Pedreira",    -19.5944, -43.1938),
    ("Av. Luis Lott",      -19.5930, -43.1930),
    ("Rua Sabia",          -19.5960, -43.1920),
    ("Rua Juriti",         -19.5940, -43.1938),
    ("Rua Passaro Verde",  -19.5955, -43.1945),
]

os.makedirs("saida", exist_ok=True)
encontrados = []

for nome, lat, lon in PONTOS:
    params = {"location": f"{lat},{lon}", "radius": 100, "key": KEY}
    try:
        r = requests.get("https://maps.googleapis.com/maps/api/streetview/metadata",
                         params=params, timeout=10)
        d = r.json()
        status = d.get("status")
        if status == "OK":
            print(f"[OK] {nome}: pano_id={d.get('pano_id')}, data={d.get('date')}")
            encontrados.append((nome, lat, lon, d.get("pano_id")))
        else:
            print(f"[--] {nome}: {status}")
    except Exception as e:
        print(f"[ERR] {nome}: {e}")

if not encontrados:
    print("\nNenhum ponto com cobertura encontrado. Verifique billing/API ativa.")
    sys.exit(1)

# Baixa foto de teste do primeiro ponto com cobertura
nome, lat, lon, _ = encontrados[0]
print(f"\nBaixando foto de teste: {nome}...")
params = {
    "size": "640x480",
    "location": f"{lat},{lon}",
    "heading": 0,
    "fov": 80,
    "pitch": 5,
    "key": KEY,
}
img = requests.get("https://maps.googleapis.com/maps/api/streetview",
                   params=params, timeout=15)
ct = img.headers.get("content-type", "")
if img.status_code == 200 and "image" in ct:
    with open("saida/sv_teste.jpg", "wb") as f:
        f.write(img.content)
    print(f"Foto salva: saida/sv_teste.jpg ({len(img.content)//1024} KB)")
    print("\nCHAVE OK! Pronto para baixar texturas de todas as casas.")
else:
    print(f"Falha ao baixar imagem: HTTP {img.status_code}, content-type={ct}")
