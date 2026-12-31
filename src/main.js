import {
    initEnvironment,
    buildEnvironment
} from './world/Environment.js';
import {
    upgradeMaterials,
    upgradeLighting,
    updateSun,
    detailChunk
} from './world/Realism.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createTerrain } from './terrain/Terrain.js';

document.body.style.cssText =
    'margin:0;overflow:hidden;background:#111';

const scene = new THREE.Scene();

scene.background = new THREE.Color(0xadc9df);
scene.fog = new THREE.FogExp2(0xadc9df,0.0012);

const camera = new THREE.PerspectiveCamera(
    65,innerWidth/innerHeight,0.5,12000
);

camera.position.set(100,150,180);

const renderer = new THREE.WebGLRenderer({
    antialias:false,
    powerPreference:'high-performance'
});

renderer.setPixelRatio(1);
renderer.setSize(innerWidth,innerHeight);

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(
    camera,renderer.domElement
);

controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3;
controls.maxDistance = 450;
controls.maxPolarAngle = Math.PI/2-0.02;
controls.target.set(0,10,0);

scene.add(new THREE.HemisphereLight(
    0xd9e9ff,0x77705d,0.85
));

const sun = new THREE.DirectionalLight(
    0xffefd5,2.2
);

sun.position.set(-2000,3000,1000);
scene.add(sun);

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

const textureLoader = new THREE.TextureLoader();

function texture(path,color=false){

    const t = textureLoader.load(
        '/assets/textures/'+path
    );

    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;

    if(color)t.colorSpace = THREE.SRGBColorSpace;

    return t;
}

function pbr(folder,name,color=0xffffff){

    return new THREE.MeshStandardMaterial({
        color,
        map:texture(
            `${folder}/${name}_diff_2k.jpg`,true
        ),
        normalMap:texture(
            `${folder}/${name}_nor_gl_2k.jpg`
        ),
        roughnessMap:texture(
            `${folder}/${name}_rough_2k.jpg`
        ),
        roughness:0.9,
        metalness:0,
        side:THREE.DoubleSide
    });
}

const waterNormal = texture(
    'water/waternormals.jpg'
);

const materials = {

    plaster:pbr(
        'plaster/painted_plaster_wall',
        'painted_plaster_wall'
    ),

    brick:pbr(
        'brick/red_brick','red_brick'
    ),

    concrete:pbr(
        'concrete/beige_wall_001',
        'beige_wall_001'
    ),

    asphalt:pbr(
        'asphalt/asphalt_02','asphalt_02'
    ),

    grass:new THREE.MeshStandardMaterial({
        color:0x526b36,
        roughness:1,
        side:THREE.DoubleSide
    }),

    railway:new THREE.MeshStandardMaterial({
        color:0x514b43,
        roughness:0.85,
        side:THREE.DoubleSide
    }),

    water:new THREE.MeshStandardMaterial({
        color:0x526d69,
        normalMap:waterNormal,
        normalScale:new THREE.Vector2(0.7,0.7),
        roughness:0.18,
        metalness:0.15,
        side:THREE.DoubleSide
    })
};


for(const [name,mat] of Object.entries(materials)){
    mat.name = name;
}

upgradeMaterials(materials);
upgradeLighting(scene,renderer,sun);

const hud = document.createElement('div');


hud.style.cssText = `
position:fixed;top:12px;left:12px;
background:#101820dd;color:white;
padding:12px;border-radius:8px;
font:13px Arial;line-height:1.6;
pointer-events:none;z-index:10;
`;

hud.innerHTML = 'KOLKATA WORLD<br>Loading...';
document.body.appendChild(hud);

const panel = document.createElement('div');

panel.style.cssText = `
position:fixed;bottom:15px;right:12px;
display:flex;gap:8px;flex-wrap:wrap;
justify-content:flex-end;z-index:20;
`;

document.body.appendChild(panel);

function button(label,action){

    const b=document.createElement('button');

    b.textContent=label;

    b.style.cssText=`
    background:#152332;color:white;
    border:1px solid #ffffff55;
    border-radius:8px;padding:12px;
    font:13px Arial;
    `;

    b.onclick=action;
    panel.appendChild(b);

    return b;
}

let radius=1;
let quality='LOW';

function setQuality(mode){

    quality=mode;

    renderer.shadowMap.enabled =
        mode !== 'LOW';

    radius={
        LOW:1,
        BALANCED:2,
        HIGH:3
    }[mode];

    renderer.setPixelRatio(
        mode==='LOW'?0.85:
        mode==='BALANCED'?1:1.25
    );

    scene.fog.density=
        mode==='LOW'?0.0018:
        mode==='BALANCED'?0.0012:0.0008;

    controls.maxDistance=
        mode==='LOW'?300:
        mode==='BALANCED'?450:650;

    updateStreaming();
}

button('LOW',()=>setQuality('LOW'));
button('BALANCED',()=>setQuality('BALANCED'));
button('HIGH',()=>setQuality('HIGH'));

let aerial=true;

button('VIEW',()=>{

    aerial=!aerial;

    const t=controls.target;

    camera.position.set(
        t.x+(aerial?100:12),
        t.y+(aerial?150:3),
        t.z+(aerial?150:20)
    );

    controls.update();
});

let manifest=null;
let chunkSize=250;

const available=new Map();
const loaded=new Map();
const failed=new Map();

let wanted=new Set();
let busy=false;
let ready=false;
let environmentReady=false;
let environmentBusy=false;

async function streamEnvironment(){

    if(!environmentReady||environmentBusy)return;

    for(const [key,entry] of loaded){

        if(entry.environmentAdded)continue;

        entry.environmentAdded=true;
        environmentBusy=true;

        try{

            const group=await buildEnvironment(
                key,available.get(key),ground
            );

            if(loaded.get(key)===entry){
                entry.group.add(group);
            }else{
                group.traverse(obj=>{
                    if(obj.isInstancedMesh)obj.dispose();
                });
            }

        }catch(e){
            console.warn('Environment chunk:',key,e);
        }finally{
            environmentBusy=false;
        }

        break;
    }
}
let loadErrors=0;

let propsByChunk=new Map();
let propTemplates={};

let terrainData=null;

function ground(x,z){

    if(!terrainData)return 0;

    const {width,height,bounds,elevations}=terrainData;

    const west=(bounds.west-88.33695)*102792.61793995896;
    const east=(bounds.east-88.33695)*102792.61793995896;
    const north=-(bounds.north-22.57205)*111132;
    const south=-(bounds.south-22.57205)*111132;

    const u=THREE.MathUtils.clamp(
        (x-west)/(east-west)*width-0.5,0,width-1
    );

    const v=THREE.MathUtils.clamp(
        (z-north)/(south-north)*height-0.5,0,height-1
    );

    const a=Math.floor(u),b=Math.floor(v);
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

function chunkKey(x,z){

    return Math.floor(x/chunkSize)+'_'+
           Math.floor(z/chunkSize);
}

async function loadProps(){

    const configs=[
        {
            layer:'vegetation',
            kind:'tree',
            test:t=>t.natural==='tree',
            model:'trees/tree_small_02/tree_small_02_1k.gltf'
        },
        {
            layer:'street_objects',
            kind:'lamp',
            test:t=>t.highway==='street_lamp',
            model:'streetlights/street_lamp_01/street_lamp_01_1k.gltf'
        }
    ];

    for(const config of configs){

        try{

            const features=await fetch(
                '/map/chunks/'+config.layer+'_features.json'
            ).then(r=>r.json());

            const points=features.filter(f=>
                f.type==='Point' &&
                config.test(f.properties?.tags||f.properties||{})
            );

            if(!points.length)continue;

            const model=await gltfLoader.loadAsync(
                '/assets/models/'+config.model
            );

            propTemplates[config.kind]=model.scene;

            for(const f of points){

                const [x,z]=f.coordinates;
                const key=chunkKey(x,z);

                if(!propsByChunk.has(key)){
                    propsByChunk.set(key,[]);
                }

                propsByChunk.get(key).push({
                    kind:config.kind,x,z
                });
            }

        }catch(e){

            console.warn('Optional props:',e);
        }
    }
}

function addProps(group,key,info){

    const points=propsByChunk.get(key)||[];

    for(const p of points){

        const template=propTemplates[p.kind];

        if(!template)continue;

        const obj=template.clone(true);

        obj.position.set(
            p.x-info.x,
            ground(p.x,p.z),
            p.z-info.z
        );

        obj.rotation.y=p.kind==='tree'?
            p.x*0.01:0;

        group.add(obj);
    }
}

function disposeChunk(entry){

    scene.remove(entry.group);

    entry.group.traverse(obj=>{
        if(obj.isInstancedMesh)obj.dispose();
    });

    // Only chunk-owned geometry is disposed.
    // Shared textures and prop models stay in memory.

    for(const g of entry.geometries){
        g.dispose();
    }
}

async function loadChunk(key){

    const info=available.get(key);

    if(!info)return;

    const gltf=await gltfLoader.loadAsync(
        '/optimized/'+info.file
    );

    const group=gltf.scene;

    group.position.set(info.x,0,info.z);

    const geometries=new Set();
    const oldMaterials=new Set();

    group.traverse(obj=>{

        if(!obj.isMesh)return;

        geometries.add(obj.geometry);

        const old=obj.material;

        if(materials[old.name]){

            obj.material=materials[old.name];

            if(old.name === 'asphalt'){
                obj.position.y += 1.0;
            }

            if(old.name === 'railway'){
                obj.position.y += 0.6;
            }
            oldMaterials.add(old);
        }
    });

    oldMaterials.forEach(m=>m.dispose());

    const entry={group,geometries};

    if(!wanted.has(key)){

        disposeChunk(entry);
        return;
    }

    addProps(group,key,info);
    detailChunk(group);

    scene.add(group);
    loaded.set(key,entry);
}

async function processQueue(){

    if(busy||!ready)return;

    const cx=controls.target.x;
    const cz=controls.target.z;

    const candidates=[...wanted].filter(key=>
        !loaded.has(key) &&
        (!failed.has(key)||
         performance.now()-failed.get(key)>15000)
    );

    candidates.sort((a,b)=>{

        const A=available.get(a);
        const B=available.get(b);

        return Math.hypot(
            A.x+chunkSize/2-cx,
            A.z+chunkSize/2-cz
        )-Math.hypot(
            B.x+chunkSize/2-cx,
            B.z+chunkSize/2-cz
        );
    });

    if(!candidates.length)return;

    busy=true;

    const key=candidates[0];

    try{

        await loadChunk(key);
        failed.delete(key);

    }catch(e){

        loadErrors++;
        failed.set(key,performance.now());
        console.error('Chunk failed:',key,e);

    }finally{

        busy=false;
    }
}

function updateStreaming(){

    if(!ready)return;

    const cx=Math.floor(
        controls.target.x/chunkSize
    );

    const cz=Math.floor(
        controls.target.z/chunkSize
    );

    const next=new Set();

    for(let dx=-radius;dx<=radius;dx++){

        for(let dz=-radius;dz<=radius;dz++){

            const key=(cx+dx)+'_'+(cz+dz);

            if(available.has(key))next.add(key);
        }
    }

    wanted=next;

    for(const [key,entry] of loaded){

        if(!wanted.has(key)){

            disposeChunk(entry);
            loaded.delete(key);
        }
    }

    processQueue();
}

async function init(){

    try{

        manifest=await fetch(
            '/optimized/manifest.json'
        ).then(r=>r.json());

        chunkSize=manifest.chunkSize;

        for(const c of manifest.chunks){
            available.set(c.id,c);
        }

        terrainData=await fetch(
            '/map/terrain.json'
        ).then(r=>r.json());

        const terrain=await createTerrain();

        const soil=pbr(
            'soil/forrest_ground_01',
            'forrest_ground_01',
            0x969b82
        );

        for(const t of [
            soil.map,
            soil.normalMap,
            soil.roughnessMap
        ]){
            t.repeat.set(1600,1400);
        }

        terrain.material.dispose();
        terrain.material=soil;
        terrain.receiveShadow=true;

        scene.add(terrain);

        const y=ground(0,0);

        controls.target.set(0,y+5,0);
        camera.position.set(100,y+150,180);

        ready=true;
        setQuality('LOW');

        new RGBELoader().load(
            '/assets/hdri/cloudy/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
            t=>{

                t.mapping=
                    THREE.EquirectangularReflectionMapping;

                scene.environment=t;
                scene.background=t;
                scene.environmentIntensity=0.5;

            },
            undefined,
            e=>console.warn('HDRI:',e)
        );

        await loadProps();

    initEnvironment().then(()=>{
        environmentReady=true;
    }).catch(console.error);

        // Add props to chunks already loaded.
        for(const [key,entry] of loaded){

            addProps(
                entry.group,key,available.get(key)
            );
        }

    }catch(e){

        console.error(e);
        hud.textContent='ERROR: '+e.message;
    }
}

addEventListener('resize',()=>{

    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(innerWidth,innerHeight);
});

renderer.domElement.addEventListener(
    'webglcontextlost',e=>{

        e.preventDefault();

        hud.textContent=
            'GPU memory/context lost. Reload in LOW mode.';
    }
);

let frames=0;
let fps=0;
let last=performance.now();
let lastStream=0;
let lowFPS=0;

renderer.setAnimationLoop(time=>{

    controls.update();

    updateSun(sun,controls.target);

    waterNormal.offset.set(
        time*0.000012,time*0.000007
    );

    if(time-lastStream>300){

        updateStreaming();
        lastStream=time;
        streamEnvironment();
    }

    renderer.render(scene,camera);

    frames++;

    const now=performance.now();

    if(now-last>=1000){

        fps=Math.round(
            frames*1000/(now-last)
        );

        frames=0;
        last=now;

        if(ready){

            hud.innerHTML=`
            <b>KOLKATA REALISTIC WORLD V3</b><br>
            Geometry: ${(
                manifest.totalBytes/1048576
            ).toFixed(2)} MB<br>
            Total chunks: ${available.size}<br>
            Active chunks: ${loaded.size}/${wanted.size}<br>
            Quality: ${quality}<br>
            FPS: ${fps}<br>
            Draw calls: ${renderer.info.render.calls}<br>
            Triangles: ${renderer.info.render.triangles.toLocaleString()}<br>
            Load errors: ${loadErrors}<br>
            ${busy?'Streaming...':'Ready'}
            `;

            if(fps<20&&!busy)lowFPS++;
            else lowFPS=0;

            if(lowFPS>=4){

                if(quality==='HIGH'){
                    setQuality('BALANCED');
                }else if(quality==='BALANCED'){
                    setQuality('LOW');
                }else{

                    renderer.setPixelRatio(
                        Math.max(
                            0.6,
                            renderer.getPixelRatio()-0.1
                        )
                    );
                }

                lowFPS=0;
            }
        }
    }
});

init();
