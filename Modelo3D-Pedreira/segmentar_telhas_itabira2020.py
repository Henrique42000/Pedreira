import json, math, time
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.signal.windows import gaussian
from skimage.measure import find_contours

ROOT=Path(__file__).resolve().parent
REF=ROOT/'saida'/'referencias_satelite'
IMAGE=ROOT/'saida'/'satelite.png'
MODEL=REF/'modelos'/'hotosm_dinov3s_buildings.onnx'
OUT=REF/'modelos'; OUT.mkdir(exist_ok=True)
img=np.asarray(Image.open(IMAGE).convert('RGB'),dtype=np.uint8)
h,w,_=img.shape
window=256; stride=256; threshold=.4371
mean=np.array([.4296737853453577,.4001659668453235,.34333372802741474],np.float32)
std=np.array([.2056069389373208,.16738555558380538,.1598986422586595],np.float32)
opts=ort.SessionOptions();opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;opts.intra_op_num_threads=4;opts.inter_op_num_threads=1
session=ort.InferenceSession(str(MODEL),sess_options=opts,providers=['CPUExecutionProvider'])
def starts(size):
 a=list(range(0,max(1,size-window+1),stride))
 if a[-1]+window<size:a.append(size-window)
 return a
rows,cols=starts(h),starts(w);positions=[(r,c) for r in rows for c in cols]
print(f'Entrada municipal 2020 + satelite 2023: {w}x{h}; {len(positions)} recortes de 256px; stride {stride}.',flush=True)
weight=gaussian(window,std=window*.125).astype(np.float32);kernel=np.outer(weight,weight);kernel/=kernel.max()
acc=np.zeros((h,w,3),np.float32);den=np.zeros((h,w),np.float32)
in_name=session.get_inputs()[0].name;out_name=session.get_outputs()[0].name
start=time.time()
for i,(r,c) in enumerate(positions,1):
 tile=img[r:r+window,c:c+window].astype(np.float32)/255.0
 x=((tile-mean)/std).transpose(2,0,1)[None].astype(np.float32)
 logits=session.run([out_name],{in_name:x})[0][0]
 mask=1/(1+np.exp(-np.clip(logits[0],-30,30)))
 boundary=1/(1+np.exp(-np.clip(logits[1],-30,30)))
 distance=np.tanh(logits[2])
 acc[r:r+window,c:c+window,0]+=mask*kernel
 acc[r:r+window,c:c+window,1]+=boundary*kernel
 acc[r:r+window,c:c+window,2]+=distance*kernel
 den[r:r+window,c:c+window]+=kernel
 if i%40==0 or i==len(positions):print(f'{i}/{len(positions)} recortes ({time.time()-start:.0f}s)',flush=True)
prob=acc/den[...,None]
mask=prob[:,:,0]>=threshold
components,ncomp=ndimage.label(mask)
areas=np.bincount(components.ravel()); instance_count=int((areas[1:]>=9).sum())
# Red outline of the model's per-pixel roof mask.
base=Image.open(IMAGE).convert('RGB');draw=ImageDraw.Draw(base)
for contour in find_contours(mask.astype(np.uint8),.5):
 if len(contour)>3:draw.line([(float(c),float(r)) for r,c in contour],fill=(255,0,0),width=2)
base.save(REF/'pedreira_telhas_dino2020_vermelho.png',optimize=True)
# Compare prediction against existing source footprints (cyan) over the same orthophoto.
compare=Image.open(IMAGE).convert('RGB');d=ImageDraw.Draw(compare)
manifest=json.load(open(REF/'ortofoto_itabira_2020_mosaico.json',encoding='utf-8'));bbox=manifest['bbox_wgs84']
def px(lon,lat):return ((lon-bbox['west'])/(bbox['east']-bbox['west'])*(w-1),(bbox['north']-lat)/(bbox['north']-bbox['south'])*(h-1))
for feature in json.load(open(ROOT/'saida'/'overture_buildings.geojson',encoding='utf-8')).get('features',[]):
 geom=feature.get('geometry') or {};cs=geom.get('coordinates') or [];polys=cs if geom.get('type')=='MultiPolygon' else [cs] if geom.get('type')=='Polygon' else []
 for poly in polys:
  for ring in poly:
   pts=[px(lon,lat) for lon,lat,*_ in ring]
   if len(pts)>2:d.line(pts+[pts[0]],fill=(0,220,255),width=2)
for contour in find_contours(mask.astype(np.uint8),.5):
 if len(contour)>3:d.line([(float(c),float(r)) for r,c in contour],fill=(255,20,20),width=2)
compare.save(REF/'comparacao_telhas_dino2020_overture.png',optimize=True)
meta={'model':'HOTOSM DINOv3-S Buildings ONNX','source':'Geoportal Itabira Ortofoto 2020 urban + Esri World Imagery 2023 no-data gaps','bbox_wgs84':bbox,'input_pixels':[w,h],'input_resolution_ground_m_per_pixel_approx':1400/w,'threshold':threshold,'window_px':window,'stride_px':stride,'windows':len(positions),'connected_components':int(ncomp),'components_area_ge_9_px':instance_count,'inference_seconds':round(time.time()-start,1),'files':['pedreira_telhas_dino2020_vermelho.png','comparacao_telhas_dino2020_overture.png'],'note':'Prediction remains an auxiliary roof mask; Overture footprints are retained where the model misses or merges adjacent roofs.'}
json.dump(meta,open(OUT/'hotosm_execucao_ortofoto2020.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('Detection finished; components',ncomp,'>=9px',instance_count,flush=True)
