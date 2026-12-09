import json, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from skimage.feature import peak_local_max
from skimage.morphology import h_maxima
from skimage.segmentation import watershed
from skimage.measure import find_contours, regionprops
from shapely.geometry import Polygon, MultiPolygon, mapping
from shapely.validation import make_valid

root=Path(__file__).resolve().parent
ref=root/'saida'/'referencias_satelite'
meta=json.load(open(ref/'imagens_usadas.json',encoding='utf-8'))
bbox=meta['bbox_wgs84_aproximada']
npz=np.load(ref/'modelos'/'hotosm_probabilidades.npz')
prob=np.asarray(npz['building_probability'],dtype=np.float32)
distance=np.asarray(npz['distance'],dtype=np.float32)
fg=prob>=float(npz['threshold'])
components,nc=ndimage.label(fg)
areas=np.bincount(components.ravel()); large=areas>1500; large[0]=False
large_mask=large[components]; small=fg&~large_mask
seeds=np.zeros_like(fg)
pts=peak_local_max(distance,min_distance=6,labels=small.astype(np.uint8),exclude_border=False)
if len(pts): seeds[tuple(pts.T)]=True
if large_mask.any():
    ld=distance.copy(); ld[~large_mask]=float(ld[large_mask].min())
    seeds |= h_maxima(ld,.2).astype(bool)&large_mask
markers,n=ndimage.label(seeds)
labels=watershed(-distance,markers=markers,mask=fg).astype(np.uint32) if n else components.astype(np.uint32)
H,W=fg.shape
features=[]
for reg in regionprops(labels):
    label_id=int(reg.label); area=int(reg.area)
    if area<9: continue
    minr,minc,maxr,maxc=reg.bbox
    region=labels[minr:maxr,minc:maxc]==label_id
    contours=find_contours(region.astype(np.uint8),0.5)
    if not contours: continue
    contour=max(contours,key=len)
    if len(contour)<4: continue
    coords=[]
    for row,col in contour:
        row+=minr; col+=minc
        lon=bbox['longitude_min']+(col/(W-1))*(bbox['longitude_max']-bbox['longitude_min'])
        lat=bbox['latitude_max']-(row/(H-1))*(bbox['latitude_max']-bbox['latitude_min'])
        coords.append((lon,lat))
    poly=make_valid(Polygon(coords))
    if isinstance(poly,MultiPolygon): poly=max(poly.geoms,key=lambda g:g.area)
    elif poly.geom_type=='GeometryCollection':
        candidates=[g for g in poly.geoms if g.geom_type=='Polygon']
        if not candidates: continue
        poly=max(candidates,key=lambda g:g.area)
    if poly.is_empty or poly.area<=0: continue
    mean_score=float(prob[minr:maxr,minc:maxc][region].mean())
    features.append({'type':'Feature','properties':{'id':label_id,'score':round(mean_score,4),'pixels':area,'source':'HOTOSM DINOv3-S roof segmentation'},'geometry':mapping(poly)})
fc={'type':'FeatureCollection','name':'Pedreira roofs segmented by HOTOSM DINOv3-S','crs':{'type':'name','properties':{'name':'EPSG:4326'}},'bbox':[bbox['longitude_min'],bbox['latitude_min'],bbox['longitude_max'],bbox['latitude_max']],'features':features}
json.dump(fc,open(ref/'modelos'/'pedreira_hotosm_telhas.geojson','w',encoding='utf-8'),ensure_ascii=False)
# Instance boundaries show how watershed split touching roofs.
im=Image.open(ref/'pedreira_satelite_nivel18.png').convert('RGB')
draw=ImageDraw.Draw(im)
for f in features:
    ring=f['geometry']['coordinates'][0]
    points=[]
    for lon,lat in ring:
        x=(lon-bbox['longitude_min'])/(bbox['longitude_max']-bbox['longitude_min'])*(W-1)
        y=(bbox['latitude_max']-lat)/(bbox['latitude_max']-bbox['latitude_min'])*(H-1)
        points.append((x,y))
    if len(points)>2: draw.line(points+[points[0]],fill=(255,0,0),width=2)
im.save(ref/'pedreira_hotosm_telhas_instancias.png',optimize=True)
run=json.load(open(ref/'modelos'/'hotosm_execucao.json',encoding='utf-8'))
run['geojson_polygons']=len(features)
run['segmentation_note']='Predicted roof mask polygons; useful as a roof-shape layer, not a complete building inventory.'
json.dump(run,open(ref/'modelos'/'hotosm_execucao.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('GeoJSON polygons:',len(features),'instances from',nc,'components')




