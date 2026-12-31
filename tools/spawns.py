# Executed at the end of roads.py with its ground polygons and input graph.
def obstacles(layer):
    items=[]
    for f in read('map/chunks/'+layer+'_features'):
        if f['type'] in ['Polygon','MultiPolygon']:
            shape=g.from_geojson(json.dumps({'type':f['type'],'coordinates':f['coordinates']}))
            items.append(shape if shape.is_valid else g.make_valid(shape))
    return g.STRtree(items)
buildings=obstacles('buildings')
water=obstacles('water')
from shapely.affinity import rotate,translate
candidates=data['candidates']
points=np.array([[c['x'],c['z']] for c in candidates])
selected=[]
def choose(name,x,z,limit,bridge=False):
    distances=np.hypot(points[:,0]-x,points[:,1]-z)
    for i in np.argsort(distances):
        if distances[i]>limit:return
        c=candidates[i]
        if c['bridge']!=bridge:continue
        a,b=c['x'],c['z']
        if any(math.hypot(a-p['x'],b-p['z'])<300 for p in selected):continue
        dx,dz=c['direction']
        box=translate(rotate(g.box(-3,-1.55,3,1.55),math.atan2(dz,dx),use_radians=True),a,b)
        if len(buildings.query(box,predicate='intersects')):continue
        if not bridge:
            if len(water.query(box,predicate='intersects')):continue
            if not ground[c['tile']].covers(box):continue
        selected.append(dict(c,label=name or c.get('name') or 'Sector '+c['tile'],clearance={'length':6,'width':3.1},distance=0))
        return
for label,x,z in [('Howrah Bridge',1030,-1445),('Babu Ghat',289,774),('Burrabazar',1660,-1300),('Sealdah',3620,880),('Prinsep Ghat',-570,1718)]:
    choose(label,x,z,220,label=='Howrah Bridge')
assert len(selected)==5
for x in range(-3750,4100,1000):
    for z in range(-3250,3500,1000):choose(None,x,z,520)
write('spawns.json',selected)
print('spawns',len(selected))
write('network.json',dict(segments=len(data['edges']),nodes=len(parent),components=len(sizes),largest=max(sizes.values()),groundTiles=sum(not p.is_empty for p in ground.values())))
