"""Clip derived ground-floor shells against V6 street polygons. Requires Shapely 2."""
import json, math
from pathlib import Path
import shapely as g
from shapely.geometry import shape, mapping
root=Path('public')
tiles=json.loads((root/'optimized/manifest.json').read_text())['chunks']
def read(filename):return json.loads((root/filename).read_text())
def polygons(s):
    if s.geom_type=='Polygon':
        if s.area>0.25:yield s
    elif hasattr(s,'geoms'):
        for child in s.geoms:yield from polygons(child)
def surface(parts):
    return [g.make_valid(g.Polygon(p[0],p[1:])) for p in parts if len(p[0])>=3]
roads=[];walk=[]
for t in tiles:
    f=read('v6/'+t['id']+'.json')
    roads.extend(surface(f['road']))
    walk.extend(surface(f['walk']))
trees=[g.STRtree(roads),g.STRtree(walk)]
seen=set();patch={};counts=[0,0];unresolved=0
for t in tiles:
    data=read('v5/chunk_'+t['id']+'.json')
    for i in data.get('buildings',[]):
        if i in seen:continue
        seen.add(i)
        f=data['footprints'][str(i)]
        if f['type']!='Polygon':continue
        a=g.make_valid(shape(f))
        if a.area<1:continue
        b=a
        for j,tree in enumerate(trees):
            ids=tree.query(b,predicate='intersects')
            if not len(ids):continue
            c=b.difference(g.union_all(tree.geometries.take(ids)),grid_size=.001)
            if b.area-c.area<.04:continue
            counts[j]+=1
            if c.area<max(2,a.area*(.15 if j==0 else .55)):
                unresolved+=1
                continue
            b=c
        if a.area-b.area>.035:
            rings=[mapping(p)['coordinates'] for p in polygons(b)]
            if rings:patch[i]=rings
print(len(seen),counts,len(patch),unresolved)
(root/'v6/setbacks.json').write_text(json.dumps(patch,separators=(',',':')))
