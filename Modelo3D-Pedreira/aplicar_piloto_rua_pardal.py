#!/usr/bin/env python3
"""Add baked road materials and 3D house details to the Pedreira GLB."""
import argparse
import hashlib
import json
import math
import os
import random

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from scipy.interpolate import RegularGridInterpolator
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals


ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "saida")
GLB = os.path.join(OUT, "bairro.glb")
LAT0, LON0 = -19.5944, -43.1938
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574.0


def xy(lat, lon):
    return np.array([(lon - LON0) * KX, (lat - LAT0) * KY], dtype=float)


def pbr_image(image, name, roughness=0.9, metallic=0.0):
    return PBRMaterial(name=name, baseColorFactor=[255, 255, 255, 255],
                       baseColorTexture=image, metallicFactor=metallic,
                       roughnessFactor=roughness, doubleSided=True)


def set_projected_material(mesh, image, name, plane="xy", scale=3.2, roughness=0.9):
    v = mesh.vertices
    if plane == "xz":
        uv = np.column_stack((v[:, 0] / scale, v[:, 2] / scale))
    else:
        uv = v[:, :2] / scale
    mesh.visual = TextureVisuals(uv=uv, material=pbr_image(image, name, roughness))


def asphalt_image():
    rng = np.random.default_rng(84731)
    n = 512
    coarse = gaussian_filter(rng.normal(0, 1, (n, n)), sigma=5)
    fine = rng.normal(0, 1, (n, n))
    lum = np.clip(66 + coarse * 14 + fine * 7, 34, 108).astype(np.uint8)
    rgb = np.stack((lum, np.clip(lum + 1, 0, 255), np.clip(lum + 3, 0, 255)), axis=-1)
    image = Image.fromarray(rgb.astype(np.uint8), "RGB")
    draw = ImageDraw.Draw(image, "RGBA")
    for _ in range(22):
        x, y = (int(v) for v in rng.integers(0, n, size=2))
        rx, ry = int(rng.integers(6, 22)), int(rng.integers(3, 10))
        c = int(rng.integers(34, 70))
        draw.ellipse((x-rx, y-ry, x+rx, y+ry), fill=(c, c+1, c+2, 45))
    for _ in range(28):
        x, y = (int(v) for v in rng.integers(0, n, size=2))
        pts = [(x, y)]
        for _ in range(3):
            x += int(rng.integers(-8, 9)); y += int(rng.integers(4, 16)); pts.append((x, y))
        draw.line(pts, fill=(25, 26, 28, 110), width=1)
    return image


def roof_tile_image():
    image = Image.new("RGB", (512, 512), "#8a3e2d")
    d = ImageDraw.Draw(image)
    row_h = 24
    palette = ["#a84e36", "#9d4632", "#b2583e", "#97432f", "#ad5138"]
    for row, y in enumerate(range(0, 512, row_h)):
        shift = 28 if row % 2 else 0
        for x in range(-56 + shift, 568, 56):
            color = palette[(row * 3 + x // 56) % len(palette)]
            d.rounded_rectangle((x+1, y+1, x+53, y+row_h+1), radius=7, fill=color,
                                outline="#743629", width=2)
            d.arc((x+5, y+2, x+49, y+18), 8, 172, fill="#ce7958", width=2)
    return image


def concrete_image(base=190, joints=True, seed=38621, stains=10):
    rng = np.random.default_rng(seed)
    n = 512
    coarse = gaussian_filter(rng.normal(0, 1, (n, n)), sigma=6) * 8
    fine = rng.normal(0, 2.5, (n, n))
    lum = np.clip(base + coarse + fine, base - 34, base + 26).astype(np.uint8)
    rgb = np.stack((lum, np.clip(lum - 2, 0, 255), np.clip(lum - 8, 0, 255)), axis=-1)
    image = Image.fromarray(rgb.astype(np.uint8), "RGB")
    d = ImageDraw.Draw(image, "RGBA")
    for _ in range(stains):
        x, y = (int(v) for v in rng.integers(0, n, size=2))
        rx, ry = int(rng.integers(10, 46)), int(rng.integers(8, 28))
        c = int(rng.integers(66, 104))
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=(c, c - 2, c - 6, 26))
    if joints:
        for x in range(0, n, n // 2): d.line((x, 0, x, n), fill=(92, 92, 88, 30), width=2)
        for y in range(0, n, n // 2): d.line((0, y, n, y), fill=(92, 92, 88, 24), width=2)
    return image


WALL_STYLES = [
    ("reboco_marfin", "#d9cbb3"), ("reboco_branco", "#e0ded5"),
    ("reboco_areia", "#d5bf9c"), ("reboco_verde", "#bcc8b8"),
    ("reboco_azul", "#bdcbd0"), ("reboco_terracota", "#c29178"),
    ("bloco_concreto", "#a39f96"), ("tijolo", "#ae6049"),
]


def streetview_wall_styles(output_dir):
    """Infer a conservative wall finish from each cached, geotagged Google view."""
    map_path = os.path.join(output_dir, "sv_map.json")
    if not os.path.isfile(map_path): return {}
    from PIL import Image as PILImage
    from colorsys import rgb_to_hsv
    mapping = json.load(open(map_path, encoding="utf-8"))
    result = {}
    records = []
    palette = np.asarray([tuple(int(WALL_STYLES[i][1][j:j+2], 16) for j in (1,3,5))
                          for i in range(len(WALL_STYLES))], dtype=float)
    for feature_id, item in mapping.items():
        image_path = os.path.join(output_dir, item.get("file", ""))
        if not os.path.isfile(image_path): continue
        try:
            image = np.asarray(PILImage.open(image_path).convert("RGB"), dtype=np.uint8)
            h,w,_=image.shape
            # Mid/lower facade region: exclude most sky, road, and Google footer.
            crop=image[int(h*.38):int(h*.82),int(w*.28):int(w*.72)]
            px=crop.reshape(-1,3).astype(np.float32)
            hsv=np.asarray([rgb_to_hsv(*(p/255.0)) for p in px[::max(1,len(px)//1800)]])
            valid=(hsv[:,2]>.18)&(hsv[:,2]<.88)&(hsv[:,1]<.72)
            sample=px[::max(1,len(px)//1800)][valid]
            if len(sample)<25: sample=px
            color=np.median(sample,axis=0)
            hue,sat,val=rgb_to_hsv(*(color/255.0))
            gray=np.asarray(PILImage.fromarray(crop).convert("L"),dtype=np.float32)
            horizontal=float(np.mean(np.abs(np.diff(gray,axis=0)))) if gray.shape[0]>1 else 0.0
            vertical=float(np.mean(np.abs(np.diff(gray,axis=1)))) if gray.shape[1]>1 else 0.0
            if hue < .075 and sat > .18 and color[0] > color[1]*1.12:
                style=len(WALL_STYLES)-1
            elif sat < .18 and 72 < float(np.mean(color)) < 182 and horizontal > max(7.0,vertical*1.03):
                style=len(WALL_STYLES)-2
            else:
                style=int(np.argmin(np.sum((palette[:-2]-color[None,:])**2,axis=1)))
            result[str(feature_id)]=style
            records.append({"building_id":str(feature_id),"image":item.get("file"),"pano_id":item.get("pano_id"),
                "date":item.get("date"),"camera_latitude":item.get("cam_lat"),"camera_longitude":item.get("cam_lon"),
                "heading":item.get("heading"),"target_building_coordinates":item.get("coords"),
                "target_centroid_latitude":item.get("blat"),"target_centroid_longitude":item.get("blon"),
                "sampled_facade_rgb_median":[round(float(v),1) for v in color],
                "inferred_finish":WALL_STYLES[style][0]})
        except Exception:
            continue
    json.dump({"source":"cached Google Street View photographs from sv_map.json","method":"median facade-region color; mapped conservatively to the project's local plaster/masonry material palette","photos_used":len(records),"houses":records},
              open(os.path.join(output_dir,"streetview_house_materials.json"),"w",encoding="utf-8"),ensure_ascii=False,indent=2)
    return result


def building_centroids(features):
    ids=[]; points=[]
    for f in features:
        geom=f.get("geometry") or {}; coords=geom.get("coordinates") or []
        polys=coords if geom.get("type")=="MultiPolygon" else [coords] if geom.get("type")=="Polygon" else []
        ring=next((p[0] for p in polys if p and p[0]),None)
        if ring:
            points.append(np.mean([xy(lat,lon) for lon,lat,*_ in ring[:-1]],axis=0))
            props=f.get("properties",{})
            ids.append(str(props.get("source_id",f.get("id",""))))
    return ids,np.asarray(points,dtype=float)


def add_geoportal_z21_detail(scene, output_dir):
    """Drape the higher-zoom municipal ortho on the registered local terrain patch."""
    meta_path=os.path.join(output_dir,"referencias_satelite","impressoes_geoportal","geoportal_printouts_georeferenciados_z21.json")
    if not os.path.isfile(meta_path): return False
    meta=json.load(open(meta_path,encoding="utf-8"))
    image_path=os.path.join(ROOT,meta.get("patch_image",""))
    if not os.path.isfile(image_path): return False
    bounds=meta["pdf2_crop_bbox_wgs84_estimated"]
    corners=np.asarray([xy(bounds["south"],bounds["west"]),xy(bounds["north"],bounds["east"])])
    xmin,xmax=sorted(corners[:,0]);ymin,ymax=sorted(corners[:,1])
    nx=max(2,int(math.ceil((xmax-xmin)/1.5))+1)
    ny=max(2,int(math.ceil((ymax-ymin)/1.5))+1)
    xs=np.linspace(xmin,xmax,nx);ys=np.linspace(ymin,ymax,ny)
    X,Y=np.meshgrid(xs,ys)

    terrain=scene.geometry.get("terreno")
    if terrain is None: raise RuntimeError("Malha terreno ausente para ortofoto z21")
    gx=np.unique(terrain.vertices[:,0]);gy=np.unique(terrain.vertices[:,1])
    zgrid=terrain.vertices[:,2].reshape(len(gy),len(gx))
    terrain_z=RegularGridInterpolator((gy,gx),zgrid,bounds_error=False,fill_value=None)
    Z=terrain_z(np.column_stack((Y.ravel(),X.ravel()))).reshape(Y.shape)+.012
    vertices=np.column_stack((X.ravel(),Y.ravel(),Z.ravel()))
    faces=[]
    for j in range(ny-1):
        for i in range(nx-1):
            k=j*nx+i
            faces.extend(([k,k+1,k+nx],[k+1,k+nx+1,k+nx]))
    mesh=trimesh.Trimesh(vertices=vertices,faces=np.asarray(faces,dtype=np.int64),process=False)

    # Match the local model coordinates to the exact Web Mercator tile mosaic.
    lat0,lon0=LAT0,LON0
    kx,ky=KX,KY
    lons=lon0+vertices[:,0]/kx;lats=lat0+vertices[:,1]/ky
    mx=6378137.0*np.radians(lons)
    my=6378137.0*np.arcsinh(np.tan(np.radians(lats)))
    tb=meta["tile_mosaic_bounds_web_mercator_m"]
    u=(mx-tb["west"])/(tb["east"]-tb["west"])
    v=(my-tb["south"])/(tb["north"]-tb["south"])
    image=Image.open(image_path).convert("RGB")
    mesh.visual=TextureVisuals(uv=np.column_stack((u,v)),material=pbr_image(image,"Ortofoto municipal Itabira z21",.96))
    mesh.metadata["name"]="orto_municipal_z21_detalhe"
    scene.add_geometry(mesh,geom_name="orto_municipal_z21_detalhe",node_name="orto_municipal_z21_detalhe")
    return True


def wall_image(color, brick=False, block=False):
    rng = np.random.default_rng(sum(ord(c) for c in color))
    base = np.asarray(Image.new("RGB", (1, 1), color))[0, 0].astype(float)
    n = 512
    broad = gaussian_filter(rng.normal(0, 1, (n, n)), sigma=8) * 3.2
    grain = rng.normal(0, 1.4, (n, n)) + broad
    arr = np.clip(base[None, None, :] + grain[:, :, None], 0, 255).astype(np.uint8)
    image = Image.fromarray(arr, "RGB")
    if brick or block:
        d = ImageDraw.Draw(image)
        row_h, unit_w = (22,56) if brick else (34,64)
        mortar = "#d19b80" if brick else "#c5c1b8"
        for y in range(0, n, row_h):
            d.line((0, y, n, y), fill=mortar, width=2)
            offset = unit_w//2 if (y // row_h) % 2 else 0
            for x in range(offset, n, unit_w): d.line((x, y, x, y+row_h), fill=mortar, width=2)
    else:
        image = image.filter(ImageFilter.GaussianBlur(.12))
    return image


def append_box(bucket, center, tangent, normal, width, depth, height):
    t = np.asarray([tangent[0], tangent[1], 0.0], dtype=float)
    t /= np.linalg.norm(t) or 1
    n = np.asarray([normal[0], normal[1], 0.0], dtype=float)
    n /= np.linalg.norm(n) or 1
    up = np.array([0.0, 0.0, 1.0])
    c = np.asarray(center, dtype=float)
    basis = np.column_stack((t, n, up))
    local = np.array([
        [-.5,-.5,-.5], [.5,-.5,-.5], [.5,.5,-.5], [-.5,.5,-.5],
        [-.5,-.5,.5], [.5,-.5,.5], [.5,.5,.5], [-.5,.5,.5],
    ]) * np.array([width, depth, height])
    v = local @ basis.T + c
    f = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                  [1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]])
    offset = len(bucket["v"])
    bucket["v"].extend(v.tolist())
    bucket["f"].extend((f + offset).tolist())


def mesh_from_bucket(bucket, material, name):
    if not bucket["v"]: return None
    mesh = trimesh.Trimesh(vertices=np.asarray(bucket["v"]), faces=np.asarray(bucket["f"]), process=False)
    mesh.visual = trimesh.visual.TextureVisuals(material=material)
    mesh.metadata["name"] = name
    return mesh


def mesh_from_parts(parts, material, name):
    vertices, faces = [], []
    offset = 0
    for part in parts:
        if len(part.faces) == 0: continue
        vertices.append(part.vertices)
        faces.append(part.faces + offset)
        offset += len(part.vertices)
    if not vertices: return None
    mesh = trimesh.Trimesh(vertices=np.vstack(vertices), faces=np.vstack(faces), process=False)
    mesh.visual = trimesh.visual.TextureVisuals(material=material)
    mesh.metadata["name"] = name
    return mesh


def clear_old_details(scene):
    prefixes = ("piloto_", "detalhes_casas_", "paredao_rochoso_", "fachadas_streetview_", "orto_municipal_z21_detalhe")
    old_names = [name for name in scene.geometry if name.startswith(prefixes)]
    # Styled wall and roof meshes replace these source meshes during enrichment.
    # Keep the already-enriched versions when the source meshes are absent, so a
    # second run cannot silently delete all houses or roofs from the GLB.
    if "predios_paredes" in scene.geometry:
        old_names.extend(name for name in scene.geometry if name.startswith("paredes_estilo_"))
    if "predios_telhados" in scene.geometry:
        old_names.extend(name for name in scene.geometry if name.startswith("predios_telhados_orto"))
    if "predios_lajes" in scene.geometry:
        old_names.extend(name for name in scene.geometry if name.startswith("predios_lajes_orto"))
    for name in old_names: scene.delete_geometry(name)


def remove_original_node(scene, geom_name):
    if geom_name in scene.geometry: scene.delete_geometry(geom_name)


def street_segments():
    elements = json.load(open(os.path.join(OUT, "osm_cache.json"), encoding="utf-8"))
    segments = []
    pardal_route = None
    for element in elements:
        tags = element.get("tags", {})
        geom = element.get("geometry", [])
        if element.get("type") != "way" or "highway" not in tags or len(geom) < 2: continue
        line = np.asarray([xy(p["lat"], p["lon"]) for p in geom])
        for a, b in zip(line[:-1], line[1:]):
            if np.linalg.norm(b-a) > .25: segments.append((a, b))
        if tags.get("name") == "Rua Pardal": pardal_route = line
    if not segments: raise RuntimeError("Nenhuma via OSM encontrada")
    return np.asarray(segments), pardal_route


class RoadLookup:
    def __init__(self, segments):
        self.segments = segments
        self.mid = segments.mean(axis=1)
        self.tree = cKDTree(self.mid)

    def nearest(self, point):
        k = min(24, len(self.mid))
        ids = np.atleast_1d(self.tree.query(point, k=k)[1])
        best_d, best_point = float("inf"), None
        for i in ids:
            a, b = self.segments[int(i)]
            v = b-a
            t = np.clip(np.dot(point-a, v) / (np.dot(v, v) or 1), 0, 1)
            q = a + v*t
            d = float(np.linalg.norm(point-q))
            if d < best_d: best_d, best_point = d, q
        return best_d, best_point


def facade_edge(coords, road_lookup):
    best = None
    for a, b in zip(coords[:-1], coords[1:]):
        length = float(np.linalg.norm(b-a))
        if length < 1.6: continue
        mid = (a+b)/2
        d, road_point = road_lookup.nearest(mid)
        if best is None or d < best[0]: best = (d, a, b, mid, road_point, length)
    return best


def facade_edge_from_camera(coords, camera):
    """Select the exterior wall edge facing the geotagged Street View camera."""
    best=None
    for a,b in zip(coords[:-1],coords[1:]):
        length=float(np.linalg.norm(b-a))
        if length<1.6:continue
        mid=(a+b)/2
        distance=float(np.linalg.norm(camera-mid))
        if best is None or distance<best[0]:best=(distance,a,b,mid,camera,length)
    return best


def make_house_details(features, road_lookup, ground):
    colors = {
        "glass": ((55, 76, 83, 255), .26, .08),
        "frame_white": ((225, 219, 205, 255), .78, 0),
        "frame_dark": ((79, 73, 65, 255), .75, 0),
        "wood": ((91, 62, 44, 255), .82, 0),
        "door_blue": ((65, 86, 91, 255), .76, 0),
        "garage": ((159, 157, 148, 255), .83, 0),
        "concrete": ((164, 159, 148, 255), .92, 0),
        "metal": ((58, 64, 65, 255), .6, .12),
        "tank": ((132, 144, 140, 255), .62, 0),
        "chimney": ((135, 75, 55, 255), .9, 0),
    }
    buckets = {key: {"v": [], "f": []} for key in colors}
    try:
        sv_map=json.load(open(os.path.join(OUT,"sv_map.json"),encoding="utf-8"))
    except Exception:
        sv_map={}
    houses = 0
    for feature in features:
        feature_props = feature.get("properties") or {}
        feature_id = str(feature_props.get("source_id", feature.get("id", "")))
        if feature_id == "af70e86f-f306-46cd-a3ae-afa83517e829":
            # This residence has a dedicated, photo-guided architectural model
            # in gerar_bairro_3d.py; avoid layering the generic pilot façade on it.
            continue
        geom = feature.get("geometry") or {}
        if geom.get("type") == "Polygon": rings = [geom["coordinates"][0]]
        elif geom.get("type") == "MultiPolygon": rings = [p[0] for p in geom.get("coordinates", []) if p]
        else: continue
        props = feature_props
        for ring in rings:
            coords = np.asarray([xy(lat, lon) for lon, lat in ring], dtype=float)
            if len(coords) < 4: continue
            footprint=Polygon(coords)
            if not footprint.is_valid:footprint=footprint.buffer(0)
            if footprint.is_empty:continue
            center=np.asarray(footprint.centroid.coords[0])
            area=float(footprint.area)
            if area < 10: continue
            nearest_center, _ = road_lookup.nearest(center)
            if nearest_center > 25: continue
            edge = facade_edge(coords, road_lookup)
            sv=sv_map.get(feature_id)
            if sv and sv.get("cam_lat") is not None and sv.get("cam_lon") is not None:
                photo_edge=facade_edge_from_camera(coords,xy(float(sv["cam_lat"]),float(sv["cam_lon"])))
                if photo_edge is not None and photo_edge[0] <= 18:
                    edge=photo_edge
            if edge is None or edge[0] > 18: continue
            _, a, b, mid, road_pt, length = edge
            tangent = (b-a) / length
            normal = road_pt-mid
            normal /= np.linalg.norm(normal) or 1
            rng = random.Random(str(feature.get("id", f"{center[0]:.1f},{center[1]:.1f}")))
            points = np.vstack((coords[:-1], center, footprint.representative_point().coords[0]))
            # Match the raised house pad generated from the terrain mesh.
            base = max(float(ground(p)) for p in points) - .12
            raw_height = props.get("height")
            try:
                levels=props.get("levels",props.get("building:levels",1))
                inferred=float(raw_height) if raw_height else (float(levels)*3.2 if levels else 3.8)
                wall_h=max(2.8,inferred)
            except (TypeError, ValueError): wall_h = 3.8
            wall_h += .6
            # Keep facade details keyed into the wall volume. The wall is an
            # extrusion from the footprint edge; positive offsets beyond half
            # the detail depth make frames visibly float in front of it.
            front = mid + normal*.015
            floors = 2 if wall_h >= 6.2 else 1
            frame = "frame_dark" if rng.random() < .22 else "frame_white"

            garage = length >= 6.2 and area >= 70 and rng.random() < .30
            door_w = 2.45 if garage else .9
            door_h = 2.15 if garage else 2.18
            door_t = float(np.clip(length*.21, door_w/2+.35, length-door_w/2-.35))
            door_center = front + tangent*door_t
            if garage:
                append_box(buckets["frame_white"], [*door_center, base+door_h/2], tangent, normal, door_w+.18, .10, door_h+.14)
                append_box(buckets["garage"], [*(door_center+normal*.045), base+door_h/2], tangent, normal, door_w, .07, door_h)
                for rib in range(1, 6):
                    z = base + door_h*rib/6
                    append_box(buckets["frame_dark"], [*(door_center+normal*.11), z], tangent, normal, door_w-.08, .025, .025)
                # Narrow pedestrian door beside the garage where the frontage allows it.
                if length > 8.5:
                    dc = front + tangent*(length-.75)
                    append_box(buckets["frame_white"], [*dc, base+1.12], tangent, normal, 1.02, .10, 2.32)
                    append_box(buckets["wood"], [*(dc+normal*.045), base+1.12], tangent, normal, .86, .06, 2.18)
            else:
                door_mat = rng.choice(["wood", "door_blue"])
                append_box(buckets[frame], [*door_center, base+1.13], tangent, normal, 1.02, .10, 2.32)
                append_box(buckets[door_mat], [*(door_center+normal*.045), base+1.12], tangent, normal, .86, .06, 2.18)
                append_box(buckets["metal"], [*(door_center+normal*.09+tangent*.28), base+1.08], tangent, normal, .055, .035, .055)
                append_box(buckets["concrete"], [*(door_center+normal*.30), base+.06], tangent, normal, 1.18, .62, .12)

            # Do not invent access stairs from a road centerline: without parcel
            # and curb-level surveys they can cross sidewalks and asphalt.

            # Street-facing windows have depth, glazing, frames, mullions and projecting sills.
            candidates = [length*.48, length*.76]
            if length > 8.5: candidates = [length*.40, length*.64, length*.84]
            for floor in range(floors):
                z0 = base + .88 + floor*3.0
                if z0 + 1.25 > base + wall_h - .35: continue
                for pos in candidates:
                    if abs(pos-door_t) < door_w/2 + .55: continue
                    w = min(1.05, max(.72, length*.12)); h = 1.12
                    wc = front + tangent*pos
                    append_box(buckets[frame], [*wc, z0+h/2], tangent, normal, w+.14, .09, h+.14)
                    append_box(buckets["glass"], [*(wc+normal*.065), z0+h/2], tangent, normal, w-.08, .035, h-.08)
                    append_box(buckets[frame], [*(wc+normal*.10), z0+h/2], tangent, normal, .045, .035, h-.06)
                    append_box(buckets[frame], [*(wc+normal*.10), z0+h/2], tangent, normal, w-.08, .035, .045)
                    append_box(buckets["concrete"], [*(wc+normal*.10), z0-.07], tangent, normal, w+.26, .22, .10)
                    if rng.random() < .18:
                        append_box(buckets["frame_dark"], [*(wc+normal*.23), z0+h+.12], tangent, normal, w+.32, .42, .10)

            # A simple balcony adds a real projection on the occasional two-storey home.
            if floors > 1 and length > 5.5:
                bw = min(2.4, length*.42); bc = front+tangent*(length*.62); bz=base+3.0
                append_box(buckets["concrete"], [*(bc+normal*.48), bz], tangent, normal, bw, .92, .13)
                for side in (-1,1):
                    append_box(buckets["metal"], [*(bc+normal*.88+tangent*(side*bw/2)), bz+.48], tangent, normal, .055, .055, .92)
                append_box(buckets["metal"], [*(bc+normal*.88), bz+.88], tangent, normal, bw, .055, .06)

            # Eaves, downpipes and roof fixtures make the roofline read as a house.
            roofline = base + wall_h - .08
            append_box(buckets["frame_white"], [*(mid+normal*.07), roofline], tangent, normal, length+.14, .16, .13)
            if rng.random() < .14 and area < 280:
                chimney = center + np.array([rng.uniform(-.2,.2), rng.uniform(-.2,.2)])
                append_box(buckets["chimney"], [*chimney, roofline+.72], np.array([1.,0.]), np.array([0.,1.]), .42, .42, 1.45)
            houses += 1

    mats = {key: PBRMaterial(name=key, baseColorFactor=list(color), metallicFactor=metal,
                            roughnessFactor=rough, doubleSided=True)
            for key, (color, rough, metal) in colors.items()}
    meshes = {}
    for key, bucket in buckets.items():
        mesh = mesh_from_bucket(bucket, mats[key], f"detalhes_casas_{key}")
        if mesh is not None: meshes[key] = mesh
    return meshes, houses


def enrich(output_dir=OUT):
    global OUT, GLB
    OUT = os.path.abspath(output_dir)
    GLB = os.path.join(OUT, "bairro.glb")
    scene = trimesh.load(GLB, force="scene")
    clear_old_details(scene)

    # Neutralize the blue cast of the diorama edge; exposed rock has its own
    # location-specific material below and the orthophoto remains on the ground.
    skirt = scene.geometry.get("base_diorama")
    if skirt is not None:
        skirt.visual.vertex_colors = [78, 72, 64, 255]
        material = getattr(skirt.visual, "material", None)
        if material is not None and hasattr(material, "baseColorFactor"):
            material.baseColorFactor = [78, 72, 64, 255]

    # The same road material now covers every asphalt segment in the city.
    road = scene.geometry.get("vias_asfalto")
    if road is None: raise RuntimeError("Malha vias_asfalto não encontrada no GLB")
    set_projected_material(road, asphalt_image(), "Asfalto urbano Pedreira", "xy", 3.2, .96)

    # Calçada e sarjeta em concreto aparente: juntas de 1 m, manchas de uso e
    # tom mais escuro junto ao asfalto, como nas imagens de rua do bairro.
    sidewalk = scene.geometry.get("vias_calcadas")
    if sidewalk is not None:
        set_projected_material(sidewalk, concrete_image(194), "Concreto da calcada", "xy", 2.0, .94)
    gutter = scene.geometry.get("vias_sarjetas")
    if gutter is not None:
        set_projected_material(gutter, concrete_image(170, joints=False, seed=8821, stains=16),
                               "Sarjeta de concreto", "xy", 1.0, .95)

    # Map the matching aerial image onto the actual roof meshes. In the local
    # printout area this uses the finer municipal z21 tiles.
    raster_meta_path=os.path.join(OUT,"referencias_satelite","impressoes_geoportal","geoportal_printouts_georeferenciados_z21.json")
    raster_meta=json.load(open(raster_meta_path,encoding="utf-8")) if os.path.isfile(raster_meta_path) else None
    ortho_detail=scene.geometry.get("orto_municipal_z21_detalhe")
    detail_image=getattr(getattr(ortho_detail.visual,"material",None),"baseColorTexture",None) if ortho_detail is not None else None
    detail_material=None
    terrain=scene.geometry.get("terreno")
    global_image=getattr(getattr(terrain.visual,"material",None),"baseColorTexture",None) if terrain is not None else None
    if global_image is None: global_image=Image.open(os.path.join(OUT,"satelite.png")).convert("RGB")
    global_material=PBRMaterial(name="Ortofoto real nos telhados",baseColorFactor=[255,255,255,255],
                                baseColorTexture=global_image,metallicFactor=0.0,roughnessFactor=.94,doubleSided=True)
    if detail_material is None and raster_meta:
        detail_path=os.path.join(ROOT,raster_meta.get("patch_image",""))
        if detail_image is None and os.path.isfile(detail_path):
            detail_image=Image.open(detail_path).convert("RGB")
    if detail_image is not None:
        detail_material=PBRMaterial(name="Ortofoto municipal z21 nos telhados",baseColorFactor=[255,255,255,255],
                                    baseColorTexture=detail_image,metallicFactor=0.0,roughnessFactor=.94,doubleSided=True)
    tile_bounds=(raster_meta or {}).get("tile_mosaic_bounds_web_mercator_m",{})
    for source_name,prefix in [("predios_telhados","predios_telhados_orto"),("predios_lajes","predios_lajes_orto")]:
        roof=scene.geometry.get(source_name)
        if roof is None:continue
        global_parts=[];detail_parts=[]
        for part in roof.split(only_watertight=False):
            c=part.vertices.mean(axis=0);use_detail=False
            if detail_material is not None and tile_bounds:
                lon=LON0+c[0]/KX;lat=LAT0+c[1]/KY
                mx=6378137.0*math.radians(lon);my=6378137.0*math.asinh(math.tan(math.radians(lat)))
                use_detail=tile_bounds["west"]<=mx<=tile_bounds["east"] and tile_bounds["south"]<=my<=tile_bounds["north"]
            (detail_parts if use_detail else global_parts).append(part)
        remove_original_node(scene,source_name)
        for suffix,parts,material in [("base",global_parts,global_material),("z21",detail_parts,detail_material)]:
            if not parts or material is None:continue
            mesh=mesh_from_parts(parts,material,f"{prefix}_{suffix}")
            if suffix=="z21":
                lon=LON0+mesh.vertices[:,0]/KX;lat=LAT0+mesh.vertices[:,1]/KY
                mx=6378137.0*np.radians(lon);my=6378137.0*np.arcsinh(np.tan(np.radians(lat)))
                uv=np.column_stack(((mx-tile_bounds["west"])/(tile_bounds["east"]-tile_bounds["west"]),
                                    (my-tile_bounds["south"])/(tile_bounds["north"]-tile_bounds["south"])))
            else:
                uv=np.column_stack(((mesh.vertices[:,0]+700.0)/1400.0,(mesh.vertices[:,1]+700.0)/1400.0))
            mesh.visual=TextureVisuals(uv=uv,material=material)
            scene.add_geometry(mesh,geom_name=mesh.metadata["name"],node_name=mesh.metadata["name"])

    # Give individual footprints a limited palette of local plaster and masonry finishes.
    foundation=scene.geometry.get("predios_fundacoes")
    if foundation is not None:
        set_projected_material(foundation, wall_image("#928f87"), "Concreto das fundacoes", "xz", 2.4, .96)

    walls = scene.geometry.get("predios_paredes")
    if walls is not None:
        parts = walls.split(only_watertight=False)
        grouped = {i: [] for i in range(len(WALL_STYLES))}
        geo_path=os.path.join(OUT,"overture_buildings_modelados.geojson")
        if not os.path.exists(geo_path):geo_path=os.path.join(OUT,"overture_buildings.geojson")
        geo = json.load(open(geo_path,encoding="utf-8"))
        ids, centers = building_centroids(geo.get("features",[]))
        center_tree = cKDTree(centers) if len(centers) else None
        photo_styles = streetview_wall_styles(OUT)
        for part in parts:
            c = part.vertices.mean(axis=0)
            digest = hashlib.sha1(f"{c[0]:.1f},{c[1]:.1f}".encode()).digest()
            style = digest[0] % len(WALL_STYLES)
            if center_tree is not None:
                _, nearest = center_tree.query(c[:2])
                style = photo_styles.get(ids[int(nearest)], style)
            grouped[style].append(part)
        remove_original_node(scene, "predios_paredes")
        for style, (label, color) in enumerate(WALL_STYLES):
            if not grouped[style]: continue
            material = pbr_image(wall_image(color, brick=(label == "tijolo"), block=(label == "bloco_concreto")), label, .92)
            mesh = mesh_from_parts(grouped[style], material, f"paredes_estilo_{label}")
            if mesh is None: continue
            uv = np.column_stack((mesh.vertices[:,0]/2.2, mesh.vertices[:,2]/2.2))
            mesh.visual = TextureVisuals(uv=uv, material=material)
            scene.add_geometry(mesh, geom_name=f"paredes_estilo_{label}", node_name=f"paredes_estilo_{label}")

    segments, _ = street_segments()
    lookup = RoadLookup(segments)
    terrain=scene.geometry.get("terreno")
    if terrain is None:raise RuntimeError("Malha terreno ausente para posicionar fachadas")
    xs=np.unique(terrain.vertices[:,0]);ys=np.unique(terrain.vertices[:,1])
    z=terrain.vertices[:,2].reshape(len(ys),len(xs))
    interp = RegularGridInterpolator((ys,xs), z, bounds_error=False, fill_value=None)
    def ground(point): return float(interp([[point[1],point[0]]])[0])

    geo_path=os.path.join(OUT,"overture_buildings_modelados.geojson")
    if not os.path.exists(geo_path):geo_path=os.path.join(OUT,"overture_buildings.geojson")
    geo = json.load(open(geo_path,encoding="utf-8"))
    details, house_count = make_house_details(geo.get("features",[]),lookup,ground)
    for key,mesh in details.items(): scene.add_geometry(mesh,geom_name=mesh.metadata["name"],node_name=mesh.metadata["name"])


    if add_geoportal_z21_detail(scene,OUT):
        print("Ortofoto municipal z21 georreferenciada e aplicada ao trecho dos PDFs.")

    temp=GLB+".tmp.glb"; scene.export(temp); os.replace(temp,GLB)
    print(f"Asfalto texturizado em todas as ruas | casas com fachada 3D detalhada: {house_count} | grupos de detalhes: {len(details)}")
    print(f"Materiais embutidos e modelo salvo: {GLB}")


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--saida",default=OUT,help="Pasta com bairro.glb e os dados de entrada")
    enrich(parser.parse_args().saida)
