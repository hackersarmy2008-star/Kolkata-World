import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROOT = '/map/chunks/';
const loader = new THREE.TextureLoader();

function texture(path, color = false) {
    const t = loader.load('/assets/textures/' + path);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function pbr(folder, name, color = 0xffffff) {
    return new THREE.MeshStandardMaterial({
        color,
        map: texture(`${folder}/${name}_diff_2k.jpg`, true),
        normalMap: texture(`${folder}/${name}_nor_gl_2k.jpg`),
        roughnessMap: texture(`${folder}/${name}_rough_2k.jpg`),
        roughness: 0.9,
        metalness: 0
    });
}

export async function createCity(scene, terrain) {

    const data = await fetch('/map/terrain.json').then(r => r.json());

    const {width, height, bounds, elevations} = data;

    const M_LON = 102792.61793995896;
    const M_LAT = 111132;

    const west = (bounds.west - 88.33695) * M_LON;
    const east = (bounds.east - 88.33695) * M_LON;
    const north = -(bounds.north - 22.57205) * M_LAT;
    const south = -(bounds.south - 22.57205) * M_LAT;

    function inside(x,z) {
        return x >= west && x <= east &&
               z >= north && z <= south;
    }

    function ground(x,z) {
        const u = THREE.MathUtils.clamp(
            (x-west)/(east-west)*width-0.5,0,width-1
        );

        const v = THREE.MathUtils.clamp(
            (z-north)/(south-north)*height-0.5,0,height-1
        );

        const a = Math.floor(u);
        const b = Math.floor(v);
        const c = Math.min(a+1,width-1);
        const d = Math.min(b+1,height-1);

        const top = THREE.MathUtils.lerp(
            elevations[b*width+a],
            elevations[b*width+c],u-a
        );

        const bottom = THREE.MathUtils.lerp(
            elevations[d*width+a],
            elevations[d*width+c],u-a
        );

        return THREE.MathUtils.lerp(top,bottom,v-b);
    }

    const soil = pbr(
        'soil/forrest_ground_01',
        'forrest_ground_01',
        0xb4b8a1
    );

    for (const t of [
        soil.map, soil.normalMap, soil.roughnessMap
    ]) {
        t.repeat.set(1600,1400);
    }

    terrain.material.dispose();
    terrain.material = soil;

    const asphalt = pbr(
        'asphalt/asphalt_02',
        'asphalt_02'
    );

    const walls = pbr(
        'plaster/painted_plaster_wall',
        'painted_plaster_wall'
    );

    const brick = pbr(
        'brick/red_brick',
        'red_brick'
    );

    const concrete = pbr(
        'concrete/beige_wall_001',
        'beige_wall_001'
    );

    const waterNormal = texture('water/waternormals.jpg');

    const water = new THREE.MeshStandardMaterial({
        color: 0x526d69,
        normalMap: waterNormal,
        normalScale: new THREE.Vector2(0.7,0.7),
        roughness: 0.18,
        metalness: 0.15,
        side: THREE.DoubleSide
    });

    const railway = new THREE.MeshStandardMaterial({
        color: 0x514b43,
        roughness: 0.85
    });

    const green = new THREE.MeshStandardMaterial({
        color: 0x526b36,
        roughness: 1,
        side: THREE.DoubleSide
    });

    const materials = [walls,brick,concrete];

    const batches = new Map();

    function flush(key) {
        const batch = batches.get(key);

        if (!batch || !batch.items.length) return;

        const merged = mergeGeometries(batch.items,false);

        if (merged) {
            const mesh = new THREE.Mesh(
                merged,batch.material
            );

            mesh.receiveShadow = true;
            scene.add(mesh);
        }

        batch.items.forEach(g => g.dispose());
        batch.items = [];
    }

    function add(geometry,material,x,z) {

        const key = material.uuid + ':' +
            Math.floor(x/500) + ':' +
            Math.floor(z/500);

        if (!batches.has(key)) {
            batches.set(key,{
                material,
                items:[]
            });
        }

        const batch = batches.get(key);

        batch.items.push(geometry);

        if (batch.items.length >= 200) flush(key);
    }

    function polygons(f) {
        if (f.type === 'Polygon') return [f.coordinates];
        if (f.type === 'MultiPolygon') return f.coordinates;
        return [];
    }

    function lines(f) {
        if (f.type === 'LineString') return [f.coordinates];
        if (f.type === 'MultiLineString') return f.coordinates;
        return [];
    }

    function shapeFrom(poly) {

        if (!poly[0] || poly[0].length < 4) return null;

        const shape = new THREE.Shape(
            poly[0].map(p => new THREE.Vector2(p[0],-p[1]))
        );

        for (const ring of poly.slice(1)) {
            shape.holes.push(new THREE.Path(
                ring.map(p => new THREE.Vector2(p[0],-p[1]))
            ));
        }

        return shape;
    }

    function tags(f) {
        return f.properties?.tags || f.properties || {};
    }

    async function load(name) {
        const r = await fetch(ROOT + name + '_features.json');
        if (!r.ok) throw new Error('Missing layer: '+name);
        return r.json();
    }

    const pause = () => new Promise(r => setTimeout(r,0));

    // Clip road segments to the terrain boundary.
    function clip(a,b) {
        const dx=b[0]-a[0], dz=b[1]-a[1];
        let lo=0,hi=1;

        const p=[-dx,dx,-dz,dz];
        const q=[a[0]-west,east-a[0],
                 a[1]-north,south-a[1]];

        for(let i=0;i<4;i++){
            if(p[i]===0){
                if(q[i]<0)return null;
            }else{
                const t=q[i]/p[i];
                if(p[i]<0)lo=Math.max(lo,t);
                else hi=Math.min(hi,t);
                if(lo>hi)return null;
            }
        }

        return [
            [a[0]+lo*dx,a[1]+lo*dz],
            [a[0]+hi*dx,a[1]+hi*dz]
        ];
    }

    function ribbon(line,width,material,lift) {

        const pos=[],uv=[];

        for(let i=1;i<line.length;i++){

            const segment=clip(line[i-1],line[i]);
            if(!segment)continue;

            const [a,b]=segment;

            const dx=b[0]-a[0];
            const dz=b[1]-a[1];
            const len=Math.hypot(dx,dz);

            if(len<0.01)continue;

            const nx=-dz/len*width/2;
            const nz=dx/len*width/2;

            const corners=[
                [a[0]+nx,a[1]+nz],
                [a[0]-nx,a[1]-nz],
                [b[0]+nx,b[1]+nz],
                [b[0]-nx,b[1]-nz]
            ];

            const y=corners.map(p=>ground(p[0],p[1])+lift);

            for(const j of [0,2,1,1,2,3]){
                pos.push(corners[j][0],y[j],corners[j][1]);
                uv.push(j%2*width/4,j>=2?len/4:0);
            }
        }

        if(!pos.length)return;

        const g=new THREE.BufferGeometry();

        g.setAttribute('position',
            new THREE.Float32BufferAttribute(pos,3));

        g.setAttribute('uv',
            new THREE.Float32BufferAttribute(uv,2));

        g.computeVertexNormals();

        add(g,material,pos[0],pos[2]);
    }

    asphalt.side = THREE.DoubleSide;
    railway.side = THREE.DoubleSide;

    console.log('Generating roads...');

    const roads=await load('roads');

    const widths={
        motorway:16,trunk:13,primary:11,
        secondary:9,tertiary:7,residential:5,
        service:3,unclassified:5,
        footway:1.5,path:1.2,cycleway:2
    };

    for(let i=0;i<roads.length;i++){

        const f=roads[i];
        const t=tags(f);

        if(t.tunnel && t.tunnel!=='no')continue;

        const w=Math.min(30,Math.max(1,
            parseFloat(t.width)||widths[t.highway]||4
        ));

        const bridge=t.bridge && t.bridge!=='no';

        for(const line of lines(f)){
            ribbon(line,w,asphalt,bridge?5:0.35);
        }

        if(i%400===0)await pause();
    }

    console.log('Generating buildings...');

    const buildings=await load('buildings');

    let count=0;

    for(let i=0;i<buildings.length;i++){

        const f=buildings[i];
        const t=tags(f);

        for(const poly of polygons(f)){

            const ring=poly[0];
            if(!ring?.length)continue;

            const x=ring.reduce((s,p)=>s+p[0],0)/ring.length;
            const z=ring.reduce((s,p)=>s+p[1],0)/ring.length;

            if(!inside(x,z))continue;

            const shape=shapeFrom(poly);
            if(!shape)continue;

            const h=THREE.MathUtils.clamp(
                parseFloat(t.height) ||
                parseFloat(t['building:levels'])*3.2 ||
                5+(i%5)*3.1,
                2,150
            );

            const g=new THREE.ExtrudeGeometry(shape,{
                depth:h,
                bevelEnabled:false,
                curveSegments:1
            });

            g.rotateX(-Math.PI/2);
            g.translate(0,ground(x,z)-0.5,0);

            const uv=g.attributes.uv;
            for(let j=0;j<uv.count;j++){
                uv.setXY(j,uv.getX(j)/4,uv.getY(j)/4);
            }

            add(g,materials[i%3],x,z);
            count++;
        }

        if(i%300===0)await pause();
    }

    console.log('Generating water and parks...');

    for(const layer of ['water','vegetation','landuse']){

        const features=await load(layer);

        for(const f of features){

            const t=tags(f);

            if(layer==='landuse' &&
                !['grass','forest','meadow','recreation_ground']
                .includes(t.landuse))continue;

            for(const poly of polygons(f)){

                const shape=shapeFrom(poly);
                if(!shape)continue;

                const x=poly[0][0][0];
                const z=poly[0][0][1];

                const g=new THREE.ShapeGeometry(shape);
                g.rotateX(-Math.PI/2);

                const p=g.attributes.position;
                const uv=g.attributes.uv;

                for(let i=0;i<p.count;i++){

                    const px=p.getX(i);
                    const pz=p.getZ(i);

                    p.setY(i,ground(px,pz)+
                        (layer==='water'?0.65:0.15));

                    uv.setXY(i,px/12,pz/12);
                }

                g.computeVertexNormals();

                add(g,layer==='water'?water:green,x,z);
            }

            if(layer==='water'){
                for(const line of lines(f)){
                    ribbon(line,3,water,0.45);
                }
            }
        }
    }

    console.log('Generating railway network...');

    for(const f of await load('railway')){

        const t=tags(f);
        if(t.tunnel && t.tunnel!=='no')continue;

        for(const line of lines(f)){
            ribbon(line,3,railway,0.4);
        }
    }

    for(const key of batches.keys())flush(key);

    console.log('Loading trees and streetlights...');

    const gltf=new GLTFLoader();

    async function placeModel(path,points,max){

        if(!points.length)return;

        try{

            const model=await gltf.loadAsync(
                '/assets/models/'+path
            );

            const root=model.scene;
            root.updateMatrixWorld(true);

            const dummy=new THREE.Object3D();

            root.traverse(obj=>{

                if(!obj.isMesh)return;

                const n=Math.min(points.length,max);

                const mesh=new THREE.InstancedMesh(
                    obj.geometry,obj.material,n
                );

                for(let i=0;i<n;i++){

                    const [x,z]=points[i];

                    dummy.position.set(x,ground(x,z),z);
                    dummy.rotation.y=i*1.618;
                    dummy.scale.setScalar(1);
                    dummy.updateMatrix();

                    mesh.setMatrixAt(i,
                        dummy.matrix.clone()
                        .multiply(obj.matrixWorld)
                    );
                }

                mesh.instanceMatrix.needsUpdate=true;
                scene.add(mesh);
            });

        }catch(e){
            console.warn('Model load failed:',path,e);
        }
    }

    const trees=[];

    for(const f of await load('vegetation')){
        if(f.type==='Point' && tags(f).natural==='tree'
            && inside(...f.coordinates)){
            trees.push(f.coordinates);
        }
    }

    const lamps=[];

    for(const f of await load('street_objects')){
        if(f.type==='Point' &&
            tags(f).highway==='street_lamp' &&
            inside(...f.coordinates)){
            lamps.push(f.coordinates);
        }
    }

    await placeModel(
        'trees/tree_small_02/tree_small_02_1k.gltf',
        trees,500
    );

    await placeModel(
        'streetlights/street_lamp_01/street_lamp_01_1k.gltf',
        lamps,500
    );

    return {
        buildings:count,
        roads:roads.length,
        trees:trees.length,
        lamps:lamps.length,
        update(time){
            waterNormal.offset.set(
                time*0.012,time*0.007
            );
        }
    };
}
