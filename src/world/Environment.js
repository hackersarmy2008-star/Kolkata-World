import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templates = new Map();
const features = new Map();

const dummy = new THREE.Object3D();

const models = {
    tree: 'trees/jacaranda_tree/jacaranda_tree_1k.gltf',
    grass: 'grass/grass_bermuda_01/grass_bermuda_01_1k.gltf',
    rock: 'rocks/rock_moss_set_02/rock_moss_set_02_1k.gltf',
    bench: 'benches/wooden_picnic_table/wooden_picnic_table_1k.gltf',
    bin: 'bins/metal_trash_can/metal_trash_can_1k.gltf',
    pole: 'utility/modular_electricity_poles/modular_electricity_poles_1k.gltf',
    barrier: 'barriers/concrete_road_barrier/concrete_road_barrier_1k.gltf'
};

const shared = {
    concrete: new THREE.MeshStandardMaterial({
        color:0x9b9990, roughness:0.95
    }),

    metal: new THREE.MeshStandardMaterial({
        color:0x55595d,
        roughness:0.6,
        metalness:0.5
    }),

    tank: new THREE.MeshStandardMaterial({
        color:0x25282a,
        roughness:0.85
    }),

    signal: new THREE.MeshStandardMaterial({
        color:0x222222
    }),

    red: new THREE.MeshStandardMaterial({
        color:0xff2211,
        emissive:0xff1100,
        emissiveIntensity:0.8
    })
};

const geometry = {
    box:new THREE.BoxGeometry(1,1,1),
    cylinder:new THREE.CylinderGeometry(1,1,1,12),
    sphere:new THREE.SphereGeometry(1,8,6)
};

function tags(f){
    return f.properties?.tags || f.properties || {};
}

function random(seed){
    const x=Math.sin(seed*127.1+311.7)*43758.5453;
    return x-Math.floor(x);
}

function lines(f){
    if(f.type==='LineString')return [f.coordinates];
    if(f.type==='MultiLineString')return f.coordinates;
    return [];
}

function polygons(f){
    if(f.type==='Polygon')return [f.coordinates];
    if(f.type==='MultiPolygon')return f.coordinates;
    return [];
}

async function json(url){
    const r=await fetch(url);
    if(!r.ok)throw new Error(url);
    return r.json();
}

export async function initEnvironment(){

    for(const layer of [
        'roads','buildings','vegetation',
        'railway','street_objects'
    ]){
        features.set(layer,await json(
            `/map/chunks/${layer}_features.json`
        ));
    }

    // Load models sequentially to limit memory spikes.
    for(const [name,file] of Object.entries(models)){
        try{
            const gltf=await loader.loadAsync(
                '/assets/models/'+file
            );

            gltf.scene.updateMatrixWorld(true);
            templates.set(name,gltf.scene);

        }catch(e){
            console.warn('Environment model:',name,e);
        }
    }

    console.log('Environment ready');
}

function instances(group,geo,mat,items){

    if(!items.length)return;

    const mesh=new THREE.InstancedMesh(
        geo,mat,items.length
    );

    for(let i=0;i<items.length;i++){

        const p=items[i];

        dummy.position.set(p.x,p.y,p.z);
        dummy.rotation.set(0,p.rotation||0,0);
        dummy.scale.set(p.sx,p.sy,p.sz);
        dummy.updateMatrix();

        mesh.setMatrixAt(i,dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate=true;
    mesh.receiveShadow=true;

    group.add(mesh);
}

function modelInstances(group,name,points){

    const root=templates.get(name);

    if(!root||!points.length)return;

    root.traverse(obj=>{

        if(!obj.isMesh)return;

        const mesh=new THREE.InstancedMesh(
            obj.geometry,obj.material,points.length
        );

        for(let i=0;i<points.length;i++){

            const p=points[i];

            dummy.position.set(p.x,p.y,p.z);
            dummy.rotation.set(0,p.rotation||0,0);
            dummy.scale.setScalar(p.scale||1);
            dummy.updateMatrix();

            mesh.setMatrixAt(i,
                dummy.matrix.clone()
                    .multiply(obj.matrixWorld)
            );
        }

        mesh.instanceMatrix.needsUpdate=true;
        mesh.receiveShadow=true;

        group.add(mesh);
    });
}

export async function buildEnvironment(
    key,info,ground
){

    const group=new THREE.Group();
    group.name='Environment V3';

    const index=await json(
        `/map/chunks/chunk_${key}.json`
    );

    const x0=info.x;
    const z0=info.z;

    function inside(x,z){
        return x>=x0&&x<x0+250&&
               z>=z0&&z<z0+250;
    }

    const props={
        tree:[],grass:[],rock:[],
        bench:[],bin:[],pole:[],barrier:[]
    };

    const curbs=[];
    const tanks=[];
    const rails=[];
    const sleepers=[];
    const pillars=[];
    const signals=[];
    const lights=[];

    function point(x,z,scale=1,rotation=0){
        return {
            x:x-x0,
            y:ground(x,z),
            z:z-z0,
            scale,rotation
        };
    }

    function box(x,y,z,sx,sy,sz,rotation=0){
        return {
            x:x-x0,y,z:z-z0,
            sx,sy,sz,rotation
        };
    }

    // Roadside detailing.
    for(const id of index.roads||[]){

        const f=features.get('roads')[id];
        if(!f)continue;

        const t=tags(f);

        if(t.tunnel&&t.tunnel!=='no')continue;

        if(![
            'primary','secondary','tertiary',
            'residential','unclassified'
        ].includes(t.highway))continue;

        const w=parseFloat(t.width)||({
            primary:11,
            secondary:9,
            tertiary:7,
            residential:5
        }[t.highway]||5);

        for(const line of lines(f)){

            for(let j=1;j<line.length;j++){

                const a=line[j-1];
                const b=line[j];

                const dx=b[0]-a[0];
                const dz=b[1]-a[1];
                const len=Math.hypot(dx,dz);

                if(len<1)continue;

                const nx=-dz/len;
                const nz=dx/len;
                const rotation=Math.atan2(dx,dz);

                for(let d=4;d<len;d+=8){

                    const x=a[0]+dx*d/len;
                    const z=a[1]+dz*d/len;

                    if(!inside(x,z))continue;

                    if(t.bridge&&t.bridge!=='no'){

                        if(Math.floor(d/8)%3===0){

                            const h=5;

                            pillars.push(box(
                                x,ground(x,z)+h/2,z,
                                1.5,h,1.5
                            ));
                        }

                        for(const side of [-1,1]){

                            rails.push(box(
                                x+nx*w/2*side,
                                ground(x,z)+5.5,
                                z+nz*w/2*side,
                                0.15,0.8,7.8,
                                rotation
                            ));
                        }

                        continue;
                    }

                    for(const side of [-1,1]){

                        const px=x+nx*(w/2+0.7)*side;
                        const pz=z+nz*(w/2+0.7)*side;

                        curbs.push(box(
                            px,ground(px,pz)+0.18,pz,
                            1.1,0.25,7.8,
                            rotation
                        ));

                        const seed=id*19+j*31+d+side;

                        if(random(seed)>0.85){

                            const tx=x+nx*(w/2+2.8)*side;
                            const tz=z+nz*(w/2+2.8)*side;

                            props.tree.push(point(
                                tx,tz,0.8+random(seed+1)*0.4
                            ));
                        }

                        if(random(seed+3)>0.97){
                            props.pole.push(point(
                                px,pz,1,rotation
                            ));
                        }
                    }
                }
            }
        }
    }

    // Rooftop water tanks.
    for(const id of index.buildings||[]){

        const f=features.get('buildings')[id];

        if(!f||random(id)<0.65)continue;

        const t=tags(f);

        for(const poly of polygons(f)){

            const ring=poly[0];

            if(!ring?.length)continue;

            const x=ring.reduce(
                (s,p)=>s+p[0],0
            )/ring.length;

            const z=ring.reduce(
                (s,p)=>s+p[1],0
            )/ring.length;

            if(!inside(x,z))continue;

            const h=THREE.MathUtils.clamp(
                parseFloat(t.height)||
                parseFloat(t['building:levels'])*3.2||
                5+(id%5)*3.1,2,150
            );

            if(h<7)continue;

            tanks.push(box(
                x,ground(x,z)+h+0.1,z,
                0.7,1.2,0.7
            ));
        }
    }

    // Railway rails and sleepers.
    for(const id of index.railway||[]){

        const f=features.get('railway')[id];

        if(!f)continue;

        const t=tags(f);

        if(t.tunnel&&t.tunnel!=='no')continue;

        for(const line of lines(f)){

            for(let j=1;j<line.length;j++){

                const a=line[j-1];
                const b=line[j];

                const dx=b[0]-a[0];
                const dz=b[1]-a[1];
                const len=Math.hypot(dx,dz);

                if(len<0.5)continue;

                const nx=-dz/len;
                const nz=dx/len;
                const rotation=Math.atan2(dx,dz);

                for(let d=0.5;d<len;d+=1){

                    const x=a[0]+dx*d/len;
                    const z=a[1]+dz*d/len;

                    if(!inside(x,z))continue;

                    const y=ground(x,z)+0.48;

                    sleepers.push(box(
                        x,y,z,2.5,0.12,0.25,
                        rotation
                    ));

                    for(const side of [-1,1]){

                        rails.push(box(
                            x+nx*0.75*side,
                            y+0.12,
                            z+nz*0.75*side,
                            0.08,0.12,1,
                            rotation
                        ));
                    }
                }
            }
        }
    }

    // Real mapped street objects.
    for(const id of index.street_objects||[]){

        const f=features.get('street_objects')[id];

        if(!f||f.type!=='Point')continue;

        const [x,z]=f.coordinates;

        if(!inside(x,z))continue;

        const t=tags(f);

        if(t.amenity==='bench'){
            props.bench.push(point(x,z));
        }

        if(t.amenity==='waste_basket'){
            props.bin.push(point(x,z));
        }

        if(t.power==='pole'){
            props.pole.push(point(x,z));
        }

        if(t.highway==='traffic_signals'){

            const y=ground(x,z);

            signals.push(box(
                x,y+2,z,0.12,4,0.12
            ));

            signals.push(box(
                x,y+4,z,0.35,0.9,0.3
            ));

            lights.push(box(
                x,y+4.25,z+0.17,
                0.18,0.18,0.06
            ));
        }
    }

    // Vegetation point features.
    for(const id of index.vegetation||[]){

        const f=features.get('vegetation')[id];

        if(!f||f.type!=='Point')continue;

        const [x,z]=f.coordinates;

        if(!inside(x,z))continue;

        const t=tags(f);

        if(t.natural==='tree'){
            // Existing viewer already loads mapped trees.
            continue;
        }

        if(t.natural==='rock'){
            props.rock.push(point(x,z,0.6));
        }

        if(t.natural==='shrub'){
            props.grass.push(point(x,z,1.5));
        }
    }

    instances(group,geometry.box,shared.concrete,
        curbs.slice(0,400));

    instances(group,geometry.cylinder,shared.tank,
        tanks.slice(0,200));

    instances(group,geometry.box,shared.metal,
        rails.slice(0,1500));

    instances(group,geometry.box,shared.concrete,
        sleepers.slice(0,800));

    instances(group,geometry.box,shared.concrete,
        pillars.slice(0,100));

    instances(group,geometry.box,shared.signal,
        signals.slice(0,100));

    instances(group,geometry.sphere,shared.red,
        lights.slice(0,50));

    for(const [name,points] of Object.entries(props)){

        modelInstances(
            group,name,points.slice(0,25)
        );
    }

    return group;
}
