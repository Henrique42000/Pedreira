"""Register the user's Geoportal printouts and fetch matching municipal z21 tiles."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from hashlib import sha256
import io, json, math, warnings
from pathlib import Path

import numpy as np
from PIL import Image
import pymupdf
import requests
import urllib3

ROOT=Path(__file__).resolve().parent
REF=ROOT/'saida'/'referencias_satelite'
PDF_DIR=ROOT/'documentacao'/'referencias'/'impressoes_geoportal'
PAGE_CROP=(90,165,690,810) # map-only overlap shared by both print scales
REGISTRATION={
 1:{'scale':0.28208589151955743,'rotation_rad':0.0006070599338078227,
    'translation_half_raster_xy':[525.7508679599432,1338.7601655968156],
    'feature_matches':33,'ransac_inliers':10,'median_inlier_residual_in_half_raster_pixels':0.4846265118512154},
 2:{'scale':0.5965369590616267,'rotation_rad':-0.00019023916454889624,
    'translation_half_raster_xy':[459.28669036113735,1297.3714385192957],
    'feature_matches':118,'ransac_inliers':94,'median_inlier_residual_in_half_raster_pixels':0.6867720009331276},
}
Z=21; N=2**Z; EARTH=6378137.0; WORLD=2*math.pi*EARTH
SERVICE='https://sit.itabira.mg.gov.br/geoserver/gwc/service/wmts'
PRINT_DIR=REF/'impressoes_geoportal'; PRINT_DIR.mkdir(parents=True,exist_ok=True)
TILE_DIR=PRINT_DIR/'geoportal_ortofoto2020_z21_tiles'; TILE_DIR.mkdir(parents=True,exist_ok=True)
urllib3.disable_warnings()

def tilexy(lon,lat):
    x=int((lon+180)/360*N)
    y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N)
    return x,y

def wmts_url(x,y):
    return (f'{SERVICE}?layer=Itabira:mosaico_urbano&style=&tilematrixset=EPSG%3A900913'
      f'&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng'
      f'&TileMatrix=EPSG%3A900913%3A{Z}&TileCol={x}&TileRow={y}')

def register(number,path,base_half):
    doc=pymupdf.open(path); page=doc[0]
    xref=page.get_images(full=True)[0][0]
    info=doc.extract_image(xref)
    img=Image.open(io.BytesIO(info['image'])).convert('RGB')
    image_path=PRINT_DIR/f'geoportal_impressao{number}_pagina.png'
    img.save(image_path,optimize=True)
    x0,y0,x1,y1=PAGE_CROP
    crop=np.asarray(img.crop(PAGE_CROP),dtype=np.uint8)
    fit=REGISTRATION[number];scale=fit['scale'];angle=fit['rotation_rad']
    matrix=np.asarray([[math.cos(angle),-math.sin(angle)],[math.sin(angle),math.cos(angle)]])*scale
    translation=np.asarray(fit['translation_half_raster_xy'])
    corners=np.asarray([[0,0],[crop.shape[1],0],[crop.shape[1],crop.shape[0]],[0,crop.shape[0]]])
    ref_points=(corners@matrix.T+translation)*2 # base_half is exactly half-size
    return img,crop,image_path,{
      'pdf':path.relative_to(ROOT).as_posix(),'pdf_sha256':sha256(path.read_bytes()).hexdigest(),'print_date':'2026-10-26',
      'embedded_raster_pixels':list(img.size),'map_crop_pixels_xyxy':list(PAGE_CROP),
      'page_scale_label':'1:564' if number==1 else '1:1185','crs_label':'WGS84 PseudoMercator (as printed)',
      'model':'similarity fit from ORB feature matches and RANSAC; registration estimated against the project orthophoto composite',
      'feature_matches':fit['feature_matches'],'ransac_inliers':fit['ransac_inliers'],
      'median_inlier_residual_in_half_raster_pixels':fit['median_inlier_residual_in_half_raster_pixels'],
      'source_to_model_transform':{'scale':scale,'rotation_rad':angle,
        'translation_half_raster_xy':translation.tolist(),'translation_full_raster_xy':(translation*2).tolist()},
      'crop_corner_model_raster_pixels_xy':ref_points.tolist(),'reference_image':'saida/satelite.png'
    }

base=np.asarray(Image.open(ROOT/'saida'/'satelite.png').convert('RGB').resize((2560,2560),Image.Resampling.LANCZOS))
records=[]; crops=[]
for number,path in enumerate(sorted(PDF_DIR.glob('Imagem para*.pdf')),1):
    _,crop,_,record=register(number,path,base)
    records.append(record);crops.append(crop)
if len(records)<2: raise RuntimeError('Expected both Geoportal print PDFs.')

# Approximate mapping from the project mosaic raster to its recorded WGS84 bounds.
manifest=json.load(open(REF/'ortofoto_itabira_2020_mosaico.json',encoding='utf-8'))
b=manifest['bbox_wgs84']; width,height=manifest['model_raster_px']
points=np.asarray(records[1]['crop_corner_model_raster_pixels_xy'],float)
corners=[]
for x,y in points:
    corners.append({'longitude':b['west']+(x/width)*(b['east']-b['west']),
                    'latitude':b['north']-(y/height)*(b['north']-b['south'])})
west=min(p['longitude'] for p in corners);east=max(p['longitude'] for p in corners)
south=min(p['latitude'] for p in corners);north=max(p['latitude'] for p in corners)
pad_lon=(east-west)*.04;pad_lat=(north-south)*.04
west-=pad_lon;east+=pad_lon;south-=pad_lat;north+=pad_lat
x0,y0=tilexy(west,north);x1,y1=tilexy(east,south)
coords=[(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1)]
print(f'PDF2 registered: {len(coords)} z{Z} tiles; bbox WGS84 {west:.8f},{south:.8f},{east:.8f},{north:.8f}',flush=True)

def get_tile(pair):
    x,y=pair;p=TILE_DIR/f'{x}_{y}.png'
    if p.exists():
        try:
            if Image.open(p).size==(256,256):return (x,y,'cached',p.stat().st_size)
        except Exception:pass
    last=''
    for attempt in range(3):
        try:
            r=requests.get(wmts_url(x,y),headers={'User-Agent':'Pedreira-3D/1.0 (orthophoto reference)'},verify=False,timeout=35)
            if r.ok and 'image/png' in r.headers.get('content-type',''):
                im=Image.open(io.BytesIO(r.content)).convert('RGBA')
                if im.size==(256,256):
                    a=np.asarray(im).copy();a[np.all(a[:,:,:3]==0,axis=2),3]=0
                    Image.fromarray(a,'RGBA').save(p,optimize=True)
                    return (x,y,'saved' if a[:,:,3].any() else 'nodata',len(r.content))
            last=f'HTTP {r.status_code}'
        except Exception as ex:last=type(ex).__name__
    return (x,y,'error:'+last,0)

results=[]
with ThreadPoolExecutor(max_workers=6) as pool:
    futures=[pool.submit(get_tile,c) for c in coords]
    for i,f in enumerate(as_completed(futures),1):
        results.append(f.result())
        if i%25==0 or i==len(coords):print(f'{i}/{len(coords)} z{Z} tiles',flush=True)
counts={}
for _,_,status,_ in results:counts[status]=counts.get(status,0)+1
mosaic=Image.new('RGBA',((x1-x0+1)*256,(y1-y0+1)*256),(0,0,0,0))
for x,y,_,_ in results:
    p=TILE_DIR/f'{x}_{y}.png'
    if p.exists():
        try:mosaic.alpha_composite(Image.open(p).convert('RGBA'),((x-x0)*256,(y-y0)*256))
        except Exception:pass
patch_path=PRINT_DIR/'geoportal_ortofoto2020_area_impressao_z21.png'
mosaic.save(patch_path,optimize=True)

def mercx(lon):return EARTH*math.radians(lon)
def mercy(lat):return EARTH*math.asinh(math.tan(math.radians(lat)))
res=WORLD/(256*N)
tile_bounds={'west':x0*256*res-WORLD/2,'east':(x1+1)*256*res-WORLD/2,
             'north':WORLD/2-y0*256*res,'south':WORLD/2-(y1+1)*256*res}
meta={'source':'Geoportal Prefeitura de Itabira WMTS Itabira:mosaico_urbano, orthophoto layer labeled 2020',
 'service':SERVICE,'imagery_year':2020,'zoom':Z,'tile_matrix':'EPSG:900913','tile_count_requested':len(coords),
 'tile_count_data':counts.get('saved',0)+counts.get('cached',0),'tile_status_counts':counts,
 'tile_range':{'x_min':x0,'x_max':x1,'y_min':y0,'y_max':y1},'tile_files_folder':str(TILE_DIR.relative_to(ROOT)),
 'patch_image':str(patch_path.relative_to(ROOT)),'patch_raster_pixels':list(mosaic.size),
 'patch_bounds_wgs84_estimated':{'west':west,'south':south,'east':east,'north':north},
 'tile_mosaic_bounds_web_mercator_m':tile_bounds,'web_mercator_pixel_size_m':res,
 'printout_registration':records,'pdf2_crop_bbox_wgs84_estimated':{'west':min(p['longitude'] for p in corners),'south':min(p['latitude'] for p in corners),'east':max(p['longitude'] for p in corners),'north':max(p['latitude'] for p in corners)},
 'pdf2_corner_coordinates_wgs84':corners,
 'limits':'PDFs are printouts without embedded georeferencing; coordinates are estimated by visual feature registration against the project ortho. WMTS z21 tile coordinates are exact in the recorded EPSG:900913 tile matrix.'}
json.dump(meta,open(PRINT_DIR/'geoportal_printouts_georeferenciados_z21.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('Mosaic saved',patch_path,mosaic.size,'statuses',counts,flush=True)
