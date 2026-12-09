import concurrent.futures as cf
import json, math, os, time
from pathlib import Path
import requests, urllib3
from PIL import Image, ImageOps
import numpy as np
urllib3.disable_warnings()

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'saida'/'referencias_satelite'
TILE_DIR=OUT/'itabira_ortofoto2020_tiles_z20'
TILE_DIR.mkdir(parents=True,exist_ok=True)
LAT0,LON0,R=-19.5944,-43.1938,700
LAT_M,LON_M=110574.0,111320.0*math.cos(math.radians(LAT0))
LAT_MIN,LAT_MAX=LAT0-R/LAT_M,LAT0+R/LAT_M
LON_MIN,LON_MAX=LON0-R/LON_M,LON0+R/LON_M
Z=20; N=2**Z; EARTH=6378137.0; WORLD=2*math.pi*EARTH; RES=WORLD/(256*N)
def tilexy(lon,lat):
    x=int((lon+180.0)/360*N)
    y=int((1.0-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N)
    return x,y
x0,y0=tilexy(LON_MIN,LAT_MAX); x1,y1=tilexy(LON_MAX,LAT_MIN)
coords=[(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1)]
base='https://sit.itabira.mg.gov.br/geoserver/gwc/service/wmts'
def url(x,y):
    return (f'{base}?layer=Itabira:mosaico_urbano&style=&tilematrixset=EPSG%3A900913&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix=EPSG%3A900913%3A{Z}&TileCol={x}&TileRow={y}')
def get_tile(pair):
    x,y=pair; path=TILE_DIR/f'{x}_{y}.png'
    if path.exists():
        try:
            im=Image.open(path).convert('RGBA'); arr=np.asarray(im)
            if np.any(arr[:,:,:3]): return (x,y,'cached',path.stat().st_size)
        except Exception: pass
    err=''
    for attempt in range(3):
        try:
            r=requests.get(url(x,y),headers={'User-Agent':'Pedreira-3D/1.0 (orthophoto reference)'},verify=False,timeout=30)
            if r.status_code==200 and 'image/png' in r.headers.get('content-type',''):
                im=Image.open(__import__('io').BytesIO(r.content)).convert('RGBA')
                arr=np.asarray(im)
                if arr.shape[:2]!=(256,256): return (x,y,'bad_dimensions',len(r.content))
                if int(arr[:,:,:3].max())>0:
                    im.save(path,optimize=True)
                    return (x,y,'saved',len(r.content))
                return (x,y,'nodata',len(r.content))
            err=f'HTTP {r.status_code} {r.headers.get("content-type","")}'
        except Exception as e: err=type(e).__name__
        time.sleep(.35*(attempt+1))
    return (x,y,'error:'+err,0)
print(f'Baixando ortofoto municipal zoom {Z}: {len(coords)} blocos x/y {x0}-{x1}, {y0}-{y1}.',flush=True)
results=[]
with cf.ThreadPoolExecutor(max_workers=8) as pool:
    futs=[pool.submit(get_tile,c) for c in coords]
    for i,f in enumerate(cf.as_completed(futs),1):
        results.append(f.result())
        if i%100==0 or i==len(coords): print(f'{i}/{len(coords)} blocos',flush=True)
counts={}
for _,_,status,_ in results: counts[status]=counts.get(status,0)+1
print('Status dos tiles:',counts,flush=True)
# Stitch cached/non-empty Web Mercator tiles.
mosaic=Image.new('RGBA',((x1-x0+1)*256,(y1-y0+1)*256),(0,0,0,0))
for x,y,status,_ in results:
    path=TILE_DIR/f'{x}_{y}.png'
    if not path.exists(): continue
    try:
        tile=Image.open(path).convert('RGBA')
        a=np.asarray(tile).copy()
        a[np.all(a[:,:,:3]==0,axis=2),3]=0
        tile=Image.fromarray(a,'RGBA')
        mosaic.alpha_composite(tile,((x-x0)*256,(y-y0)*256))
    except Exception: pass
# Reproject the small (~1.4 km) area from Web Mercator into the model's local square.
def mercx(lon): return EARTH*math.radians(lon)
def mercy(lat): return EARTH*math.asinh(math.tan(math.radians(lat)))
left=mercx(LON_MIN); right=mercx(LON_MAX); top=mercy(LAT_MAX); bottom=mercy(LAT_MIN)
pix_per_m=1.0/RES
src_left=(left+WORLD/2)*pix_per_m-x0*256
src_right=(right+WORLD/2)*pix_per_m-x0*256
src_top=(WORLD/2-top)*pix_per_m-y0*256
src_bottom=(WORLD/2-bottom)*pix_per_m-y0*256
side=5120
coeff=((src_right-src_left)/side,0,src_left,0,(src_bottom-src_top)/side,src_top)
ortho=mosaic.transform((side,side),Image.Transform.AFFINE,coeff,resample=Image.Resampling.BILINEAR)
ortho.save(OUT/'pedreira_ortofoto_municipal_2020.png',optimize=True)
# Composite municipal ortho over the already saved 2023 satellite background.
base_img=Image.open(OUT/'pedreira_satelite_usada_no_modelo.png').convert('RGB').resize((side,side),Image.Resampling.LANCZOS).convert('RGBA')
base_img.alpha_composite(ortho)
composite=base_img.convert('RGB')
composite.save(ROOT/'saida'/'satelite.png',optimize=True)
# Persist every tile coordinate, its status, and image geographic bounds.
manifest={
 'source':'Geoportal da Prefeitura de Itabira, WMTS layer Itabira:mosaico_urbano (Ortofoto 2020 1:1000 - Urbano)',
 'service':base+'/gwc/service/wmts',
 'imagery_year':2020,
 'tile_zoom':Z,
 'tile_matrix':'EPSG:900913',
 'tile_count_total':len(coords),
 'tile_count_data':counts.get('saved',0)+counts.get('cached',0),
 'tile_range':{'x_min':x0,'x_max':x1,'y_min':y0,'y_max':y1},
 'model_center_wgs84':{'lat':LAT0,'lon':LON0},
 'model_extent_m':{'x_min':-R,'x_max':R,'y_min':-R,'y_max':R},
 'bbox_wgs84':{'west':LON_MIN,'south':LAT_MIN,'east':LON_MAX,'north':LAT_MAX},
 'model_raster_px':[side,side],
 'sampled_ground_resolution_m_per_pixel_approx':(2*R)/side,
 'source_tiles_folder':str(TILE_DIR.relative_to(ROOT)),
 'composite':'saida/satelite.png',
 'composite_logic':'Municipal 2020 orthophoto where present; previous Esri 2023 imagery in no-data gaps.',
 'tiles':[{'x':x,'y':y,'status':status,'bytes':size} for x,y,status,size in sorted(results,key=lambda q:(q[1],q[0]))]
}
with open(OUT/'ortofoto_itabira_2020_mosaico.json','w',encoding='utf-8') as f: json.dump(manifest,f,ensure_ascii=False,indent=2)
print('Ortofoto recortada:',ortho.size,'composicao:',composite.size,'tiles:',counts,flush=True)
