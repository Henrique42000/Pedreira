import json, os, time
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.signal.windows import gaussian
from scipy import ndimage
from skimage.feature import peak_local_max
from skimage.morphology import h_maxima
from skimage.segmentation import watershed
from skimage.measure import find_contours

ROOT=Path(__file__).resolve().parent
REF=ROOT/'saida'/'referencias_satelite'
IMAGE=REF/'pedreira_satelite_nivel18.png'
MODEL=REF/'modelos'/'hotosm_dinov3s_buildings.onnx'
OUT=REF/'modelos'

im=Image.open(IMAGE).convert('RGB')
img=np.asarray(im,dtype=np.uint8)
h,w,_=img.shape
window=256
stride=192
mean=np.array([0.4296737853453577,0.4001659668453235,0.34333372802741474],np.float32)
std=np.array([0.2056069389373208,0.16738555558380538,0.1598986422586595],np.float32)
opts=ort.SessionOptions(); opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL; opts.intra_op_num_threads=4; opts.inter_op_num_threads=1
session=ort.InferenceSession(str(MODEL),sess_options=opts,providers=['CPUExecutionProvider'])

def starts(size):
    a=list(range(0,max(1,size-window+1),stride))
    if a[-1]+window<size: a.append(size-window)
    return a
rows,cols=starts(h),starts(w)
positions=[(r,c) for r in rows for c in cols]
print(f'Imagem {w}x{h}; {len(positions)} recortes de {window}px; provedor CPU.',flush=True)
weights=gaussian(window,std=window*0.125)
kernel=np.outer(weights,weights).astype(np.float32); kernel/=kernel.max()
acc=np.zeros((h,w,3),np.float32); denom=np.zeros((h,w),np.float32)
input_name=session.get_inputs()[0].name; output_name=session.get_outputs()[0].name
for i,(r,c) in enumerate(positions,1):
    tile=img[r:r+window,c:c+window].astype(np.float32)/255.0
    tile=(tile-mean)/std
    x=tile.transpose(2,0,1)[None].astype(np.float32)
    logits=session.run([output_name],{input_name:x})[0][0]
    mask=1.0/(1.0+np.exp(-np.clip(logits[0],-30,30)))
    bound=1.0/(1.0+np.exp(-np.clip(logits[1],-30,30)))
    dist=np.tanh(logits[2])
    acc[r:r+window,c:c+window,0]+=mask*kernel
    acc[r:r+window,c:c+window,1]+=bound*kernel
    acc[r:r+window,c:c+window,2]+=dist*kernel
    denom[r:r+window,c:c+window]+=kernel
    if i%10==0 or i==len(positions): print(f'{i}/{len(positions)} recortes',flush=True)
prob=acc/denom[...,None]
threshold=0.4371
fg=prob[:,:,0]>=threshold
components,nc=ndimage.label(fg)
areas=np.bincount(components.ravel())
large=areas>1500; large[0]=False
large_mask=large[components]; small_mask=fg & ~large_mask
seeds=np.zeros_like(fg)
coords=peak_local_max(prob[:,:,2],min_distance=6,labels=small_mask.astype(np.uint8),exclude_border=False)
if len(coords): seeds[tuple(coords.T)]=True
if large_mask.any():
    large_distance=prob[:,:,2].astype(np.float32,copy=True)
    large_distance[~large_mask]=float(large_distance[large_mask].min())
    seeds |= h_maxima(large_distance,0.2).astype(bool)&large_mask
markers,nmarkers=ndimage.label(seeds)
labels=watershed(-prob[:,:,2],markers=markers,mask=fg).astype(np.uint32) if nmarkers else components.astype(np.uint32)
label_areas=np.bincount(labels.ravel())
valid_ids=np.flatnonzero(label_areas>=9); valid_ids=valid_ids[valid_ids!=0]
print(f'Mask threshold {threshold}; {nc} componentes conectados; {len(valid_ids)} instancias apos watershed/filtro de 9 px.',flush=True)
np.savez_compressed(OUT/'hotosm_probabilidades.npz',building_probability=prob[:,:,0].astype(np.float16),boundary_probability=prob[:,:,1].astype(np.float16),distance=prob[:,:,2].astype(np.float16),threshold=np.float32(threshold))

# Red roof masks on imagery and compare with source polygons in cyan.
def coords_px(lon,lat,bbox):
    return ((lon-bbox['longitude_min'])/(bbox['longitude_max']-bbox['longitude_min'])*w,
            (bbox['latitude_max']-lat)/(bbox['latitude_max']-bbox['latitude_min'])*h)
manifest=json.load(open(REF/'imagens_usadas.json',encoding='utf-8'))
bbox=manifest['bbox_wgs84_aproximada']
base=im.copy(); d=ImageDraw.Draw(base)
for contour in find_contours(fg.astype(np.uint8),0.5):
    if len(contour)<4: continue
    pts=[(float(c),float(r)) for r,c in contour]
    d.line(pts,fill=(255,0,0),width=2)
base.save(REF/'pedreira_hotosm_telhas_vermelho.png',optimize=True)
compare=im.copy(); dc=ImageDraw.Draw(compare)
for f in json.load(open(ROOT/'saida'/'overture_buildings.geojson',encoding='utf-8')).get('features',[]):
    geom=f.get('geometry') or {}; cs=geom.get('coordinates') or []
    polys=cs if geom.get('type')=='MultiPolygon' else [cs] if geom.get('type')=='Polygon' else []
    for poly in polys:
        for ring in poly:
            pts=[coords_px(lon,lat,bbox) for lon,lat,*_ in ring]
            if len(pts)>2: dc.line(pts+[pts[0]],fill=(0,220,255),width=2)
for contour in find_contours(fg.astype(np.uint8),0.5):
    if len(contour)<4: continue
    dc.line([(float(c),float(r)) for r,c in contour],fill=(255,20,20),width=2)
compare.save(REF/'comparacao_hotosm_overture.png',optimize=True)

meta={'model':'HOTOSM DINOv3-S Buildings ONNX','model_url':'https://huggingface.co/hotosm/dinov3s-buildings','license':'CC-BY-4.0 (model card; model lineage notes upstream DINOv3 license)','image':str(IMAGE.relative_to(ROOT)),'bbox_wgs84':bbox,'input_px':[w,h],'ground_resolution_m_per_pixel_approx':0.56,'threshold':threshold,'window_px':window,'stride_px':stride,'windows':len(positions),'connected_components':int(nc),'watershed_instances_area_ge_9px':int(len(valid_ids)),'overlay_red':'DINOv3 predicted roof-mask contours','overlay_cyan':'existing Overture/Microsoft building footprints','files':['hotosm_probabilidades.npz','pedreira_hotosm_telhas_vermelho.png','comparacao_hotosm_overture.png']}
json.dump(meta,open(OUT/'hotosm_execucao.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('Arquivos de predicao e comparacao salvos.',flush=True)

