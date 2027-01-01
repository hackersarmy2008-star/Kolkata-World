"""Offline ground surface bake. Pipe tools/road-input.mjs into this script."""
import json,sys,math
from pathlib import Path
import numpy as np
import shapely as g

root=Path('public')
out=root/'v41'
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
from shapely.geometry import shape
wet=g.union_all([g.make_valid(shape(f)) for f in read("map/chunks/water_features") if f["type"].endswith("Polygon")])
waters=g.STRtree(list(g.get_parts(wet)))
for i,t in enumerate(tiles):
    x,z=t['x'],t['z']
    bounds=g.box(x,z,x+250,z+250)
    ids=tree.query(g.box(x-18,z-18,x+268,z+268))
    road=union(ids,0)
    walk=union(ids[lines[ids,4]>=5],1.35)
    street=g.intersection(road,bounds,grid_size=.0001)
    paving=g.difference(g.intersection(walk,bounds,grid_size=.0001),road,grid_size=.0001)
    for k in waters.query(bounds):
        street=g.difference(street,waters.geometries[k],grid_size=.0001)
        paving=g.difference(paving,waters.geometries[k],grid_size=.0001)
    ground[t['id']]=street
    write(t['id']+'.json',dict(road=encode(street),walk=encode(paving)))
