"""Compare actual ground coverage on each side of all adjoining tile edges."""
import json
from pathlib import Path
import shapely as g
base=Path('public/v6')
tiles={}
def read(path):
    return json.loads(path.read_text())
for f in base.glob('*_*.json'):
    polys=[g.Polygon(r[0],r[1:]) for r in read(f)['road']]
    tiles[tuple(map(int,f.stem.split('_')))]=g.GeometryCollection(polys)
errors=[]
pairs=0
for (i,j),a in tiles.items():
    x,z=250*i,250*j
    for ix,iz in [(1,0),(0,1)]:
        b=tiles.get((i+ix,j+iz))
        if b is None:continue
        edge=g.LineString([(x+ix*250,z+iz*250),(x+250,z+250)])
        pairs+=1
        def spans(coll):
            return g.union_all([g.intersection(poly,edge) for poly in coll.geoms])
        gap=spans(a).symmetric_difference(spans(b)).length
        if gap>.001:errors.append([i,j,ix,iz,gap])
print('paired edges',pairs,'mismatches > 1mm',len(errors),'examples',errors[:10])
assert not errors
