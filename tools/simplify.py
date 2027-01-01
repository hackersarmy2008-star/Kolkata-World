"""Simplify interior runs only. Keep every boundary vertex shared by tiles."""
from pathlib import Path
import json,math
import shapely as g
def ring(r,tol):
    corners=[i for i,(x,z) in enumerate(r) if x%250==0 or z%250==0]
    if not corners:
        return list(map(list,g.Polygon(r).simplify(tol).exterior.coords))[:-1]
    q=r[corners[0]:]+r[:corners[0]]+[r[corners[0]]]
    result=[]
    first=0
    for i,(x,z) in enumerate(q):
        if i and (x%250==0 or z%250==0):
            run=q[first:i+1]
            result.extend(list(g.LineString(run).simplify(tol).coords)[:-1])
            first=i
    return result
def simplify(poly,tol):
    out=[ring(r,tol) for r in poly]
    if any(len(r)<3 for r in out):return poly
    s=g.Polygon(out[0],out[1:])
    return out if s.is_valid else poly
def process(p):
    d=json.loads(p.read_text())
    for k,polys in d.items():
        d[k]=[simplify(poly,.055 if k=='road' else .075) for poly in polys]
    p.write_text(json.dumps(d,separators=(',',':'))+'\n')
if __name__=='__main__':
    for p in sorted(Path('public/v6').glob('*_*.json')):process(p)
