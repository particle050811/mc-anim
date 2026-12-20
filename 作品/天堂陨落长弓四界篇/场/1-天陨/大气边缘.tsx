// 云顶以上仍沿发射地的世界轴看，按眼高与视线求平面落点，地平线的斜率只来自相机。
// 近处沿用同一主世界包的高程和十一处菌床，存档范围外以不同尺度错位重采同源山脊。
import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { cancelRender, continueRender, delayRender } from 'remotion';
import { CloudNoise, getCloudNoise } from '@engine/light/天/Photon天.ts';
import * as T from 'three';
import { clamp01, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { CoarseHeightMap } from '@engine/voxel/区段包.ts';
import { anchor } from './地形.ts';
import { scars } from './地壳.ts';
import { cloudBase, cloudDepth } from './起弓点.ts';

const span = 256;
function upland(coarse: CoarseHeightMap) {
  const [x, , z] = anchor('earth');
  const { cell, height, x0, y0, nx } = coarse;
  const left = Math.floor((x - x0) / cell) - span / 2;
  const row = Math.floor((-z - y0) / cell) - span / 2;
  const width = cell * span;
  const fields = scars('earth');
  const noise = mulberry32(3855828);
  const rgba = new Uint8Array(span * span * 4);
  for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
    const k = (row + j) * nx + left + i;
    const h = height[k];
    if (h === undefined || h === -32768) throw new Error('云顶航拍区域超出主世界粗图');
    const east = x0 + (left + i + .5) * cell - x;
    const south = -y0 - (row + j + .5) * cell - z;
    let bed = 0;
    for (const site of fields) {
      const d2 = ((east - site.x) ** 2 + (south - site.z) ** 2) / (site.r ** 2);
      bed = Math.max(bed, 1 - smoothstep(.69, 1, d2));
    }
    const slope = (height[k - 1] - height[k + 1]) * .018 + (height[k + nx] - height[k - nx]) * .013;
    const offset = 4 * (j * span + i);
    rgba[offset] = Math.round(255 * clamp01((h + 3) / 182));
    rgba[offset + 1] = Math.round(255 * clamp01(.5 + slope));
    rgba[offset + 2] = Math.round(255 * noise());
    rgba[offset + 3] = Math.round(255 * bed);
  }
  const tex = new T.DataTexture(rgba, span, span);
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return { tex, bounds: new T.Vector3(left * cell + x0 - x, row * cell + y0 + z, width) };
}

const vertex = /* glsl */ `
varying vec3 skyRay;
void main(){
  vec2 windowRay=position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  skyRay=vec3(windowRay,-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,0.,1.);
}`;

const fragment = /* glsl */ `
uniform vec3 observer,bounds;
uniform float blend,lowerDeck;
uniform sampler2D survey;
uniform highp sampler3D bubbles, swirls;
varying vec3 skyRay;

float noiseCell(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return textureLod(survey,(i+f+.5)/256.,0.).b;
}
float cloudBank(vec2 p,float footprint){
  // 同一气团从下往上收成云斑。越高越早滤掉小于一像素的细脉。
  vec2 t=p*.00021+vec2(1.1,3.7);
  mat2 twist=mat2(1.76,-1.18,1.18,1.76);
  float mass=0., strength=.51;
  for(int i=0;i<5;++i){
    float resolved=1.-smoothstep(.22,1.28,footprint);
    mass+=strength*mix(.5,noiseCell(t),resolved);
    t=twist*t+vec2(3.2,5.9);
    footprint*=2.12;
    strength*=.5;
  }
  return mass;
}
// 沿同一视线从云冠到云底积分。两个场来自穿云镜头的 Photon 沃利纹理。
// 高处按投影足迹抑制细卷，保留大片云影与靠向日冕的金边。
vec3 towers(vec3 d,float h,float stepDown,float footprint,vec3 land) {
  vec2 base=observer.xz+d.xz*((h-lowerDeck)/stepDown);
  float broad=cloudBank(base*.67+vec2(415.,991.),footprint*.000141);
  float narrow=cloudBank(base*3.85,footprint*.00081);
  float cover=.6*broad+.4*narrow;
  float grain=1.-smoothstep(12.,86.,footprint);
  float relief=1.-smoothstep(57.,295.,footprint);
  float trans=1.;
  vec3 color=vec3(0.);
  for(int i=0;i<6;++i) {
    float layer=(5.5-float(i))/6.;
    float height=lowerDeck+layer*1240.;
    float below=smoothstep(height+15.,height+385.,h);
    vec2 hit=observer.xz+d.xz*((h-height)/stepDown);
    vec3 q=vec3(hit.x,height,hit.y)*.00024;
    float swelling=(textureLod(bubbles,q,0.).r-.52)*relief;
    float eddy=(textureLod(swirls,2.91*q+swelling*.32,0.).r-.46)*grain;
    float lit=(textureLod(bubbles,q+vec3(-.041,.025,.028),0.).r-.52)*relief;
    float density=cover+.46*swelling+.24*eddy-.173*layer*layer;
    float opacity=below*.63*smoothstep(.433,.603,density);
    float side=clamp(.28+.48*layer+1.81*(swelling-lit)+.49*eddy,0.,1.);
    vec3 tint=mix(vec3(.071,.008,.05),vec3(.77,.243,.164),side*side);
    tint+=vec3(.42,.15,.092)*smoothstep(.48,.59,density)*side;
    color+=trans*opacity*tint;
    trans*=1.-opacity;
  }
  float low=smoothstep(.466,.64,.68*narrow+.32*broad);
  vec3 mist=mix(vec3(.10,.014,.069),vec3(.59,.159,.103),low);
  return color+trans*mix(land*(.67+.33*trans),mist,.86*low);
}

vec4 uplandAt(vec2 p, float m){
  vec2 chart=vec2(p.x,-p.y);
  vec2 uv=(chart-bounds.xy)/bounds.z;
  float nearWeight=1.-smoothstep(.405,.499,max(abs(uv.x-.5),abs(uv.y-.5)));
  float lod=log2(max(1.,m*256./bounds.z));
  vec4 here=textureLod(survey,uv,lod);
  // 在实测区域以外错开采样，避免看见规则的重复地块。
  vec2 warp=vec2(sin(.000091*p.y+.84*sin(p.x*.000123)),cos(.000073*p.x+.41*sin(p.y*.00022)));
  vec2 broad=chart*.000026+warp*.072+vec2(.49,.61);
  vec2 detail=mat2(.78,-.626,.626,.78)*chart*.000108+warp*.25;
  vec4 farMap=textureLod(survey,broad,max(0.,lod-3.11))*.67+
              textureLod(survey,detail,max(0.,lod-1.18))*.33;
  return mix(farMap,here,nearWeight);
}
void main(){
  vec3 d=normalize(skyRay);
  float h=max(1.,observer.y), km=h*.001;
  float high=smoothstep(2.,55.,km);
  float extinction=exp(-km*.042);
  // 高空的上下半球在水平视线上共用颜色和透射率，避免雾带中间留一条硬边。
  float shoulder=.008-.005*high;
  float horizon=sqrt(d.y*d.y+shoulder*shoulder)-shoulder;
  float scatter=noiseCell(d.xz*9.34+vec2(5.7,3.1));
  float ember=exp(-horizon/(.151-.101*high));
  float stripe=exp(-horizon/(.053-.034*high));
  float late=1.-smoothstep(78.,99.7,km);
  // 血色散射在低空包住天空，到高空只剩贴地的薄线，背景星空从高仰角处露出。
  vec3 upper=mix(vec3(.132,.008,.043),vec3(.022,.008,.043),smoothstep(.03,.63,d.y))*
    (.36+.64*extinction);
  vec3 band=(vec3(.265,.034,.043)*ember+vec3(.61,.152,.076)*stripe)*(.61+.58*extinction)*(.84+.34*scatter);
  vec3 c=upper+band;
  float opacity=clamp(extinction*(1.-.26*smoothstep(.22,.78,d.y))+.92*ember,0.,1.);
  opacity=mix(1.,opacity,smoothstep(.0,.036,d.y));
  if(d.y<0.){
    float drop=max(.007,-d.y);
    float distanceToGround=h/drop;
    vec2 ground=observer.xz+d.xz*distanceToGround;
    float footprint=max(1.,distanceToGround*.00136/drop);
    vec4 m=uplandAt(ground,footprint);
    // 粗图高度以原包的 Y 原点为零，镜头高度相对发射地表。
    vec2 displaced=ground-d.xz*(182.*m.r-49.)/drop;
    m=uplandAt(displaced,footprint);
    float shade=.21+1.47*m.g;
    vec3 land=mix(vec3(.011,.004,.039),vec3(.262,.061,.052),smoothstep(.09,.265,m.r));
    land=mix(land,vec3(.52,.152,.078),smoothstep(.31,.56,m.r));
    land=mix(land,vec3(.184,.008,.057),m.a*.94)*shade;
    float detail=smoothstep(.047+.042*high,.234+.067*high,drop);
    detail*=1.-smoothstep(420000.,830000.,distanceToGround);
    vec3 groundView=detail>.001?towers(d,h,drop,footprint,land):land;
    vec3 haze=mix(upper,vec3(.265,.051,.082),.61*(1.-high)*smoothstep(.0,.082,-d.y));
    c=mix(haze,groundView,detail)+band;
    opacity=1.;
  }
  gl_FragColor=vec4(c,blend*late*opacity);
}`;

export function AtmosphereEdge({ sec, eye, coarse }: {
  sec: number; eye: T.Vector3; coarse: CoarseHeightMap;
}) {
  // 直接跳到云外静帧也要等三维纹理到齐，不能依赖前几帧的云层先加载。
  const [noise, setNoise] = useState(CloudNoise);
  const advance = useThree(state => state.advance);
  const [release] = useState(() => {
    if (CloudNoise()) return () => {};
    const handle = delayRender('云顶航拍沃利场');
    let ready = false;
    return () => { if (!ready) continueRender(handle); ready = true; };
  });
  useEffect(() => { if (!noise) getCloudNoise().then(setNoise, cancelRender); }, [noise]);
  useEffect(() => { if (noise) { advance(performance.now()); release(); } }, [advance, noise, release]);
  const pack = useMemo(() => upland(coarse), [coarse]);
  useEffect(() => () => pack.tex.dispose(), [pack]);
  if (!noise) return null;
  const observer = eye.clone().sub(new T.Vector3(...anchor('earth')));
  const uniforms = {
    bubbles: { value: noise.worleyBubbly }, swirls: { value: noise.worleySwirley },
    survey: { value: pack.tex }, bounds: { value: pack.bounds }, observer: { value: observer },
    lowerDeck: { value: cloudBase + cloudDepth * .62 }, blend: { value: smoothstep(.581, .868, sec) },
  };
  return <mesh frustumCulled={false} renderOrder={1}>
    <planeGeometry args={[2, 2]}/>
    <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms}
      transparent depthTest={false} depthWrite={false} toneMapped={false}/>
  </mesh>;
}
