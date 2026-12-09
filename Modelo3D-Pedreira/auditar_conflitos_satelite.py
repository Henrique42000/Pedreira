import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

import gerar_bairro_3d as model

ROOT = Path(__file__).parent
OUTDIR = ROOT / "saida" / "diagnosticos"
OUTDIR.mkdir(exist_ok=True)
REF = ROOT / "saida" / "referencias_satelite"
meta = json.loads((REF / "imagens_usadas.json").read_text(encoding="utf-8"))
bbox = meta["bbox_wgs84"]
proj = model.Proj(-19.5944, -43.1938)
img = Image.open(ROOT / "saida" / "satelite.png").convert("RGBA")
W, H = img.size

def px_ll(lon, lat):
    return ((lon-bbox["west"])/(bbox["east"]-bbox["west"])*W,
            (bbox["north"]-lat)/(bbox["north"]-bbox["south"])*H)

def xy_ll(lon, lat):
    return proj.xy(lat, lon)

def ring_local(coords):
    return [xy_ll(p[0],p[1]) for p in coords]

def ring_utm(coords):
    return [proj.xy(*model.utm23s_to_lonlat(p[0],p[1])[::-1]) for p in coords]

def render_geom(draw, geom, bbox_local, fill, outline, width=3):
    if geom is None or geom.is_empty:
        return
    geoms = [geom] if geom.geom_type in ("Polygon","LineString") else list(getattr(geom,"geoms",[]))
    x0,y0,x1,y1=bbox_local
    cw,ch=img.size
    def pp(x,y): return ((x-x0)/(x1-x0)*cw,(y1-y)/(y1-y0)*ch)
    for g in geoms:
        if g.geom_type=="Polygon":
            pts=[pp(x,y) for x,y in g.exterior.coords]
            if len(pts)>=3:draw.polygon(pts,fill=fill,outline=outline,width=width)
        elif g.geom_type=="LineString":
            pts=[pp(x,y) for x,y in g.coords]
            if len(pts)>=2:draw.line(pts,fill=outline,width=width,joint="curve")

def local_polygon_utm(feature):
    geom=feature["geometry"]; t=geom["type"]; c=geom["coordinates"]
    if t=="Polygon":return Polygon(ring_utm(c[0]),[ring_utm(r) for r in c[1:]])
    if t=="MultiPolygon":return unary_union([Polygon(ring_utm(p[0]),[ring_utm(r) for r in p[1:]]) for p in c])
    return None

# Focus on the official named neighborhood sports court, whose outline is near the church.
courts=json.loads((REF/"geoportal_edgv_1000_campo_quadra_poligono_pedreira.geojson").read_text(encoding="utf-8"))["features"]
court_feature=next(f for f in courts if f.get("properties",{}).get("OBJECTID")==213)
court=local_polygon_utm(court_feature)
cx,cy=court.centroid.x,court.centroid.y
half=125.0
extent=(cx-half,cy-half,cx+half,cy+half)
canvas=img.crop((round((extent[0]+700)/1400*W),round((700-extent[3])/1400*H),
                 round((extent[2]+700)/1400*W),round((700-extent[1])/1400*H))).convert("RGBA")
# Transform local geometries directly into the cropped image frame.
def qpx(x,y):return ((x-extent[0])/250*canvas.width,(extent[3]-y)/250*canvas.height)
draw=ImageDraw.Draw(canvas,"RGBA")

def draw_poly_local(poly,fill,outline,width=3):
    if poly is None or poly.is_empty:return
    geoms=[poly] if poly.geom_type=="Polygon" else list(getattr(poly,"geoms",[]))
    for g in geoms:
        pts=[qpx(x,y) for x,y in g.exterior.coords]
        if len(pts)>=3:draw.polygon(pts,fill=fill,outline=outline,width=width)

def draw_line_local(line,color,width=5):
    if line is None or line.is_empty:return
    geoms=[line] if line.geom_type=="LineString" else list(getattr(line,"geoms",[]))
    for g in geoms:
        pts=[qpx(x,y) for x,y in g.coords]
        if len(pts)>=2:draw.line(pts,fill=color,width=width,joint="curve")

# Official road surface polygons and road centerlines.
for f in json.loads((REF/"geoportal_edgv_1000_sistema_viario_poligono_pedreira.geojson").read_text(encoding="utf-8"))["features"]:
    p=f.get("properties",{})
    if p.get("LAYER")!="ST_SISTEMA_VIARIO":continue
    draw_poly_local(local_polygon_utm(f),(30,180,230,45),(20,220,255,220),3)
for f in json.loads((REF/"geoportal_edgv_1000_trecho_arruamento_linha_pedreira.geojson").read_text(encoding="utf-8"))["features"]:
    coords=f.get("geometry",{}).get("coordinates",[])
    typ=f.get("geometry",{}).get("type")
    lines=[coords] if typ=="LineString" else coords if typ=="MultiLineString" else []
    for co in lines:draw_line_local(LineString(ring_utm(co)),(30,235,255,255),5)

# Overture footprints and official municipal building outlines.
modeled_path = ROOT/"saida"/"overture_buildings_modelados.geojson"
overture=json.loads((modeled_path if modeled_path.exists() else ROOT/"saida"/"overture_buildings.geojson").read_text(encoding="utf-8"))["features"]
for f in overture:
    g=f.get("geometry") or {}
    if g.get("type")=="Polygon":draw_poly_local(Polygon(ring_local(g["coordinates"][0])),(255,140,20,55),(255,185,25,230),3)
official=json.loads((REF/"geoportal_edgv_1000_edificacao_poligono_pedreira.geojson").read_text(encoding="utf-8"))["features"]
for f in official:
    g=local_polygon_utm(f)
    if g and g.intersects(Polygon([(extent[0],extent[1]),(extent[2],extent[1]),(extent[2],extent[3]),(extent[0],extent[3])])):
        draw_poly_local(g,None,(235,235,255,225),2)

# Highlight target court last so false building detection is easy to compare.
draw_poly_local(court,(205,30,235,60),(255,35,255,255),8)

fontfile=Path("C:/Windows/Fonts/arial.ttf")
font=ImageFont.truetype(str(fontfile),28) if fontfile.exists() else ImageFont.load_default()
bar=Image.new("RGBA",(canvas.width,130),(8,17,28,235)); bd=ImageDraw.Draw(bar)
bd.text((18,12),"QUADRA DO BAIRRO — CONFERÊNCIA SOBRE A ORTOFOTO",font=font,fill="white")
bd.text((18,58),"Magenta: polígono oficial da quadra · laranja: casas Overture · contorno claro: edificações Geoportal · ciano: vias Geoportal",font=ImageFont.truetype(str(fontfile),18) if fontfile.exists() else font,fill=(220,235,245))
out=Image.new("RGBA",(canvas.width,canvas.height+bar.height),(0,0,0,255));out.alpha_composite(bar,(0,0));out.alpha_composite(canvas,(0,bar.height))
out.convert("RGB").save(OUTDIR/"auditoria_quadra_igreja_ortofoto.png",quality=94)

# Report detected footprint intersections with the court using local coordinates.
hits=[]
court_build=Polygon(court.exterior.coords,court.interiors)
for f in overture:
    g=f.get("geometry") or {}
    if g.get("type")!="Polygon":continue
    b=Polygon(ring_local(g["coordinates"][0]),[ring_local(r) for r in g["coordinates"][1:]])
    area=b.intersection(court_build).area
    if area>1:hits.append({"id":f.get("id"),"overlap_m2":round(area,2),"footprint_m2":round(b.area,2),"center_xy":[round(b.centroid.x,2),round(b.centroid.y,2)]})
(OUTDIR/"auditoria_quadra_igreja.json").write_text(json.dumps({"court_feature_id":court_feature.get("id"),"court_area_m2":round(court.area,2),"overture_buildings_overlapping_court":hits},ensure_ascii=False,indent=2),encoding="utf-8")
print(OUTDIR/"auditoria_quadra_igreja_ortofoto.png")
print(json.dumps(hits,ensure_ascii=False))
