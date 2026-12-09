import json, math, os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, box, mapping
from shapely.ops import transform as shp_transform

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "saida" / "referencias_satelite"
meta = json.loads((OUT / "area_pedreira_para_marcar_relevo.json").read_text(encoding="utf-8"))
rebuild = json.loads((OUT / "reconstrucao_modelo_3d_2026-10-27.json").read_text(encoding="utf-8"))
b = meta["limites_wgs84"]
W, H = 1750, 1750
crop = (W, H)

sat = Image.open(ROOT / "saida" / "satelite.png").convert("RGB")
full = rebuild["bbox_wgs84"]
left = round((b["west"]-full["west"])/(full["east"]-full["west"])*sat.width)
right = round((b["east"]-full["west"])/(full["east"]-full["west"])*sat.width)
top = round((full["north"]-b["north"])/(full["north"]-full["south"])*sat.height)
bottom = round((full["north"]-b["south"])/(full["north"]-full["south"])*sat.height)
base = sat.crop((left, top, right, bottom)).resize(crop, Image.Resampling.LANCZOS)

cx=(b["west"]+b["east"])/2; cy=(b["south"]+b["north"])/2
kx=111320*math.cos(math.radians(cy)); ky=110574
def to_local(lon,lat): return ((lon-cx)*kx,(lat-cy)*ky)
def to_pixel(lon,lat):
    x=(lon-b["west"])/(b["east"]-b["west"])*(W-1)
    y=(b["north"]-lat)/(b["north"]-b["south"])*(H-1)
    return (x,y)
def local_line(coords): return LineString([to_local(lon,lat) for lon,lat in coords])

marks=json.loads((OUT/"marcacao_usuario_relevo.geojson").read_text(encoding="utf-8"))["features"]
house_doc=json.loads((ROOT/"saida"/"ajustes_manuais_edificacoes.geojson").read_text(encoding="utf-8"))
house_feature=next((f for f in house_doc["features"] if f.get("id")=="af70e86f-f306-46cd-a3ae-afa83517e829"),None)
mark_lines={"plano":[],"inclinacao":[]}
for f in marks:
    coords=f.get("geometry",{}).get("coordinates",[])
    if len(coords)<2: continue
    cls=f.get("properties",{}).get("classe")
    if cls in mark_lines: mark_lines[cls].append(local_line(coords))

osm=json.loads((ROOT/"saida"/"osm_cache.json").read_text(encoding="utf-8"))
editable_path=OUT/"ruas_area_marcacao.geojson"
saved_classes={}
if editable_path.exists():
    for old in json.loads(editable_path.read_text(encoding="utf-8")).get("features",[]):
        old_props=old.get("properties",{})
        way_id=old_props.get("osm_way_id")
        cls=old_props.get("classe_relevo")
        if way_id is not None and cls in ("plano","inclinacao","sem_classificacao"):
            saved_classes[str(way_id)]=cls
bounds_geo=box(b["west"],b["south"],b["east"],b["north"])
roads=[]
for el in osm:
    tags=el.get("tags",{}); kind=tags.get("highway")
    geo=el.get("geometry",[])
    if not kind or len(geo)<2: continue
    coords=[(p["lon"],p["lat"]) for p in geo]
    line=LineString(coords)
    clipped=line.intersection(bounds_geo)
    if clipped.is_empty: continue
    llparts=[clipped] if clipped.geom_type=="LineString" else [g for g in getattr(clipped,"geoms",[]) if g.geom_type=="LineString"]
    local=local_line(coords)
    hits={cls:0.0 for cls in mark_lines}
    for cls, lines in mark_lines.items():
        for mark in lines:
            if local.distance(mark)<3.8:
                hits[cls] += min(local.length, local.intersection(mark.buffer(3.8)).length)
    # Keep the full OSM way unclassified. Color only the exact pen strokes
    # from the user; a way may continue past the point where the color ends.
    roads.append({"type":"Feature","id":f"R{len(roads)+1:03d}",
        "properties":{"osm_way_id":el["id"],"nome":tags.get("name") or tags.get("ref") or "Sem nome",
          "tipo_via":kind,"classe_relevo":saved_classes.get(str(el["id"]),"sem_classificacao"),"status_edicao":"classe preservada do QGIS" if str(el["id"]) in saved_classes else "confirmar ou alterar",
          "comprimento_marcado_plano_m":round(hits["plano"],1),"comprimento_marcado_inclinacao_m":round(hits["inclinacao"],1)},
        "geometry":mapping(llparts[0] if len(llparts)==1 else __import__('shapely').geometry.MultiLineString(llparts))})

font_path="C:/Windows/Fonts/arial.ttf"
font=ImageFont.truetype(font_path,18) if os.path.exists(font_path) else ImageFont.load_default()
small=ImageFont.truetype(font_path,14) if os.path.exists(font_path) else ImageFont.load_default()
colors={"plano":(20,145,255,255),"inclinacao":(20,205,95,255),"sem_classificacao":(255,180,35,255)}

def draw_line(draw, coords, color, width, outline=True):
    xy=[to_pixel(lon,lat) for lon,lat in coords]
    if len(xy)<2:return
    if outline: draw.line(xy, fill=(15,20,24,220), width=width+5, joint="curve")
    draw.line(xy, fill=color, width=width, joint="curve")

def finish_map(editable):
    img=base.convert("RGBA")
    layer=Image.new("RGBA",img.size,(0,0,0,0)); d=ImageDraw.Draw(layer)
    # All mapped streets; orange means the user's color legend does not yet
    # identify a flat or inclined condition for this segment.
    for f in roads:
        geom=f["geometry"]; props=f["properties"]
        coords=geom["coordinates"] if geom["type"]=="LineString" else [pt for part in geom["coordinates"] for pt in part]
        col=colors.get(props["classe_relevo"],colors["sem_classificacao"])
        draw_line(d,coords,col,8 if props["classe_relevo"]!="sem_classificacao" else 6)
        if editable:
            p=to_pixel(*coords[len(coords)//2]); label=f["properties"]["nome"]
            text=f"{f['id']}"
            boxxy=d.textbbox((0,0),text,font=small,stroke_width=2)
            tw,th=boxxy[2],boxxy[3]
            d.rounded_rectangle((p[0]-tw/2-4,p[1]-th/2-4,p[0]+tw/2+4,p[1]+th/2+4),radius=5,fill=(15,20,24,205))
            d.text((p[0]-tw/2,p[1]-th/2),text,font=small,fill=(255,255,255,255),stroke_width=1,stroke_fill=(0,0,0,255))
    # Show source pen traces over the matched road geometry for direct comparison.
    for f in marks:
        coords=f.get("geometry",{}).get("coordinates",[])
        cls=f.get("properties",{}).get("classe")
        if cls in colors: draw_line(d,coords,colors[cls],10,outline=True)
    if house_feature:
        ring=house_feature["geometry"]["coordinates"][0]
        pts=[to_pixel(lon,lat) for lon,lat in ring]
        d.polygon(pts,fill=(255,30,30,45),outline=(255,30,30,255),width=6)
    img=Image.alpha_composite(img,layer)
    d=ImageDraw.Draw(img)
    title="Pedreira | ruas e relevo" if not editable else "MODELO EDITÁVEL | marque novos trechos sobre o mapa"
    d.rounded_rectangle((18,16,870,63),radius=8,fill=(0,0,0,190))
    d.text((30,24),title,font=font,fill=(255,255,255,255))
    legend=[("Azul: trecho plano marcado",colors["plano"]),
            ("Verde: morro/inclinação marcada",colors["inclinacao"]),
            ("Laranja: rua localizada, sem classe",colors["sem_classificacao"]),
            ("Vermelho: casa detalhada",(255,30,30,255))]
    y=78
    for label,col in legend:
        d.rounded_rectangle((18,y,440,y+34),radius=5,fill=(0,0,0,180))
        d.line((28,y+17,66,y+17),fill=col,width=7)
        d.text((76,y+7),label,font=small,fill=(255,255,255,255))
        y+=38
    # north arrow and a 50 m scale using the map's WGS84 bounds
    d.line((W-58,72,W-58,132),fill=(255,255,255,255),width=4)
    d.polygon([(W-58,61),(W-68,79),(W-48,79)],fill=(255,255,255,255)); d.text((W-66,136),"N",font=font,fill="white",stroke_width=2,stroke_fill="black")
    scale_px=50/(kx*(b["east"]-b["west"])/W)
    sx,sy=36,H-40
    d.line((sx,sy,sx+scale_px,sy),fill="white",width=6); d.line((sx,sy-7,sx,sy+7),fill="white",width=3); d.line((sx+scale_px,sy-7,sx+scale_px,sy+7),fill="white",width=3)
    d.text((sx+scale_px+10,sy-14),"50 m",font=small,fill="white",stroke_width=2,stroke_fill="black")
    name="area_pedreira_mapa_editavel.png" if editable else "area_pedreira_ruas_classificadas.png"
    img.convert("RGB").save(OUT/name,quality=96)

finish_map(False)
finish_map(True)
mark_features=[]
for f in marks:
    cls=f.get("properties",{}).get("classe")
    mark_features.append({"type":"Feature","id":"M-"+str(f.get("id")),
      "properties":{"nome":"Trecho marcado pelo usuário","tipo_via":"classificação manual",
        "classe_relevo":cls,"status_edicao":"confirmar ou alterar"},"geometry":f["geometry"]})
doc={"type":"FeatureCollection","name":"ruas_area_pedreira_editavel",
 "metadata":{"crs":"EPSG:4326","extent_wgs84":b,"imagem_fundo":"area_pedreira_mapa_editavel.png",
  "instrucoes":"Edite classe_relevo para plano, inclinacao ou sem_classificacao. A classificação atual vem somente das linhas coloridas pelo usuário.",
  "classes":{"plano":"azul na marcação original","inclinacao":"verde na marcação original","sem_classificacao":"rua mapeada, ainda sem indicação"}},"features":roads+mark_features}
(OUT/"ruas_area_marcacao.geojson").write_text(json.dumps(doc,ensure_ascii=False,indent=2),encoding="utf-8")
print(f"Mapas: {len(roads)} vias OSM, {len(mark_features)} traços manuais ({sum(m['properties']['classe_relevo']=='plano' for m in mark_features)} planos, {sum(m['properties']['classe_relevo']=='inclinacao' for m in mark_features)} inclinados).")
