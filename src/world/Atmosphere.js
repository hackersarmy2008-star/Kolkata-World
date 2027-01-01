import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { upgradeMaterials, upgradeLighting } from './Realism.js';
export function materials(level = 1, base = '') {
    const std = (options) =>
        new T.MeshStandardMaterial({
            side: T.DoubleSide,
            roughness: 0.9,
            ...options,
        });
    const layers = {
        soil: 'soil/forrest_ground_01',
        grass: 'grass/brown_mud_leaves_01',
        paving: 'paving/large_square_pattern_01',
        plaster: 'plaster/painted_plaster_wall',
        brick: 'brick/red_brick',
        concrete: 'concrete/beige_wall_001',
        asphalt: 'asphalt/asphalt_02',
    };
    const m = {
        lattice: std({ color: 0xe8efec, metalness: 0.5, roughness: 0.38 }),
        lantern: std({ emissive: 0xffcb78 }),
        marking: std({ color: 0xe9dfbd }),
        railway: std({ color: 0x524e47 }),
    };
    const maps = [];
    let generation = 0;
    function map(file, color = false, repeat = 1) {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const ctx = c.getContext('2d');
        ctx.fillStyle = color
            ? '#b8b0a5'
            : file.includes('nor')
              ? '#8080ff'
              : '#eeeeee';
        ctx.fillRect(0, 0, c.width, c.height);
        const texture = new T.CanvasTexture(c);
        if (color) texture.colorSpace = T.SRGBColorSpace;
        texture.wrapT = texture.wrapS = T.RepeatWrapping;
        texture.repeat.set(repeat, repeat);
        texture.anisotropy = 4;
        maps.push({ file, texture, color });
        return texture;
    }
    m.water = std({
        color: 0x466459,
        metalness: 0.32,
        roughness: 0.145,
        normalMap: map('water/waternormals.jpg'),
        normalScale: new T.Vector2(0.62, 0.62),
    });
    for (let [key, path] of Object.entries(layers)) {
        let tex = (k) =>
            map(
                path + '/' + path.split('/')[1] + '_' + k + '_2k.jpg',
                k === 'diff',
                key === 'soil' ? 970 : 1,
            );
        m[key] = std({
            map: tex('diff'),
            normalMap: tex('nor_gl'),
            roughnessMap: tex('rough'),
            aoMap: tex('ao'),
            aoMapIntensity: 0.72,
        });
        if (key === 'soil')
            Object.assign(m[key], {
                vertexColors: true,
                displacementMap: tex('disp'),
                displacementScale: 0.025,
                displacementBias: -0.025,
            });
    }
    m.asphalt.color.setHex(0x929599);
    m.asphalt.polygonOffset = true;
    m.asphalt.polygonOffsetFactor = -0.25;
    m.asphalt.polygonOffsetUnits = -1;
    m.grass.color.setHex(0x86af67);
    m.paving.color.setHex(0xb5b1a5);
    for (const [name, material] of Object.entries(m)) material.name = name;
    upgradeMaterials(m);
    const clock = { value: 0 },
        wet = { value: 0 };
    m.water.customProgramCacheKey = () => (current ? 'waves' : 'flat');
    m.water.onBeforeCompile = (s) => {
        if (!current) return;
        s.uniforms.seconds = clock;
        s.vertexShader =
            'uniform float seconds;\n' +
            s.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
 vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
 transformed.y+=.008*sin(wp.x*.64+seconds)+.006*cos(wp.z*.87+seconds*1.5);`,
            );
        s.fragmentShader = s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
 float fresnel=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),4.);
 outgoingLight=mix(outgoingLight,vec3(.47,.61,.66),.17*fresnel);
 #include <opaque_fragment>`,
        );
    };
    m.asphalt.onBeforeCompile = (s) => {
        s.uniforms.wetness = wet;
        s.uniforms.rainClock = clock;
        s.fragmentShader =
            'uniform float wetness;uniform float rainClock;\n' +
            s.fragmentShader.replace(
                '#include <roughnessmap_fragment>',
                `
 #include <roughnessmap_fragment>
 vec2 p=vMapUv*2.;
 float seam=abs(fract((p.x+p.y*.32)*.27+.012*sin(13.*p.y)+.003*sin(47.*p.y))-.5);
 float crack=(1.-smoothstep(.001,.003+fwidth(seam),seam))*smoothstep(.1,.55,sin(p.y*.74))* (1.-smoothstep(.002,.012,fwidth(seam)));
 diffuseColor.rgb*=1.-.29*crack;
 if(wetness>.001){
 float pooling=smoothstep(.32,1.17,sin(p.x*2.7+sin(p.y))*cos(p.y*3.2)+.36*cos(p.x*4.+p.y));
 float ripple=.5+.5*sin(93.*length(fract(p*1.7)-.5)-rainClock*11.);
 roughnessFactor=mix(roughnessFactor,.055+.032*ripple*pooling,wetness*(.56+.44*pooling));
 diffuseColor.rgb*=1.-wetness*(.33+pooling*.22);}`,
            );
    };
    const slots = [];
    for (const mat of Object.values(m))
        for (const key of [
            'normalMap',
            'roughnessMap',
            'aoMap',
            'displacementMap',
        ])
            if (mat[key]) slots.push({ mat, key, tex: mat[key] });
    let current = -1;
    const assets = {
        m,
        clock,
        wet,
        setTier,
        dispose() {
            generation++;
            maps.forEach(({ texture }) => texture.dispose());
            Object.values(m).forEach((mat) => mat.dispose());
        },
    };
    function setTier(tier) {
        if (current === tier) return;
        current = tier;
        m.water.needsUpdate = true;
        const ticket = ++generation;
        const skipped = new Set();
        for (const { mat, key, tex } of slots) {
            const skip =
                (!tier && mat !== m.water) ||
                (tier < 2 && key === 'displacementMap');
            if (skip) {
                skipped.add(tex);
                tex.dispose();
                tex.image.width = tex.image.height = 1;
            }
            mat[key] = skip ? null : tex;
            mat.needsUpdate = true;
        }
        const queue = maps.filter((a) => !skipped.has(a.texture));
        async function worker() {
            while (queue.length && ticket === generation) {
                const { file, texture, color } = queue.shift();
                const n = [256, 512, 1024, color ? 2048 : 1024][tier];
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.src =
                    base +
                    (n <= 512
                        ? '/v5/' +
                          n +
                          '-' +
                          file.split('/').pop().replace('.jpg', '.webp')
                        : '/assets/textures/' + file);
                await img.decode();
                if (ticket !== generation) return;
                texture.dispose();
                const c = texture.image;
                c.width = c.height = Math.min(n, img.width);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                texture.anisotropy = [2, 4, 8, 8][tier];
                texture.needsUpdate = true;
            }
        }
        assets.textures = Promise.all([worker(), worker()]);
        assets.textures.catch((e) => {
            assets.error = e;
            console.error(e);
        });
    }
    setTier(level);
    return assets;
}
export function atmosphere(
    scene,
    renderer,
    camera,
    sun,
    ambient,
    assets,
    base = '',
) {
    upgradeLighting(scene, renderer, sun);
    let transition = 0,
        env,
        variant,
        request = 0;
    const hdr = new HDRLoader();
    const skies = [
        'night/dikhololo_night',
        'morning/the_sky_is_on_fire',
        'cloudy/kloofendal_48d_partly_cloudy_puresky',
        'sunset/lilienstein',
    ];
    function sky(i, low) {
        const key = i + (low ? 10 : 0);
        if (key === variant) return;
        variant = key;
        let ticket = ++request;
        (low ? new T.TextureLoader() : hdr).load(
            base +
                (low
                    ? '/v5/sky' + i + '.jpg'
                    : '/assets/hdri/' + skies[i] + '_2k.hdr'),
            (t) => {
                if (ticket !== request) {
                    t.dispose();
                    return;
                }
                if (low) t.colorSpace = T.SRGBColorSpace;
                t.mapping = T.EquirectangularReflectionMapping;
                if (env) transition = 1;
                scene.environment = scene.background = t;
                env?.dispose();
                env = t;
            },
            undefined,
            (e) => console.warn('Sky unavailable', e),
        );
    }
    let g = new T.BufferGeometry(),
        a = new T.Float32BufferAttribute(new Float32Array(4500 * 6), 3);
    g.setAttribute('position', a);
    let drops = new T.LineSegments(
        g,
        new T.LineBasicMaterial({
            transparent: true,
            color: 0xd6e7ef,
            opacity: 0.46,
            depthWrite: false,
        }),
    );
    drops.frustumCulled = false;
    scene.add(drops);
    const mirror = new Reflector(new T.PlaneGeometry(275, 332), {
        textureWidth: 512,
        textureHeight: 320,
        multisample: 0,
        color: 0x647d81,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(1025, 0.63, -1440);
    mirror.material.transparent = true;
    mirror.material.depthWrite = false;
    mirror.material.uniforms.seconds = assets.clock;
    mirror.material.vertexShader =
        'varying vec2 patchUv;\n' +
        mirror.material.vertexShader.replace(
            'vUv = textureMatrix',
            'patchUv=uv; vUv = textureMatrix',
        );
    mirror.material.fragmentShader =
        'varying vec2 patchUv; uniform float seconds;\n' +
        mirror.material.fragmentShader
            .replace(
                'vec4 base = texture2DProj( tDiffuse, vUv );',
                `
    vec4 distorted=vUv;
    distorted.xy+=.002*distorted.w*vec2(sin(patchUv.y*425.+seconds),cos(patchUv.x*112.+seconds*1.8));
    vec4 base=texture2DProj(tDiffuse,distorted);
    float fade=1.-smoothstep(.2,.5,length(patchUv-.5));
 `,
            )
            .replace('color ), 1.0', 'color ), fade*.47');
    scene.add(mirror);
    // Fill the background below the haze line without drawing over opaque terrain.
    const horizon = new T.Mesh(
        new T.SphereGeometry(1, 32, 16),
        new T.ShaderMaterial({
            side: T.BackSide,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
            uniforms: { haze: { value: scene.fog.color }, veil: { value: 0 } },
            vertexShader: `varying float altitude;
        void main(){
            altitude=position.y;
            vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
            gl_Position=clip.xyww;
        }`,
            fragmentShader: `uniform vec3 haze;uniform float veil;
        varying float altitude;
        void main(){
            gl_FragColor=vec4(haze,1.-smoothstep(.018,.19,altitude)*(1.-veil));
            #include <colorspace_fragment>
        }`,
        }),
    );
    horizon.frustumCulled = false;
    horizon.renderOrder = -1;
    scene.add(horizon);
    let storm = 0;
    function tick(state, target, t, dt) {
        const angle = ((state.hour - 6) * Math.PI) / 12;
        const day = T.MathUtils.clamp(Math.sin(angle) * 2.5 + 0.2, 0, 1),
            rain = state.rain;
        storm += ((rain ? 1 : 0) - storm) * (1 - Math.exp(-dt * 1.2));
        for (const key of ['brick', 'plaster', 'concrete'])
            assets.m[key].userData.darkness.value = 1 - day;
        assets.m.lantern.emissiveIntensity = (1 - day) * 4;
        assets.m.lattice.emissive
            .set(0x5589c2)
            .multiplyScalar((1 - day) * 0.64);
        sky(
            day < 0.12 ? 0 : state.hour < 7.8 ? 1 : state.hour > 16.8 ? 3 : 2,
            state.level < 2,
        );
        transition = Math.max(0, transition - dt * 0.72);
        horizon.material.uniforms.veil.value = transition * 0.68 + storm * 0.19;
        assets.clock.value = t;
        assets.wet.value +=
            ((rain ? 1 : 0) - assets.wet.value) *
            (1 - Math.exp(-dt * (rain ? 0.44 : 0.09)));
        assets.m.water.normalMap.offset.set(0.018 * t, 0.011 * t);
        scene.backgroundIntensity = (0.25 + day * 0.71) * (1 - 0.47 * storm);
        scene.environmentIntensity = (0.21 + day * 0.58) * (1 - 0.31 * storm);
        scene.fog.color.lerp(
            new T.Color(
                day < 0.28
                    ? 0x182339
                    : rain
                      ? 0x8398a4
                      : state.hour > 16.8
                        ? 0xedb887
                        : 0xc2d0d5,
            ),
            1 - Math.exp(-dt * 3),
        );
        scene.fog.density =
            (1 + 0.63 * storm) *
            [0.00225, 0.00172, 0.00122, 0.001][state.level];
        sun.target.position.copy(target);
        sun.position
            .copy(target)
            .add(
                new T.Vector3(
                    Math.cos(angle) * 181,
                    Math.max(28, Math.sin(angle) * 195),
                    -96,
                ),
            );
        sun.intensity = (2.7 - 2.18 * storm) * day;
        sun.color.set(Math.sin(angle) < 0.52 ? 0xffbf84 : 0xffefd9);
        ambient.intensity = 0.68 + day * 0.55;
        mirror.visible =
            state.level >= 2 &&
            target.distanceTo(mirror.position) <
                (state.level === 3 ? 445 : 225);
        drops.material.opacity = 0.46 * storm;
        drops.visible = storm > 0.01;
        if (drops.visible) {
            drops.position.copy(camera.position);
            const n = [800, 1600, 2700, 4500][state.level];
            g.setDrawRange(0, 2 * n);
            for (let j = 0; j < n; j++) {
                let x = Math.sin(j * 351.7) * 43,
                    z = Math.cos(j * 81.31) * 43,
                    y = ((((j * 13.16 - t * 31) % 58) + 58) % 58) - 29;
                a.setXYZ(j * 2, x, y, z);
                a.setXYZ(j * 2 + 1, x + 0.08, y - 0.78, z);
            }
            a.needsUpdate = true;
        }
    }
    tick.dispose = () => {
        request++;
        env?.dispose();
        horizon.removeFromParent();
        horizon.geometry.dispose();
        horizon.material.dispose();
        mirror.removeFromParent();
        mirror.geometry.dispose();
        mirror.dispose();
        drops.removeFromParent();
        g.dispose();
        drops.material.dispose();
        sun.shadow.dispose();
        sun.target.removeFromParent();
    };
    return tick;
}
