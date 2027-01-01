import * as THREE from 'three';

function buildingFacade(material, variant) {
    material.userData.darkness = { value: 0 };
    material.onBeforeCompile = (shader) => {
        shader.uniforms.darkness = material.userData.darkness;
        shader.fragmentShader =
            'uniform float darkness;\n' + shader.fragmentShader;

        shader.vertexShader = shader.vertexShader.replace(
            '#include <common>',
            `#include <common>
            attribute float cityHeight; varying float vCityHeight; varying vec3 vCityPosition;
            varying vec3 vCityNormal;`,
        );

        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vCityHeight=cityHeight; vCityPosition = (modelMatrix * vec4(position,1.0)).xyz;
            vCityNormal = normalize(mat3(modelMatrix)*normal);`,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <common>',
            `#include <common>
            varying float vCityHeight; varying vec3 vCityPosition;
            varying vec3 vCityNormal;

            float cityHash(vec2 p){
                return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
            }`,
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
                float patina = cityHash(floor(vec2(horizontal*.12,p.y*.05)));
                diffuseColor.rgb *= mix(vec3(.78,.74,.68),vec3(1.08,1.02,.97),patina);
                diffuseColor.rgb *= .88+.12*smoothstep(.0,.17,cell.y);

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

                totalEmissiveRadiance += vec3(1.05,.61,.26)
                    * darkness * step(.61,variation) * glassMask * (1.-bars);
                float lintel=smoothstep(.74,.78,cell.y)*(1.-smoothstep(.78,.84,cell.y));
                diffuseColor.rgb*=1.-lintel*.19;
                diffuseColor.rgb*=1.-.13*smoothstep(.72,.97,cityHash(floor(vec2(horizontal*.6,p.y*.14))))*(1.-glassMask);
                float floorBand =
                    1.0-step(0.045,cell.y);

                diffuseColor.rgb *=
                    1.0-floorBand*0.22;
                diffuseColor.rgb*=.64+.36*smoothstep(.0,.145,vCityHeight);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.14,.105),.22*(1.-smoothstep(.0,.085,vCityHeight)));

            }else if(n.y>0.5){

                diffuseColor.rgb *= vec3(
                    0.65,0.63,0.59
                );
            }`,
        );
    };

    material.customProgramCacheKey = () => 'city-facade-v5';

    material.needsUpdate = true;
}

export function upgradeMaterials(materials) {
    buildingFacade(materials.plaster, 0);
    buildingFacade(materials.brick, 1);
    buildingFacade(materials.concrete, 2);
}
export function upgradeLighting(scene, renderer, sun) {
    renderer.toneMappingExposure = 0.85;

    sun.intensity = 2.5;

    renderer.shadowMap.enabled = true;

    renderer.shadowMap.type = THREE.PCFShadowMap;

    sun.castShadow = true;

    sun.shadow.mapSize.set(1024, 1024);

    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 100;
    sun.shadow.camera.bottom = -100;

    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 500;

    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.04;

    scene.add(sun.target);
}
