import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Ultra quality works on linear HDR scene colors before the display transform.
const fxSource = FXAAShader.fragmentShader;
const fxFunctions = fxSource.slice(
  fxSource.indexOf("#define EDGE_STEP_COUNT"),
  fxSource.lastIndexOf("void main()"),
);
export function optics(renderer, camera) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1),
    samples: 0,
  });
  const uniforms = {
    tuning: { value: new T.Vector2() },
    frame: { value: target.texture },
    depthMap: { value: target.depthTexture },
    pixel: { value: new T.Vector2() },
    planes: { value: new T.Vector2(camera.near, camera.far) },
    motion: { value: 0 },
    fx: { value: new T.Vector4() },
    wipe: { value: 0 },
    rain: { value: 0 },
    clock: { value: 0 },
  };
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
${fxFunctions}
uniform vec2 tuning;
varying vec2 coord;
uniform sampler2D frame,depthMap;
uniform vec2 planes,pixel;
uniform float motion,rain,clock,wipe; uniform vec4 fx;
float depth(vec2 p){
float d=texture2D(depthMap,p).x;
return planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
}
void main(){
vec2 p=coord;
float blade=.25+1.26*abs(sin(clock*3.2));
float angle=atan(p.y,p.x-.12);
float clearGlass=wipe*step(angle,blade)*step(distance(p,vec2(.12,0.)),.87);
if(rain>.08&&clearGlass<.5){
vec2 grid=p*vec2(28.,14.);grid.y+=clock*.64;
vec2 cell=floor(grid);
float n=fract(sin(dot(cell,vec2(11.03,93.45)))*7632.1);
vec2 v=fract(grid)-.5;
p+=v*.045*rain*smoothstep(.65,1.,n)*(1.-smoothstep(.055,.14,length(v)));
}
float z=depth(p);
vec3 color=tuning.x>.5?ApplyFXAA(frame,pixel,p).rgb:texture2D(frame,p).rgb;
vec3 bloom=vec3(0.);
float ao=0.;
if(fx.z>0.&&z>fx.w+.7){
float radius=fx.z*smoothstep(fx.w,fx.w+14.,z);
for(int j=0;j<10;j++){float a=float(j)*2.4;color+=texture2D(frame,p+pixel*vec2(cos(a),sin(a))*radius*sqrt(float(j))).rgb;}
color/=11.;
}
if(tuning.y>0.||fx.x>0.)for(int i=0;i<12;i++){
float a=float(i)*2.4;
vec2 offset=vec2(cos(a),sin(a))*pixel;
float radius=1.+float(i);
float dz=z-depth(p+offset*radius*clamp(6./z,.35,2.));
ao+=smoothstep(.012,.15,dz)*(1.-smoothstep(.17,1.6,dz));
vec3 light=texture2D(frame,p+offset*radius*1.6).rgb;
bloom+=max(light-1.12,vec3(0.))/(1.+radius*.2);
}
vec2 dir=p-vec2(.5,.48);
if(motion>0.&&z>7.){
for(int i=1;i<=4;i++)color+=texture2D(frame,p-dir*motion*float(i)*.008).rgb;
color*=.2;
}
color=color*(1.-ao*.029*fx.x)+bloom*.018*tuning.y;
color*=1.-dot(dir,dir)*.34*fx.y;
if(wipe>.5&&rain>.08&&abs(angle-blade)<.008&&distance(p,vec2(.12,0.))<.87)color*=.02;
gl_FragColor=vec4(color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  return (scene, speed, wet, time, o, p) => {
    uniforms.tuning.value.set(o.fxaa, o.post);
    uniforms.wipe.value = +(o.cam === 3 && !o.photo);
    uniforms.fx.value.set(
      o.ao,
      o.vignette,
      o.photo ? 2.7 : o.focus * 0.8,
      T.MathUtils.lerp(uniforms.fx.value.w, camera.position.distanceTo(p), 0.2),
    );
    uniforms.planes.value.y = camera.far;
    let size = renderer.getDrawingBufferSize(new T.Vector2());
    target.setSize(size.x, size.y);
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.motion.value = T.MathUtils.clamp((speed - 25) / 40, 0, 1) * o.blur;
    uniforms.rain.value = +wet;
    uniforms.clock.value = time;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    quad.render(renderer);
  };
}
