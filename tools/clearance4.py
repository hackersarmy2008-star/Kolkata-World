"""Report ground roads impassable even at centre. Requires Shapely 2."""
import json,subprocess,shapely as g
from shapely.geometry import shape
from pathlib import Path
root=Path('public')
path=root/'v6/setbacks.json'
patch=json.loads(path.read_text())
buildings={}
for file in (root/'v5').glob('chunk_*.json'):
    for i,f in json.loads(file.read_text()).get('footprints',{}).items():
        if i in buildings or f['type'] not in ['Polygon','MultiPolygon']:continue
        if str(i) in patch:f={'type':'MultiPolygon','coordinates':patch[str(i)]}
        buildings[i]=g.make_valid(shape(f))
tree=g.STRtree(list(buildings.values()))
data=json.loads(subprocess.check_output(['node','tools/streets4.mjs','--axes']))
axes=g.linestrings([[row[1:3],row[3:]] for row in data])
blocked=tree.query(axes,predicate='dwithin',distance=.96)[0]
patch['blocked']=sorted(set(data[k][0] for k in blocked))
print(len(buildings),len(data),len(patch['blocked']))
path.write_text(json.dumps(patch,separators=(',',':')))
