// 仅供近月镜头。NASA SVS 4851 的暗星层、Hipparcos 亮星和 JPL 行星共用地心 ICRF。
// 2026-12-12 选用 2077-12-16 23:46:42 UTC 的角距方案。太阳和两个月仍由原天体组件遮挡。
// 恒星色温用 Ballesteros 的 B−V 近似，行星只给反射光配色，亮度由视星等控制。
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import almanac from 'asset:数据/天陨/历表';
import hipparcos from 'asset:数据/天陨/亮星';
import background from 'asset:贴图/星空/银河赤道8K';
import { rupture } from './轨道.ts';

type Triple = [number, number, number];
type Planet = { id: number; dir: Triple; mag: number; arcsec: number; phase: number };
type Catalog = { earthToSkyRows: [Triple, Triple, Triple]; bodies: Planet[] };
const ephemeris = almanac as unknown as Catalog;
const stars = hipparcos as unknown as [number, number, number, number, number][];
const [right, up, back] = ephemeris.earthToSkyRows;
const toSky = new T.Matrix3().set(...right, ...up, ...back);

function galaxyMap() {
  const { w, h, px } = png(background);
  const texture = new T.DataTexture(px, w, h, T.RGBAFormat, T.UnsignedByteType);
  texture.flipY = false;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.colorSpace = T.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 黑体轨迹 x,y 近似转线性 sRGB，V 星等在下一步单独归一化，避免红星额外变暗。
function stellarTint(bv: number): Triple {
  const t = 4600 * (1 / (.92*bv+1.7) + 1 / (.92*bv+.62));
  const a = 1000/t;
  const x = t < 4000 ? ((-.2661239*a-.234358)*a+.8776956)*a+.17991
    : ((-3.0258469*a+2.1070379)*a+.2226347)*a+.24039;
  const y = t < 2222 ? ((-1.1063814*x-1.3481102)*x+2.18555832)*x-.20219683
    : t < 4000 ? ((-.9549476*x-1.37418593)*x+2.09137015)*x-.16748867
    : ((3.081758*x-5.8733867)*x+3.75112997)*x-.37001483;
  const z = 1-x-y;
  return [Math.max(0,3.2406*x-1.5372*y-.4986*z), Math.max(0,-.9689*x+1.8758*y+.0415*z),
    Math.max(0,.0557*x-.204*y+1.057*z)];
}

const reflected: Record<number, Triple> = {
  199: [1,.94,.86], 299: [1,.94,.79], 499: [1,.50,.29], 599: [1,.89,.74],
  699: [1,.86,.63], 799: [.61,.85,1], 899: [.52,.73,1],
};

function skySources() {
  const axes: number[] = [], light: number[] = [], disks: number[] = [];
  function add(axis: Triple, mag: number, color: Triple, radius=0, phase=0) {
    axes.push(...axis);
    const [r,g,b] = color;
    const flux = 10 ** (-.4*mag) / (.2126*r+.7152*g+.0722*b);
    light.push(r*flux,g*flux,b*flux);
    disks.push(radius,Math.cos(phase));
  }
  const unit = new T.Vector3();
  for (const [,ra,dec,mag,bv] of stars) {
    const a = rad(ra), d = rad(dec);
    unit.set(Math.cos(a)*Math.cos(d), Math.sin(a)*Math.cos(d), Math.sin(d)).applyMatrix3(toSky);
    add(unit.toArray(),mag,stellarTint(bv));
  }
  for (const body of ephemeris.bodies) {
    if (body.id === 10 || body.id === 301) continue;
    add(body.dir,body.mag,reflected[body.id],Math.tan(rad(body.arcsec/7200)),rad(body.phase));
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex([0,1,2, 0,2,3]);
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geometry.setAttribute('axis',new T.InstancedBufferAttribute(new Float32Array(axes),3));
  geometry.setAttribute('lightFlux',new T.InstancedBufferAttribute(new Float32Array(light),3));
  geometry.setAttribute('disk',new T.InstancedBufferAttribute(new Float32Array(disks),2));
  geometry.instanceCount = axes.length/3;
  return geometry;
}

// 反投影保留 --tele 的偏心裁窗。方向是行向量，右乘 toSky 等同于用其转置转回 ICRF。
const fieldVertex = /* glsl */ `
uniform mat3 toSky;
varying vec3 equatorial;
void main(){
  vec2 xy=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
  equatorial=vec3(xy,-1.)*mat3(viewMatrix)*toSky;
  gl_Position=vec4(position.xy,1.,1.);
}`;

const fieldPixel = /* glsl */ `
uniform sampler2D galaxy;
uniform float strength;
varying vec3 equatorial;
void main(){
  vec3 d=normalize(equatorial);
  // PNG 顶行是天北，DataTexture 不翻行。经度接缝的梯度取相邻周期。
  vec2 uv=vec2(.5-atan(d.y,d.x)*.15915494309,.5-asin(clamp(d.z,-1.,1.))*.31830988618);
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);
  dy.x-=round(dy.x);
  vec3 coded=textureGrad(galaxy,uv,dx,dy).rgb;
  gl_FragColor=vec4((exp2(13.*coded)-1.)*(strength/4096.),1.);
}`;

const starVertex = /* glsl */ `
uniform vec2 pixels;
attribute vec3 axis,lightFlux;
attribute vec2 disk;
varying vec2 offset;
varying vec3 energy;
varying vec4 ellipse;
varying float cosine,sigma;
void main(){
  vec3 n=normalize(axis);
  mat3 view=mat3(viewMatrix);
  vec3 c=view*n;
  vec4 clip=projectionMatrix*vec4(c,0.);
  if(clip.w<.001){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float scale=clamp(pixels.y/2160.,.5,2.);
  sigma=max(.64,.72*sqrt(scale));
  energy=lightFlux*(16.*pow(scale,1.2));
  cosine=disk.y;
  ellipse=vec4(0.);
  float radius=0.;
  if(disk.x>0.){
    // 横轴指向太阳，纵轴垂直于日星大圆。投影雅可比同时保留离轴拉伸与望远真角。
    vec3 toward=normalize(vec3(0.,0.,-1.)+n*n.z);
    vec3 a=view*toward,b=view*cross(n,toward);
    float f=disk.x*.5*pixels.y*projectionMatrix[1].y/clip.w;
    ellipse=vec4(a.xy+c.xy*(a.z/clip.w),b.xy+c.xy*(b.z/clip.w))*f;
    radius=f/clip.w;
  }
  float wing=dot(energy,vec3(.2126,.7152,.0722))>.65?11.:4.;
  offset=position.xy*(radius+wing*sigma);
  clip.xy+=2.*offset*clip.w/pixels;
  gl_Position=clip.xyww;
}`;

const starPixel = /* glsl */ `
uniform float transmission;
varying vec2 offset;
varying vec3 energy;
varying vec4 ellipse;
varying float cosine,sigma;
float normal(float z){return .39894228*exp(-.5*z*z);}
float cdf(float z){
  z=clamp(z,-5.,5.);
  return .5+.5*tanh(.79788456*z*(1.+.044715*z*z));
}
// 在相位终止线和日侧外缘之间积分像素响应。低于一像素时保留星等，放大后才自然分出月牙。
const float nodes[10]=float[10](-.97390653,-.86506337,-.67940957,-.43339539,-.14887434,.14887434,.43339539,.67940957,.86506337,.97390653);
const float weights[10]=float[10](.06667134,.14945135,.21908636,.26926672,.29552422,.29552422,.26926672,.21908636,.14945135,.06667134);
vec2 illuminated(vec2 p,vec2 a,vec2 b,float blur){
  float det=a.x*b.y-a.y*b.x;
  float area=abs(det);
  vec2 center=vec2(dot(p,vec2(b.y,-b.x)),dot(p,vec2(-a.y,a.x)))/det;
  float len=length(a),sx=blur/len,sy=blur*len/area;
  float slope=-dot(a,b)/dot(a,a);
  float lo=max(-1.,center.y-3.8*sy), hi=min(1.,center.y+3.8*sy);
  if(hi<=lo)return vec2(0.);
  float span=.5*(hi-lo);
  vec2 sum=vec2(0.);
  for(int i=0;i<10;i++){
    float y=lo+span*(1.+nodes[i]);
    float r=sqrt(max(0.,1.-y*y)), x=center.x+slope*(y-center.y);
    float edge=cdf((r-x)/sx);
    sum+=weights[i]*normal((y-center.y)/sy)*(edge-vec2(cdf((-cosine*r-x)/sx),cdf((-r-x)/sx)));
  }
  sum*=span/sy;
  return vec2(sum.x/(1.57079633*area*(1.+cosine)),clamp(sum.y,0.,1.));
}
void main(){
  float dist2=dot(offset,offset)/(sigma*sigma);
  float core=.15915494*exp(-.5*dist2)/(sigma*sigma);
  float glow=.15915494*exp(-dist2/16.)/(8.*sigma*sigma);
  float opacity=0.;
  if(dot(ellipse,ellipse)>0.){
    vec2 disc=illuminated(offset,ellipse.xy,ellipse.zw,sigma);
    // 散射光也来自受光弧。若把宽光晕放在盘心，望远时金星暗面会凭空多一颗星。
    glow=illuminated(offset,ellipse.xy,ellipse.zw,sigma*2.82842712).x;
    core=disc.x;
    opacity=disc.y;
  }
  float scatter=.045*smoothstep(.65,5.,dot(energy,vec3(.2126,.7152,.0722)));
  gl_FragColor=vec4(energy*transmission*mix(core,glow,scatter),opacity);
}`;

export function CelestialField({sec,gain=.28}:{sec:number;gain?:number}) {
  const galaxy=useMemo(galaxyMap,[]);
  const dots=useMemo(skySources,[]);
  const pixels=useMemo(()=>new T.Vector2(),[]);
  useFrame(({gl})=>{gl.getDrawingBufferSize(pixels);},-1);
  useEffect(()=>()=>{galaxy.dispose();dots.dispose();},[galaxy,dots]);
  const reveal=smoothstep(rupture,rupture+4/60,sec);
  const strength=gain+(.02-gain)*reveal;
  return <>
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial vertexShader={fieldVertex} fragmentShader={fieldPixel} depthTest={false} depthWrite={false}
        uniforms={{toSky:{value:toSky},galaxy:{value:galaxy},strength:{value:strength}}}/>
    </mesh>
    <mesh geometry={dots} frustumCulled={false} renderOrder={-99}>
      <shaderMaterial vertexShader={starVertex} fragmentShader={starPixel} depthTest={false} depthWrite={false}
        blending={T.CustomBlending} blendSrc={T.OneFactor} blendDst={T.OneMinusSrcAlphaFactor}
        blendSrcAlpha={T.ZeroFactor} blendDstAlpha={T.OneFactor}
        uniforms={{pixels:{value:pixels},transmission:{value:1.-.87*reveal}}}/>
    </mesh>
  </>;
}
