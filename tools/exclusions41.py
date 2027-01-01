"""Omit unbridged submerged edges from both client and room-server routes."""
import json,sys
from pathlib import Path
import numpy as np
import shapely as g
from shapely.geometry import shape
p=Path('public/v41/terrain.json')
data=json.loads(p.read_text())
features=json.loads(Path('public/map/chunks/water_features.json').read_text())
water=g.union_all([g.make_valid(shape(f)) for f in features if f['type'].endswith('Polygon')])
g.prepare(water)
edges=np.asarray(json.load(sys.stdin)['lines'])[:,:4]
ids=g.intersects(water,g.linestrings(edges.reshape(-1,2,2)))
data['submerged']=[','.join(str(int(np.floor(x*1000+.5))) for x in edge) for edge in edges[ids]]
print('closed',sum(ids))
p.write_text(json.dumps(data,separators=(',',':')))
