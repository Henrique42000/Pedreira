import json
data = json.load(open('saida/osm_cache.json', encoding='utf-8'))
pardal = [e for e in data if e.get('type')=='way' and 'Pardal' in str(e.get('tags',{}).get('name',''))]
for e in pardal:
    tags = e.get('tags',{})
    geom = e.get('geometry',[])
    eid = e['id']
    name = tags.get('name','N/A')
    hw = tags.get('highway','N/A')
    npts = len(geom)
    print(f"ID:{eid} Name:{name} highway:{hw} pts:{npts}")
    if geom:
        first = geom[0]; last = geom[-1]
        print(f"  first: ({first['lat']:.6f},{first['lon']:.6f})")
        print(f"  last:  ({last['lat']:.6f},{last['lon']:.6f})")

print("\n--- BR / MG-462 ---")
br = [e for e in data if e.get('type')=='way' and ('MG-462' in str(e.get('tags',{}).get('ref','')) or 'MG-462' in str(e.get('tags',{}).get('name','')) or 'Anel' in str(e.get('tags',{}).get('name','')))]
for e in br:
    tags = e.get('tags',{})
    geom = e.get('geometry',[])
    eid = e['id']
    name = tags.get('name','N/A')
    ref = tags.get('ref','N/A')
    hw = tags.get('highway','N/A')
    npts = len(geom)
    print(f"ID:{eid} Name:{name} Ref:{ref} highway:{hw} pts:{npts}")
