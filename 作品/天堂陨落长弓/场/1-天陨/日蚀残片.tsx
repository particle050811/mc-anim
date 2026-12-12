// 「重见天日」的秒数。用方日的半边长量残片，日心、切面两根轴与四界的 daySky 对齐。
// 亮边沿壳的断面退去，脉管和触须跟随各自的残片翻转。日面和大气亮度仍由四界绘制。
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, mulberry32, smoothstep } from '@engine/core/数学.ts';

export const eclipseDay = (sec: number) =>
  .085 * smoothstep(4.45, 5.65, sec) + .915 * smoothstep(5.54, 8.15, sec);

const sun = new T.Vector3(-.68, .34, .66).normalize();
const right = sun.clone().cross(new T.Vector3(0, 1, 0)).normalize();
const up = right.clone().cross(sun);
const skyTurn = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, sun.clone().negate()));
const distance = 2250;
const halfSun = distance * .047 / Math.sqrt(1 - .047 ** 2);
const { sin, cos, abs } = Math;
type Triplet = T.Vector3Tuple;
type Plate = [center: Triplet, cells: Triplet, angle: Triplet, drift: Triplet, endSec: number, curl?: number];

// 正中留着原先击穿的孔。左侧保留最长的一条断须，右下角的内壁最后翻进光里。
const plates: Plate[] = [
  [[-1.06, .23, .47], [13,15,5], [-.26,-.49,-.25], [-.15,.04,.12], 7.43, 1],
  [[.92,-.66,-.28], [12,10,5], [.43,.41,.24], [.09,-.07,-.08], 7.69, -.84],
  [[.83,1.08,.07], [9,6,4], [-.53,.35,-.48], [.13,.13,.06], 6.94],
  [[-.57,-1.36,-.61], [8,5,4], [.65,-.63,.38], [-.05,-.15,-.09], 6.31],
  [[.23,.37,.8], [5,4,3], [.33,.65,.21], [.08,.1,.12], 6.55],
  [[-1.8,-.85,-.22], [6,4,3], [.43,-.68,-.39], [-.16,-.08,-.13], 6.78],
  [[-.64,1.72,-.85], [5,6,3], [-.32,-.54,.62], [-.03,.18,-.11], 6.37],
  [[1.77,.31,.78], [5,7,4], [.26,.59,-.56], [.21,.03,.06], 7.04],
  [[2.36,-1.41,-.59], [5,4,3], [-.67,.47,.31], [.21,-.13,-.09], 6.15],
  [[-2.74,-.42,.29], [5,3,3], [-.42,.54,.78], [-.19,-.06,.07], 5.96],
  [[2.7,.96,.21], [4,4,3], [-.24,-.71,-.36], [.18,.06,.09], 6.46],
  [[.55,-1.99,.64], [4,3,3], [.51,.46,-.54], [.11,-.18,.08], 5.87],
];

const vec = (x: number, y: number, z: number) => new T.Vector3(x,y,z);
const localY = vec(0,1,0);
const identity = new T.Quaternion();

function tornShell([at, grid, turn, drift, end, curl]: Plate, index: number) {
  const rand = mulberry32(74019 + index * 593);
  const [nx,ny,nz] = grid;
  const step = nx >= 8 ? .103 : .093;
  const rx = nx*step/2, ry = ny*step/2;
  const sign = Math.sign(at[0]), flank = Math.sign(at[1]);
  const big = nx >= 8;
  const axis = vec(-flank*.57,sign*.71,.31-rand()).normalize();
  const rate = (big ? .18 : .34) * (.74+.66*rand());
  const center = vec(...at), orient = new T.Quaternion().setFromEuler(new T.Euler(...turn));
  const unit = vec(step,step,step);
  const parts: {
    p: T.Vector3; size: T.Vector3; rotation: T.Quaternion; skin: number; glow: number;
    seed: number; release: number; life: number; wind: T.Vector3; dust: boolean;
  }[] = [];

  // 迎光的岩层先松脱，剥落线向外壳和须根推进。松开的单格另有惯性，不能让整片一起缩小。
  function add(p: T.Vector3, size: T.Vector3, skin: number, glow=0, rotation=identity, tail=0, dust=false) {
    const seed=rand();
    const depth = sign*p.x/rx + .33*flank*p.y/ry;
    const front = clamp01(.48+.39*depth+.081*sin(p.y*13+index)+.108*(seed-.5)+.17*p.z);
    const bond = tail ? .89-.51*tail : front;
    const life = (dust ? .68 : .39) + .2*rand();
    const release = end - life - (big ? 1.31 : .91)*(1-bond);
    const wind = vec(.19*sign+.58*(rand()-.5), .19+.59*(rand()-.5), .78*(rand()-.5));
    parts.push({p,size,rotation,skin,glow,seed,release,life,wind,dust});
  }

  for(let i=0;i<nx;i++) for(let j=0;j<ny;j++) {
    const x=(i+.5)*step-rx, y=(j+.5)*step-ry;
    const u=x/rx, v=y/ry, fold=sin(u*4.8+cos(v*4)+index)*cos(v*3.6+index);
    const edge=abs(u+.22*v)**2.7+abs(v-.13*u)**2.3;
    if(edge>1.04+.21*fold+.2*(rand()-.5)) continue;
    const thick=Math.max(1,Math.round(nz*(1-.44*edge)+.6*fold+.75*(rand()-.5)));
    for(let k=0;k<thick;k++) {
      const skin=k===0 ? .63+.28*fold+.08*sin(11*v+5*u) : .052+.092*rand();
      const p=vec(x,y,(nz*.5-.5-k)*step);
      add(p,unit,skin);
    }
  }

  // 断脉的深色管壁托着一条较细的发亮内脉。弯曲处按节生刺，脱落顺序由须尖向根部走。
  if(big) {
    const face=nz*step/2;
    const line=(a:T.Vector3,b:T.Vector3,w:number,skin:number,glow=0,tail=0)=>{
      const delta=b.clone().sub(a);
      const rot=new T.Quaternion().setFromUnitVectors(localY,delta.clone().normalize());
      add(a.clone().lerp(b,.5),vec(w,delta.length()+.21*w,w),skin,glow,rot,tail);
    };
    function vein(path:Triplet[], width:number, count:number, limb=false) {
      const spline=new T.CatmullRomCurve3(path.map(([x,y,z])=>vec(x*sign,y,face+z)));
      let a=spline.getPoint(0);
      for(let i=1;i<=count;i++) {
        const u=i/count, b=spline.getPoint(u), tail=limb ? u : 0;
        const w=width*(1-(limb?.91:.42)*u)*(.96+.08*cos(i*2.2));
        const high=vec(0,0,w*.51);
        line(a,b,w,.51+.18*cos(i*2.2),0,tail);
        line(a.clone().add(high),b.clone().add(high),w*.31,.64,limb?.76:1,tail);
        if(limb && i%4===1 && u<.78) {
          const dir=spline.getTangent(u);
          const hook=vec(-dir.y,dir.x,.28).normalize().multiplyScalar(i%8===1 ? 1 : -1);
          const tip=b.clone().addScaledVector(hook,w*1.27).addScaledVector(dir,-w*.65);
          line(b,tip,w*.32,.37,.18,tail);
        }
        a=b;
      }
    }
    vein([[-rx*.89,-ry*.35,.005],[-rx*.37,-ry*.15,.024],[-.05,-.04,.024],
      [.08,ry*.24,.022],[rx*.64,ry*.4,.015],[rx*.8,ry*.56,0]],.087,14);
    vein([[-.05,-.04,.025],[.06,-ry*.28,.019],[.04,-ry*.52,.02],[rx*.47,-ry*.79,.01]],.042,9);
    if(curl) vein([[rx*.5,ry*.32,.01],[rx*.99,.16*curl,.015],[rx+.27,.24*curl,-.05],
      [rx+.47,.54*curl,.08],[rx+.8,.61*curl,.1],[rx+.95,.43*curl,.06],
      [rx+.96,.25*curl,-.08],[rx+.8,.17*curl,-.17]],.169,23,true);
  }

  // 分散的细屑沿各自母块的速度方向漂移，留出没有粒子的大片天光。
  for(let i=0;i<(big?61:26);i++) {
    const a=rand()*Math.PI*2;
    const r=.71+rand()**2*2.32;
    const p=vec(rx*cos(a)*r+sign*.22*r,ry*sin(a)*r,.94*(rand()-.5));
    const edge=.013+.059*rand()**2.8;
    add(p,vec(edge,edge,edge),.15,rand()**3,identity,0,true);
  }
  return {center, orient, axis, rate, speed:vec(...drift), parts};
}

const shellVertex = /* glsl */ `
attribute vec4 residue;
uniform float day;
varying vec3 light;
varying vec2 tile;
varying float grain;
void main(){
  vec4 p=instanceMatrix*vec4(position,1.);
  vec3 n=normalize(mat3(instanceMatrix)*normal);
  vec3 inward=normalize(vec3(-p.xy,-.47));
  float skin=residue.x, seed=residue.y, pulse=residue.z, ash=residue.w;
  float face=max(0.,dot(n,normalize(vec3(-.53,.61,.48))));
  float rim=pow(max(0.,dot(n,inward)),1.53);
  float slab=1.-smoothstep(.22,.44,skin);
  float vein=.4+.6*seed;
  float bounce=(.19+.59*max(0.,n.y))*(.47+.53*day);
  vec3 iron=vec3(.019,.004,.008)+vec3(.038,.031,.048)*bounce;
  iron+=vec3(.31,.007,.014)*skin*skin*(.35+.59*face+.28*seed);
  iron+=vec3(1.31,.021,.008)*pulse;
  iron+=vec3(.39,.045,.008)*slab*vein*rim;
  iron+=vec3(1.63,.49,.079)*rim*vein*(.35+day);
  iron+=vec3(.18,.081,.032)*day/(.96+dot(p.xy,p.xy));
  vec3 ember=mix(vec3(.68,.102,.026),vec3(2.39,1.16,.28),seed*seed);
  light=mix(iron,ember*(.58+.58*rim+.22*face),ash);
  tile=uv;
  grain=seed;
  gl_Position=projectionMatrix*modelViewMatrix*p;
}`;

const shellPixel = /* glsl */ `
varying vec3 light;
varying vec2 tile;
varying float grain;
void main(){
  vec2 d=min(tile,1.-tile);
  float edge=1.-smoothstep(.0,.115,min(d.x,d.y));
  float detail=1.-smoothstep(.08,.25,fwidth(tile.x)+fwidth(tile.y));
  float fleck=fract(dot(floor(tile*5.),vec2(.317,.659))+grain);
  gl_FragColor=vec4(light*(1.+detail*(.24*(fleck-.5)-.13*edge)),1.);
}`;

function shellField() {
  const slabs=plates.map(tornShell);
  const count=slabs.reduce((n,s)=>n+s.parts.length,0);
  const state=new T.InstancedBufferAttribute(new Float32Array(4*count),4).setUsage(T.DynamicDrawUsage);
  const geometry=new T.BoxGeometry();
  geometry.setAttribute('residue',state);
  const material=new T.ShaderMaterial({
    uniforms:{day:{value:0}},vertexShader:shellVertex,fragmentShader:shellPixel,
  });
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  const base=new T.Vector3(), pos=new T.Vector3(), scale=new T.Vector3(), spin=new T.Vector3();
  const turn=new T.Quaternion(), driftTurn=new T.Quaternion(), rot=new T.Quaternion(), matrix=new T.Matrix4();

  function draw(sec:number) {
    const elapsed=sec-4.6;
    const alive=1-smoothstep(5.26,6.91,sec);
    material.uniforms.day.value=eclipseDay(sec);
    let used=0;
    for(const slab of slabs) {
      const {axis,rate,orient,center,speed}=slab;
      base.copy(center).addScaledVector(speed,elapsed);
      turn.setFromAxisAngle(axis,elapsed*rate).multiply(orient);
      for(const part of slab.parts) {
        const {p,size,seed,skin,rotation,release,life,wind,dust,glow}=part;
        const age=sec-release;
        if(age>=life) continue;
        const loose=Math.max(0,age);
        const loss=smoothstep(.09,life,loose);
        const pulse=(.5+.5*cos(7.38*sec-4.2*p.x-1.9*p.y))**6*alive;
        pos.copy(p).applyQuaternion(turn).add(base);
        pos.addScaledVector(wind,loose*(.43+.87*loose)+(dust?.37*elapsed:0));
        rot.copy(turn).multiply(rotation);
        if(loose>0 || dust) {
          spin.setFromSphericalCoords(1,1.2+.56*seed,seed*43);
          rot.multiply(driftTurn.setFromAxisAngle(spin,loose*(1.14+4*seed)+(dust?seed*73+elapsed:0)));
        }
        scale.copy(size).multiplyScalar((1-loss)*(1+glow*.05*pulse));
        if(scale.x<.0018) continue;
        mesh.setMatrixAt(used,matrix.compose(pos,rot,scale));
        const blush=glow*(.31*alive+.73*pulse);
        const ash=dust ? .12+.84*glow : .83*smoothstep(.04,.36,loose);
        state.setXYZW(used++,skin,seed,blush,ash);
      }
    }
    mesh.count=used;
    mesh.instanceMatrix.needsUpdate=true;
    state.needsUpdate=true;
  }
  return {mesh,draw,dispose:()=>{mesh.dispose();geometry.dispose();material.dispose();}};
}

// 日芒在壳片后面，先受实体深度遮挡，再由体积云衰减。天空接管日面后只留下原本的天光。
const shaftDepth = 3.2;
const shaftVertex = /* glsl */ `
varying vec2 plane;
void main(){
  plane=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const shaftPixel = /* glsl */ `
varying vec2 plane;
uniform float sec;
float shaft(vec2 p, float slope, float width){
  float d=abs(p.y-p.x*slope);
  return exp(-d/(width+.011*abs(p.x))-.56*abs(p.x));
}
void main(){
  vec2 p=plane;
  float limb=max(abs(p.x),abs(p.y));
  float warmth=smoothstep(4.23,4.88,sec)*(1.-smoothstep(5.28,6.75,sec));
  float leak=smoothstep(4.55,6.41,sec)*(1.-smoothstep(6.52,7.84,sec));
  float sun=1.-smoothstep(.996,1.008+fwidth(limb),limb);
  float strands=.61*shaft(p,.164,.019)+.22*shaft(p,.224,.025)+.23*shaft(p,-.397,.043);
  strands*=1.-smoothstep(3.7,5.6,abs(p.x));
  strands*=1.-smoothstep(2.1,2.7,abs(p.y));
  vec3 c=vec3(1.,.325,.052)*warmth*(sun*.39+.18*exp(-2.82*max(0.,limb-.94)));
  c+=vec3(1.,.64,.235)*strands*(.43*warmth+.93*leak);
  gl_FragColor=vec4(c,1.);
}`;

function Debris({sec}:{sec:number}) {
  const camera=useThree(s=>s.camera);
  const field=useMemo(shellField,[]);
  useEffect(()=>()=>field.dispose(),[field]);
  field.draw(sec);
  const center=camera.position.clone().addScaledVector(sun,distance);
  return <group position={center} quaternion={skyTurn} scale={halfSun}>
    <primitive object={field.mesh}/>
    <mesh position={[0,0,-shaftDepth]} scale={1+shaftDepth*halfSun/distance} renderOrder={1} frustumCulled={false}>
      <planeGeometry args={[11.2,5.4]}/>
      <shaderMaterial transparent depthWrite={false} blending={T.AdditiveBlending}
        vertexShader={shaftVertex} fragmentShader={shaftPixel} uniforms={{sec:{value:sec}}}/>
    </mesh>
  </group>;
}

export function EclipseRemnants({sec}:{sec:number}) {
  return sec>=4.15 && sec<7.9 ? <Debris sec={sec}/> : null;
}
