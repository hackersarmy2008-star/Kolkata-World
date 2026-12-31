"""Repair sub-20 cm ground seams left by clipping grazing ribbons."""
import json,sys
from pathlib import Path
import shapely as g
base=Path('public/v6')
out=Path(sys.argv[1]) if len(sys.argv)>1 else base
tiles={}
for f in base.glob('*_*.json'):
    tiles[tuple(map(int,f.stem.split('_')))]=g.GeometryCollection([g.Polygon(r[0],r[1:]) for r in json.loads(f.read_text())['road']])
def encode(geom):
    return [[[list(p) for p in list(ring.coords)[:-1]] for ring in [p.exterior,*p.interiors]] for p in g.get_parts(geom) if p.geom_type=='Polygon' and p.area>1e-7]
changed=set()
for (i,j),a in tiles.items():
    x,z=250*i,250*j
    for ix,iz in [(1,0),(0,1)]:
        b=tiles.get((i+ix,j+iz))
        if b is None:continue
        edge=g.LineString([(x+ix*250,z+iz*250),(x+250,z+250)])
        def spans(coll):
            return g.union_all([g.intersection(poly,edge) for poly in g.get_parts(coll)])
        s,t=spans(a),spans(b)
        for tile,missing in [((i,j),t.difference(s)),((i+ix,j+iz),s.difference(t))]:
            if missing.length<=.001:continue
            assert missing.length<.20
            u,v=tile
            # A flat ended apron stays within the neighbour's road interval.
            patch=missing.buffer(.12,cap_style='flat').intersection(g.box(250*u,250*v,250*u+250,250*v+250))
            tiles[tile]=g.union_all([tiles[tile],patch])
            changed.add(tile)
for key in sorted(changed):
    tile=f'{key[0]}_{key[1]}.json'
    d=json.loads((base/tile).read_text())
    d['road']=encode(tiles[key])
    walk=g.union_all([g.Polygon(r[0],r[1:]) for r in d['walk']])
    d['walk']=encode(walk.difference(tiles[key]))
    (out/tile).write_text(json.dumps(d,separators=(',',':'))+'\n')
print('Stitched',len(changed))
