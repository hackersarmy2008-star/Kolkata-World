"""Offline ground surface bake. Pipe tools/road-input.mjs into this script."""
import json,sys,math
from pathlib import Path
import numpy as np
import shapely as g

root=Path('public')
out=root/'v6'
out.mkdir(exist_ok=True)
def write(file,obj):
    (out/file).write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False)+'\n')
def read(file):
    return json.loads((root/(file+'.json')).read_text())
data=json.load(sys.stdin)
lines=np.array(data['lines'])
axes=g.linestrings(lines[:,:4].reshape(-1,2,2))
# Round end joins, including short branches and junction islands. A spatial halo
# supplies identical input on both sides of each tile edge.
tree=g.STRtree(axes)
def polygons(shape):
    if shape.is_empty:return
    if shape.geom_type=='Polygon':
        yield shape
    elif hasattr(shape,'geoms'):
        for child in shape.geoms:yield from polygons(child)
def encode(shape):
    return [[[[round(x,4),round(z,4)] for x,z in list(r.coords)[:-1]] for r in [p.exterior,*p.interiors]] for p in polygons(shape) if p.area>1e-6]
def union(ids,pad):
    if not len(ids):return g.Polygon()
    segments=g.buffer(axes[ids],lines[ids,4]*.5+pad,quad_segs=2)
    return g.union_all(segments,grid_size=.0001)
tiles=read('optimized/manifest')['chunks']
ground={}
for i,t in enumerate(tiles):
    x,z=t['x'],t['z']
    bounds=g.box(x,z,x+250,z+250)
    ids=tree.query(g.box(x-18,z-18,x+268,z+268))
    road=union(ids,0)
    walk=union(ids[lines[ids,4]>=5],1.35)
    street=g.intersection(road,bounds,grid_size=.0001)
    paving=g.difference(g.intersection(walk,bounds,grid_size=.0001),road,grid_size=.0001)
    ground[t['id']]=street
    write(t['id']+'.json',dict(road=encode(street),walk=encode(paving)))
    if i%100==0:print('baked',i,flush=True)
# Count connected components without manufacturing links over water or overpasses.
parent={}
def find(a):
    while parent.setdefault(a,a)!=a:
        parent[a]=parent[parent[a]]
        a=parent[a]
    return a
def key(p):return tuple(round(a,4) for a in p)
for a,b in data['edges']:parent[find(key(a))]=find(key(b))
from collections import Counter
sizes=Counter(find(k) for k in parent)
print('road graph',len(parent),len(sizes),sizes.most_common(1),flush=True)
exec(Path('tools/spawns.py').read_text())
