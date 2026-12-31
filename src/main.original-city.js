import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createTerrain } from './terrain/Terrain.js';
import { createCity } from './world/City.js';

document.body.style.cssText =
    'margin:0;overflow:hidden;background:#111';

const scene=new THREE.Scene();

scene.background=new THREE.Color(0xadc9df);
scene.fog=new THREE.FogExp2(0xadc9df,0.00012);

const camera=new THREE.PerspectiveCamera(
    65,innerWidth/innerHeight,0.5,20000
);

camera.position.set(600,550,700);

const renderer=new THREE.WebGLRenderer({
    antialias:true,
    powerPreference:'high-performance'
});

renderer.setPixelRatio(
    Math.min(devicePixelRatio,1.25)
);

renderer.setSize(innerWidth,innerHeight);

renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=0.9;

document.body.appendChild(renderer.domElement);

const controls=new OrbitControls(
    camera,renderer.domElement
);

controls.enableDamping=true;
controls.minDistance=5;
controls.maxDistance=12000;
controls.maxPolarAngle=Math.PI/2-0.01;
controls.target.set(0,10,0);

scene.add(new THREE.HemisphereLight(
    0xd9e9ff,0x77705d,1.4
));

const sun=new THREE.DirectionalLight(0xffefd5,2.2);
sun.position.set(-2000,3000,1000);
scene.add(sun);

const hud=document.createElement('div');

hud.style.cssText=`
position:fixed;top:12px;left:12px;
background:#101820df;color:white;
padding:14px;border-radius:10px;
font:13px Arial;line-height:1.6;
pointer-events:none;z-index:10;
`;

hud.innerHTML='<b>KOLKATA WORLD</b><br>Loading city...';

document.body.appendChild(hud);

const button=document.createElement('button');

button.textContent='Aerial / Street View';

button.style.cssText=`
position:fixed;bottom:20px;right:15px;
padding:14px;background:#152332;color:white;
border:1px solid #ffffff55;border-radius:8px;
z-index:20;
`;

document.body.appendChild(button);

let aerial=true;

button.onclick=()=>{

    aerial=!aerial;

    const t=controls.target;

    camera.position.set(
        t.x+(aerial?700:25),
        t.y+(aerial?600:12),
        t.z+(aerial?700:35)
    );

    controls.update();
};

let city=null;
let frames=0;
let fps=0;
let last=performance.now();

async function init(){

    try{

        const terrain=await createTerrain();
        scene.add(terrain);

        hud.innerHTML=
            '<b>KOLKATA WORLD</b><br>'+
            'Generating roads and buildings...<br>'+
            'Please wait';

        new RGBELoader().load(
            '/assets/hdri/cloudy/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
            t=>{
                t.mapping=THREE.EquirectangularReflectionMapping;
                scene.environment=t;
                scene.background=t;
                scene.environmentIntensity=0.65;
            },
            undefined,
            e=>console.warn('HDRI:',e)
        );

        city=await createCity(scene,terrain);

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

renderer.setAnimationLoop(time=>{

    controls.update();

    if(city)city.update(time/1000);

    renderer.render(scene,camera);

    frames++;

    const now=performance.now();

    if(now-last>=1000){

        fps=Math.round(frames*1000/(now-last));
        frames=0;
        last=now;

        if(city){

            hud.innerHTML=`
            <b>KOLKATA 3D WORLD</b><br>
            Buildings: ${city.buildings.toLocaleString()}<br>
            Road features: ${city.roads.toLocaleString()}<br>
            Trees: ${city.trees}<br>
            Streetlights: ${city.lamps}<br>
            FPS: ${fps}<br>
            Draw calls: ${renderer.info.render.calls}
            `;
        }
    }
});

init();
