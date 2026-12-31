import * as THREE from 'three';
import fs from 'node:fs/promises';
import path from 'node:path';

import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import polygonClipping from 'polygon-clipping';

await MeshoptEncoder.ready;

const ROOT = 'public/map/chunks';
const OUT = 'public/optimized/chunks';

await fs.mkdir(OUT, { recursive: true });

const read = async file =>
    JSON.parse(await fs.readFile(file, 'utf8'));

const manifest = await read(`${ROOT}/manifest.json`);
const terrain = await read('public/map/terrain.json');

const SIZE = manifest.chunkSize;

const layers = {};

for (const [name, info] of Object.entries(manifest.layers)) {
    layers[name] = await read(`${ROOT}/${info.file}`);
    console.log('Loaded:', name, layers[name].length);
}

const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({
        'meshopt.encoder': MeshoptEncoder
    });

const {width, height, bounds, elevations} = terrain;

const west = (bounds.west - 88.33695) * 102792.61793995896;
const east = (bounds.east - 88.33695) * 102792.61793995896;
const north = -(bounds.north - 22.57205) * 111132;
const south = -(bounds.south - 22.57205) * 111132;

function ground(x,z) {

    const u = THREE.MathUtils.clamp(
        (x-west)/(east-west)*width-0.5,0,width-1
    );

    const v = THREE.MathUtils.clamp(
        (z-north)/(south-north)*height-0.5,0,height-1
    );

    const a=Math.floor(u), b=Math.floor(v);
    const c=Math.min(a+1,width-1);
    const d=Math.min(b+1,height-1);

    return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(
            elevations[b*width+a],
            elevations[b*width+c],u-a
        ),
        THREE.MathUtils.lerp(
            elevations[d*width+a],
            elevations[d*width+c],u-a
        ),v-b
    );
}

function tags(f) {
    return f.properties?.tags || f.properties || {};
}

function polygons(f) {
    if(f.type==='Polygon')return [f.coordinates];
    if(f.type==='MultiPolygon')return f.coordinates;
    return [];
}

function lines(f) {
    if(f.type==='LineString')return [f.coordinates];
    if(f.type==='MultiLineString')return f.coordinates;
    return [];
}

function shapeFrom(poly) {

    if(!poly[0] || poly[0].length<4)return null;

    const shape=new THREE.Shape(
        poly[0].map(p=>new THREE.Vector2(p[0],-p[1]))
    );

    for(const ring of poly.slice(1)){
        shape.holes.push(new THREE.Path(
            ring.map(p=>new THREE.Vector2(p[0],-p[1]))
        ));
    }

    return shape;
}

function clipLine(a,b,box){

    const dx=b[0]-a[0],dz=b[1]-a[1];

    let lo=0,hi=1;

    const p=[-dx,dx,-dz,dz];

    const q=[
        a[0]-box[0],box[2]-a[0],
        a[1]-box[1],box[3]-a[1]
    ];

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

const colors={
    plaster:[0.85,0.82,0.75,1],
    brick:[0.65,0.35,0.25,1],
    concrete:[0.72,0.70,0.65,1],
    asphalt:[0.24,0.24,0.24,1],
    water:[0.25,0.42,0.40,1],
    grass:[0.25,0.38,0.15,1],
    railway:[0.30,0.27,0.23,1]
};

const roadWidths={
    motorway:16,trunk:13,primary:11,
    secondary:9,tertiary:7,residential:5,
    service:3,unclassified:5,
    footway:1.5,path:1.2,cycleway:2
};

async function convert(key){

    const target=path.join(OUT,`chunk_${key}.glb`);

    try{
        const stat=await fs.stat(target);
        if(stat.size>100)return 'SKIPPED';
    }catch{}

    const [cx,cz]=key.split('_').map(Number);

    const x0=cx*SIZE,z0=cz*SIZE;

    const box=[
        Math.max(x0,west),
        Math.max(z0,north),
        Math.min(x0+SIZE,east),
        Math.min(z0+SIZE,south)
    ];

    const rect=[[
        [box[0],box[1]],
        [box[2],box[1]],
        [box[2],box[3]],
        [box[0],box[3]],
        [box[0],box[1]]
    ]];

    const index=await read(`${ROOT}/chunk_${key}.json`);

    const batches=new Map();

    function add(g,name){

        if(g.index){
            const old=g;
            g=g.toNonIndexed();
            old.dispose();
        }

        g.translate(-x0,0,-z0);

        if(!batches.has(name))batches.set(name,[]);

        batches.get(name).push(g);
    }

    function ribbon(line,w,name,lift){

        const pos=[],uv=[];

        for(let i=1;i<line.length;i++){

            const seg=clipLine(line[i-1],line[i],box);

            if(!seg)continue;

            const [a,b]=seg;

            const dx=b[0]-a[0],dz=b[1]-a[1];
            const len=Math.hypot(dx,dz);

            if(len<0.01)continue;

            const nx=-dz/len*w/2;
            const nz=dx/len*w/2;

            const pts=[
                [a[0]+nx,a[1]+nz],
                [a[0]-nx,a[1]-nz],
                [b[0]+nx,b[1]+nz],
                [b[0]-nx,b[1]-nz]
            ];

            for(const j of [0,1,2,1,3,2]){

                const [x,z]=pts[j];

                pos.push(x,ground(x,z)+lift,z);

                uv.push(j%2*w/4,j>=2?len/4:0);
            }
        }

        if(!pos.length)return;

        const g=new THREE.BufferGeometry();

        g.setAttribute('position',
            new THREE.Float32BufferAttribute(pos,3));

        g.setAttribute('uv',
            new THREE.Float32BufferAttribute(uv,2));

        g.computeVertexNormals();

        add(g,name);
    }

    for(const [layer,ids] of Object.entries(index)){

        for(const id of ids){

            const f=layers[layer]?.[id];

            if(!f)continue;

            const t=tags(f);

            if(layer==='buildings'){

                for(const poly of polygons(f)){

                    const ring=poly[0];

                    if(!ring?.length)continue;

                    const x=ring.reduce((s,p)=>s+p[0],0)/ring.length;
                    const z=ring.reduce((s,p)=>s+p[1],0)/ring.length;

                    // Each building belongs to one chunk.
                    if(Math.floor(x/SIZE)!==cx ||
                       Math.floor(z/SIZE)!==cz)continue;

                    if(x<west||x>east||z<north||z>south)continue;

                    const shape=shapeFrom(poly);

                    if(!shape)continue;

                    const h=THREE.MathUtils.clamp(
                        parseFloat(t.height) ||
                        parseFloat(t['building:levels'])*3.2 ||
                        5+(id%5)*3.1,2,150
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

                    add(g,['plaster','brick','concrete'][id%3]);
                }
            }

            if(layer==='roads'||layer==='railway'){

                if(t.tunnel&&t.tunnel!=='no')continue;

                const w=layer==='railway'?3:
                    Math.min(30,Math.max(1,
                        parseFloat(t.width)||
                        roadWidths[t.highway]||4
                    ));

                const lift=layer==='railway'?0.4:
                    t.bridge&&t.bridge!=='no'?5:0.35;

                for(const line of lines(f)){
                    ribbon(line,w,
                        layer==='railway'?'railway':'asphalt',
                        lift
                    );
                }
            }

            if(['water','vegetation','landuse'].includes(layer)){

                if(layer==='landuse' &&
                    !['grass','forest','meadow','recreation_ground']
                    .includes(t.landuse))continue;

                for(const poly of polygons(f)){

                    let clipped;

                    try{
                        clipped=polygonClipping.intersection(poly,rect);
                    }catch{
                        continue;
                    }

                    for(const part of clipped){

                        const shape=shapeFrom(part);

                        if(!shape)continue;

                        const g=new THREE.ShapeGeometry(shape);

                        g.rotateX(-Math.PI/2);

                        const p=g.attributes.position;
                        const uv=g.attributes.uv;

                        for(let j=0;j<p.count;j++){

                            const x=p.getX(j),z=p.getZ(j);

                            p.setY(j,ground(x,z)+
                                (layer==='water'?0.65:0.15));

                            uv.setXY(j,x/12,z/12);
                        }

                        g.computeVertexNormals();

                        add(g,layer==='water'?'water':'grass');
                    }
                }

                if(layer==='water'){
                    for(const line of lines(f)){
                        ribbon(line,3,'water',0.45);
                    }
                }
            }
        }
    }

    const doc=new Document();
    const buffer=doc.createBuffer();
    const scene=doc.createScene('Kolkata '+key);

    for(const [name,geometries] of batches){

        const merged=mergeGeometries(geometries,false);

        geometries.forEach(g=>g.dispose());

        if(!merged)continue;

        const material=doc.createMaterial(name)
            .setBaseColorFactor(colors[name])
            .setRoughnessFactor(name==='water'?0.18:0.9)
            .setMetallicFactor(name==='water'?0.15:0)
            .setDoubleSided(true);

        const primitive=doc.createPrimitive()
            .setMaterial(material);

        for(const [attr,semantic,type] of [
            ['position','POSITION','VEC3'],
            ['normal','NORMAL','VEC3'],
            ['uv','TEXCOORD_0','VEC2']
        ]){

            const a=merged.attributes[attr];

            if(!a)continue;

            primitive.setAttribute(
                semantic,
                doc.createAccessor()
                    .setType(type)
                    .setArray(a.array)
                    .setBuffer(buffer)
            );
        }

        const mesh=doc.createMesh(name)
            .addPrimitive(primitive);

        scene.addChild(
            doc.createNode(name).setMesh(mesh)
        );

        merged.dispose();
    }

    if(!batches.size)return 'EMPTY';

    doc.createExtension(EXTMeshoptCompression)
        .setRequired(true);

    const binary=await io.writeBinary(doc);

    await fs.writeFile(target+'.part',binary);
    await fs.rename(target+'.part',target);

    doc.dispose?.();

    return `${Math.round(binary.length/1024)} KB`;
}

const limit=Number(process.argv[2])||manifest.chunks.length;

let done=0,failed=0;

for(const key of manifest.chunks.slice(0,limit)){

    try{

        const result=await convert(key);

        done++;

        console.log(
            `[${done+failed}/${limit}]`,
            key,result
        );

    }catch(e){

        failed++;
        console.error('FAILED:',key,e.message);
    }

    if(global.gc)global.gc();
}

console.log('\nCONVERSION FINISHED');
console.log('Processed:',done);
console.log('Failed:',failed);
