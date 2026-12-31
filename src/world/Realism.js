import * as THREE from 'three';

const loader = new THREE.TextureLoader();

function loadTexture(folder, name, type) {

    const t = loader.load(
        `/assets/textures/${folder}/${name}_${type}_2k.jpg`
    );

    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;

    return t;
}

function buildingFacade(material, variant) {

    material.onBeforeCompile = shader => {

        shader.vertexShader = shader.vertexShader.replace(
            '#include <common>',
            `#include <common>
            varying vec3 vCityPosition;
            varying vec3 vCityNormal;`
        );

        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vCityPosition = (modelMatrix * vec4(position,1.0)).xyz;
            vCityNormal = normalize(mat3(modelMatrix)*normal);`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <common>',
            `#include <common>
            varying vec3 vCityPosition;
            varying vec3 vCityNormal;

            float cityHash(vec2 p){
                return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
            }`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>

            vec3 p = vCityPosition;
            vec3 n = normalize(vCityNormal);

            if(abs(n.y)<0.35){

                float horizontal =
                    abs(n.x)>abs(n.z)?p.z:p.x;

                vec2 grid = vec2(
                    horizontal/2.5,
                    p.y/3.2
                );

                vec2 cell = fract(grid);

                float windowMask =
                    step(0.22,cell.x) *
                    step(cell.x,0.78) *
                    step(0.24,cell.y) *
                    step(cell.y,0.78);

                float glassMask =
                    step(0.27,cell.x) *
                    step(cell.x,0.73) *
                    step(0.29,cell.y) *
                    step(cell.y,0.73);

                float variation = cityHash(floor(grid));

                vec3 glass = mix(
                    vec3(0.025,0.045,0.065),
                    vec3(0.17,0.24,0.29),
                    variation
                );

                diffuseColor.rgb = mix(
                    diffuseColor.rgb,
                    vec3(0.42,0.39,0.34),
                    windowMask
                );

                diffuseColor.rgb = mix(
                    diffuseColor.rgb,
                    glass,
                    glassMask
                );

                float bars =
                    1.0-smoothstep(
                        0.015,0.035,
                        abs(cell.x-0.5)
                    );

                diffuseColor.rgb = mix(
                    diffuseColor.rgb,
                    vec3(0.35),
                    bars*glassMask
                );

                float floorBand =
                    1.0-step(0.045,cell.y);

                diffuseColor.rgb *=
                    1.0-floorBand*0.22;

            }else if(n.y>0.5){

                diffuseColor.rgb *= vec3(
                    0.65,0.63,0.59
                );
            }`
        );
    };

    material.customProgramCacheKey =
        () => 'city-facade-v2-'+variant;

    material.needsUpdate = true;
}

function roadDetails(material) {

    material.onBeforeCompile = shader => {

        shader.fragmentShader =
            shader.fragmentShader.replace(
                '#include <color_fragment>',
                `#include <color_fragment>

                #ifdef USE_MAP

                float roadX = fract(vMapUv.x);
                float roadY = fract(vMapUv.y*0.5);

                float edge =
                    1.0-smoothstep(
                        0.012,0.025,
                        abs(roadX-0.04)
                    );

                float dash =
                    step(0.45,roadY);

                float center =
                    (1.0-smoothstep(
                        0.012,0.025,
                        abs(roadX-0.5)
                    ))*dash;

                diffuseColor.rgb = mix(
                    diffuseColor.rgb*0.62,
                    vec3(0.65,0.64,0.59),
                    max(edge,center)*0.8
                );

                #endif`
            );
    };

    material.customProgramCacheKey =
        () => 'city-road-v2';

    material.needsUpdate = true;
}

export function upgradeMaterials(materials){

    buildingFacade(materials.plaster,0);
    buildingFacade(materials.brick,1);
    buildingFacade(materials.concrete,2);

    roadDetails(materials.asphalt);

    const sets = [
        ['plaster','plaster/painted_plaster_wall','painted_plaster_wall'],
        ['brick','brick/red_brick','red_brick'],
        ['concrete','concrete/beige_wall_001','beige_wall_001'],
        ['asphalt','asphalt/asphalt_02','asphalt_02']
    ];

    for(const [key,folder,name] of sets){

        const m = materials[key];

        m.aoMap = loadTexture(
            folder,name,'ao'
        );

        m.aoMapIntensity = 0.7;

        m.bumpMap = loadTexture(
            folder,name,'disp'
        );

        m.bumpScale =
            key==='asphalt'?0.025:0.04;

        m.needsUpdate = true;
    }

    materials.water.color.setHex(0x405e58);
    materials.water.roughness = 0.12;
    materials.water.metalness = 0.25;
}

export function upgradeLighting(
    scene,renderer,sun
){

    renderer.toneMappingExposure = 0.85;

    sun.intensity = 2.5;

    renderer.shadowMap.enabled = true;

    renderer.shadowMap.type =
        THREE.PCFSoftShadowMap;

    sun.castShadow = true;

    sun.shadow.mapSize.set(1024,1024);

    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 100;
    sun.shadow.camera.bottom = -100;

    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 500;

    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.04;

    scene.add(sun.target);
}

export function updateSun(sun,target){

    sun.position.set(
        target.x-100,
        target.y+160,
        target.z+80
    );

    sun.target.position.copy(target);
}

export function detailChunk(group){

    group.traverse(obj=>{

        if(!obj.isMesh)return;

        obj.receiveShadow = true;

        const name = obj.material?.name || '';

        obj.castShadow =
            ['plaster','brick','concrete']
            .includes(name);
    });
}
