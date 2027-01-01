"""Prepare a game terrain estimate, not a surveyed DTM. Input is never overwritten."""
import json,math
from pathlib import Path
import numpy as np
import scipy.ndimage as nd
import shapely as g
from shapely.geometry import shape
from shapely.ops import polygonize

root=Path('public')
(root/"v41").mkdir(exist_ok=True)
def read(file):return json.loads((root/file).read_text())
def save(name,obj): (root/'v41'/name).write_text(json.dumps(obj,separators=(',',':'),allow_nan=False))
data=read('map/terrain.json')
w,h,b=data['width'],data['height'],data['bounds']
dx=(b['east']-b['west'])*102792.61793995896/w
dz=(b['north']-b['south'])*111132/h
west=(b['west']-88.33695)*102792.61793995896+dx/2
north=(22.57205-b['north'])*111132+dz/2
X=west+dx*np.arange(w);Z=north+dz*np.arange(h)
x,z=np.meshgrid(X,Z)
extent=g.box(X[0],Z[0],X[-1],Z[-1])
def features(layer):return read('map/chunks/'+layer+'_features.json')
def valid(f):return g.make_valid(shape(f))
def polys(s):
    if s.is_empty:return
    if s.geom_type=='Polygon':
        if s.area>1e-7:yield s
    elif hasattr(s,'geoms'):
        for k in s.geoms:yield from polys(k)
water=list(polys(g.union_all([valid(f) for f in features('water') if f['type'].endswith('Polygon')]).intersection(extent)))
water.sort(key=lambda p:-p.area)
wet=g.union_all(water)
g.prepare(wet)
inside=g.contains_xy(wet,x,z)
# A footprint or vegetation sample inside a pixel is a reason to downweight
# the elevation, not a reason to remove a genuine landform.
contamination=np.zeros_like(x)
def mark(a,points,value):
    points=np.array(points)
    if not points.size:return
    i=np.rint((points[:,0]-west)/dx).astype(int)
    j=np.rint((points[:,1]-north)/dz).astype(int)
    ok=(i>=0)&(i<w)&(j>=0)&(j<h)
    np.maximum.at(a,(j[ok],i[ok]),value)
centres={}
for file in (root/'v5').glob('chunk_*.json'):
    for i,f in json.loads(file.read_text()).get('footprints',{}).items():
        if i not in centres and f['type']=='Polygon':centres[i]=np.mean(f['coordinates'][0],axis=0)
mark(contamination,list(centres.values()),1)
mark(contamination,[f['coordinates'] for f in features('vegetation') if f['type']=='Point'],.7)
land=np.zeros_like(x,dtype=np.uint8)
for f in features('landuse'):
    if f['type']!='Polygon':continue
    k=f['properties'].get('landuse')
    p=valid(f)
    a,c,d,e=p.bounds
    sl=np.s_[np.searchsorted(Z,c):np.searchsorted(Z,e),np.searchsorted(X,a):np.searchsorted(X,d)]
    mask=g.contains_xy(p,x[sl],z[sl])
    if k in ('forest','orchard','residential','industrial','commercial'):
        contamination[sl][mask]=np.maximum(contamination[sl][mask],.7)
    if k in ('construction','brownfield','railway','industrial','quarry'):land[sl][mask]=1
    if k in ('sand','beach'):land[sl][mask]=2
raw=np.asarray(data['elevations'],float).reshape(h,w)
bad=~np.isfinite(raw)|(raw<0)|(raw>60)
a=raw[tuple(nd.distance_transform_edt(inside|bad,return_distances=False,return_indices=True))]
median=nd.median_filter(a,5)
mad=nd.median_filter(abs(a-median),5)
clean=np.clip(a,median-2*mad-1,median+2*mad+1)
low=nd.percentile_filter(clean,22,5)
base=clean-(clean-low)*(.22+.68*contamination)
base=np.maximum(2,base)
# Bilateral filter limits transfer across distinct elevation bands.
for _ in range(3):
    padded=np.pad(base,2,mode='edge')
    acc=wt=0
    for u in range(-2,3):
        for v in range(-2,3):
            nb=padded[2+u:2+u+h,2+v:2+v+w]
            weight=np.exp(-.25*(u*u+v*v)-((nb-base)/2.7)**2)
            acc+=nb*weight;wt+=weight
    base=acc/wt
# Ground roads share a cut/fill surface with their verge. Keep the steepest
# road class in each pixel's halo as the controlling grade.
limits=np.full_like(base,.038)
for f in features('roads'):
    if f['type']!='LineString':continue
    tags=f['properties'].get('tags',f['properties'])
    if tags.get('bridge') or tags.get('tunnel'):continue
    grade={'primary':.025,'trunk':.025,'motorway':.025,'secondary':.03,'tertiary':.032}.get(tags.get('highway'),.036)
    for u,v in g.segmentize(shape(f),15).coords:
        i,j=round((u-west)/dx),round((v-north)/dz)
        if 0<=i<w and 0<=j<h:limits[j,i]=min(limits[j,i],grade)
limits=nd.minimum_filter(limits,3)
distance=g.distance(water[0],g.points(x,z))
base=np.minimum(base,1.1+.027*distance)
for _ in range(55):
    for axis,span in [(0,dz),(1,dx)]:
        u,v=(base[:-1],base[1:]) if axis==0 else (base[:,:-1],base[:,1:])
        cap=(limits[:-1] if axis==0 else limits[:,:-1])*span*.696
        delta=v-u
        change=(delta-np.clip(delta,-cap,cap))*.46
        u+=change;v-=change
# Feather the floodplain into the river over several grid cells, before the final grade solve.
base=nd.gaussian_filter(base,.8)
data.update(elevations=base.round(5).ravel().tolist(),minElevation=float(base.min()),maxElevation=float(base.max()),land=land.ravel().tolist())
save('terrain.json',data)
print('invalid, masked, modified, range',bad.sum(),(contamination>0).sum(),(abs(raw-clean)>.01).sum(),base.min(),base.max(),flush=True)
# One level per connected polygon. Local low bank estimate for isolated basins.
def dry(u,v):
    i,j=np.clip((u-west)/dx,0,w-1.000001),np.clip((v-north)/dz,0,h-1.000001)
    k,l=int(i),int(j)
    p,q=i-k,j-l
    a,b=base[l,k:k+2];c,d=base[l+1,k:k+2]
    return a*(1-p-q)+b*p+c*q if p+q<=1 else d*(p+q-1)+b*(1-q)+c*(1-p)
levels=[.62]+[round(max(.62,min(dry(*v) for v in p.exterior.coords)-.45),3) for p in water[1:]]
# Contours intersected with DEM triangles keep shoreline cuts watertight.
# Store only changed cells and leave all other triangles on the regular grid.
cells={}; outlines=[]; owners=[]
for id,p in enumerate(water):
    for d in [0,-3,-13,6]:
        # Keep each contour's own ID and avoid projecting ordinary land polygons as water.
        for poly in polys(p if not d else p.buffer(d,quad_segs=1,join_style='bevel')):
            for ring in [poly.exterior,*poly.interiors]:
                arr=list(ring.coords)
                for k in range(0,len(arr)-1,24):
                    outlines.append(g.LineString(arr[k:k+25]));owners.append(id)
tree=g.STRtree(outlines)
wtree=g.STRtree(water)
def wetid(p):
    for k in wtree.query(p):
        if water[k].covers(p):return int(k)
    return -1
cache={}
def altitude(u,v):
    key=round(u,6),round(v,6)
    if key in cache:return cache[key]
    p=g.Point(u,v);i=int(wtree.nearest(p));body=water[i]
    # Distance to the nearest boundary. Lower the bed, never the visible water plane.
    if body.covers(p):
        depth=body.boundary.distance(p)
        y=levels[i]-.09-min(3.6,depth*.24)
    else:
        y=dry(u,v)
        for k in wtree.query(p,predicate='dwithin',distance=6.001):
            f=min(1,water[k].distance(p)/6)
            y=min(y,levels[k]-.09+(dry(u,v)-levels[k]+.09)*f)
    cache[key]=round(y,5)
    return cache[key]
for j in range(h-1):
    for i in range(w-1):
        u,v,U,V=X[i],Z[j],X[i+1],Z[j+1]
        box=g.box(u,v,U,V)
        if not wtree.query(box,predicate='dwithin',distance=6.01).size:continue
        ids=tree.query(box,predicate='intersects')
        boundary=[box.boundary,g.LineString([(u,V),(U,v)])]
        if len(ids):
            boundary.extend(outlines[k].intersection(box) for k in ids)
        buf=[]
        for polygon in polygonize(g.union_all(boundary)):
            if polygon.area<1e-7:continue
            idx=wetid(polygon.representative_point())
            for t in g.constrained_delaunay_triangles(polygon).geoms:
                if t.area<1e-8:continue
                coords=list(g.orient_polygons(t,exterior_cw=True).exterior.coords)
                buf.append(idx)
                for a,b in coords[:3]:buf.extend([round(a,5),altitude(a,b),round(b,5)])
        if buf:cells[j*(w-1)+i]=buf
save('basins.json',dict(levels=levels,cells=cells))
print('basins',len(water),'patches',len(cells),'triangles',sum(map(len,cells.values()))//10,'levels',min(levels),max(levels))
