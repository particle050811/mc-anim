// 三维坐标沿用星幕。月心在原点，面向 +Z，半边长为 0.82。秒数以「击穿血月」段头为零。
// 母体先沿立方体表面分区，每块的外壳、筋脉、骨刺共用自转中心。主裂缝跑完后才甩开整块，再剥落细屑。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { threeToScene, type V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Arrow, ARROW } from '@库/物品/箭.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { Stage, Sky, Lens, space } from './星幕.tsx';
import timeline from './时间线.ts';
import { Ascent, spaceCut } from './穿云.tsx';
import { Supernova } from './星爆.tsx';

const rupture = timeline.events.rupture.sec - timeline.events.escape.sec;
const contact = rupture - .37;
const cut = spaceCut;
const tau = Math.PI * 2;
const { sin, cos, abs, pow, exp } = Math;
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const pearl: Rgb = [1, .94, .74];
const ice: Rgb = [.20, .91, 1];
const blue: Rgb = [.055, .29, 1];
const gold: Rgb = [1, .37, .055];
// 命中点取中线最前一格的表面，包含这一下心跳的收缩量。
const halfSide=.82;
const spacing=halfSide/30;
const viewTilt=new T.Quaternion().setFromEuler(new T.Euler(.238,-.395,-.031,'YXZ'));
const atCore: V3 = vec(0,0,25.5*spacing*(1+.007*sin(contact*7.38))).applyQuaternion(viewTilt).toArray();

// 用几层尺度不同的组织起伏压出褶皱，表面生长的血管也贴着同一组褶皱走。
function folds(x: number, y: number, z: number) {
  return .54 * sin(11*x + 3*sin(y*5) - z*6) * cos(9*y + z*3)
    + .30 * sin(x*22 + y*19 - z*13) * cos(y*16 - 3*sin(x*9))
    + .16 * cos(y*38 + 4*sin(15*x + z*12));
}

function shell() {
  const rand = mulberry32(74019);
  const rest: number[] = [], size: number[] = [], spin: number[] = [];
  const group: number[] = [], tissue: number[] = [], motion: number[] = [];
  const strata: number[] = [], owners: number[] = [], volume: number[] = [];
  const axis = vec(0, 1, 0);
  const cells = Array.from({length: 48}, (_, i) => {
    const h = 1 - (2*i + .5 + rand())/48;
    const a = i*2.399963 + (rand()-.5)*.36;
    const r = Math.sqrt(1-h*h);
    return { pivot: vec(cos(a)*r, sin(a)*r, h), seed: rand() };
  });

  // 命中点周围六块等距起裂。其余板块按扭曲的角距离划分，裂隙会跨过立方体的棱。
  for(let i=0;i<6;i++) {
    const a=tau*i/6+.12*sin(4*i)-.28;
    cells[i].pivot.set(.341*cos(a),.341*sin(a),Math.sqrt(1-.341**2));
  }
  function plate(p: T.Vector3) {
    const v = p.clone().normalize();
    const reach=smoothstep(.025,.37,Math.hypot(v.x,v.y));
    v.x += reach*(.045*sin(12*v.y+v.z*5) + .019*cos(34*v.y));
    v.y += reach*(.052*sin(17*v.x+8*v.z) + .02*cos(26*v.x-9*v.z));
    let best = -2, next = -2, id = 0;
    for (let i=0; i<cells.length; i++) {
      const d = cells[i].pivot.dot(v);
      if (d>best) { next=best; best=d; id=i; }
      else if (d>next) next=d;
    }
    const gap=best-next;
    const crack=1-smoothstep(.002,.014,gap);
    const fissure=abs(sin(14*v.y+9*v.z+3*sin(5*v.x))+.62*sin(23*v.x+v.y*8));
    const fork=(1-smoothstep(.06,.24,fissure))*(1-smoothstep(.011,.057,gap));
    return { ...cells[id], id, seam: crack, fork };
  }

  const identity = new T.Quaternion();
  function tile(p: T.Vector3, dims: V3, tone: Rgb, pulse: number, part = plate(p),
    rotation = identity, bend = 0, phase = 0, layer = 0) {
    rest.push(p.x,p.y,p.z,rand());
    size.push(...dims);
    spin.push(rotation.x,rotation.y,rotation.z,rotation.w);
    group.push(part.pivot.x,part.pivot.y,part.pivot.z,part.seed);
    tissue.push(...tone,pulse);
    motion.push(part.seam,bend,phase);
    strata.push(layer,0,part.fork);
    owners.push(part.id);
    volume[part.id]=(volume[part.id]??0)+dims[0]*dims[1]*dims[2];
  }

  // 外皮保留细格，内部改用双倍边长的岩块。正面裂口比外唇凹进去四格。
  const step = spacing;
  const unit: V3 = [step,step,step];
  for (let i=-38; i<=38; i++) for (let j=-38; j<=38; j++) for (let k=-38; k<=38; k++) {
    const x=i*step, y=j*step, z=k*step;
    const r=Math.max(abs(x),abs(y),abs(z));
    if (r<.565 || r>.907) continue;
    const sx=x-.19*y-.014*sin(y*17);
    const mouth=z>.48 ? pow(abs(sx)/.222,1.27)+pow(abs(y)/.466,1.63) : 10;
    const fold=folds(x,y,z);
    const lip=1-smoothstep(.025,.48,abs(mouth-1));
    const depth=halfSide+.011 + .022*fold + .034*lip - .136*(1-smoothstep(.52,1.03,mouth)) - r;
    if (depth < 0 || depth>step*(mouth<1.55?3.4:1.75)) continue;
    const p=vec(x,y,z);
    const part=plate(p);
    const lobe=.48+.44*fold+.11*cos(4*x-6*y+3*z)+.16*(rand()-.5);
    const value=(.055+.41*lobe*lobe)*(1-.57*part.seam)*(1-.45*smoothstep(.01,.041,depth));
    let tone: Rgb=[value,.003+.021*value,.008+.038*value];
    let pulse=0;
    if (mouth < .76) {
      // 由里向外是一线红热软组织、深色咽腔和齿床。光由这里向远端输送。
      const heart=1-smoothstep(.038,.155,mouth);
      const gum=1-smoothstep(.02,.14,abs(mouth-.645));
      tone=[.019+.11*gum,.0018,.005];
      pulse=heart*1.3+gum*.32;
    } else if (mouth<1.35) {
      tone=[.085+.22*lip,.003,.009];
      pulse=.21*lip;
    }
    tile(p,unit,tone,pulse,part,identity,0,0,.035+.12*smoothstep(0,.049,depth));
  }

  function segment(a:T.Vector3, b:T.Vector3, w:number, shade:Rgb, pulse:number,
    part=plate(a), bend=0, phase=0, thickness=w) {
    const delta=b.clone().sub(a);
    const rot=new T.Quaternion().setFromUnitVectors(axis,delta.clone().normalize());
    tile(a.clone().lerp(b,.5),[w,delta.length()+.31*w,thickness],shade,pulse,part,rot,bend,phase);
  }

  for (const side of [-1,1]) for (let i=-8;i<=8;i++) {
    const y=i*.047+side*.009;
    const x=.19*y+.014*sin(y*17)+side*.217*pow(1-pow(abs(y)/.466,1.63),1/1.27);
    const z=halfSide+.015;
    const root=vec(x,y,z+.017), part=plate(root);
    const length=(.061+rand()*.07)*(1-.91*abs(y));
    const knuckle=root.clone().add(vec(-side*length*.52,-side*.012,.035));
    const tip=knuckle.clone().add(vec(-side*length*.45,-.013+.029*rand(),-.052));
    segment(root,knuckle,.038,[.34,.069,.037],0,part);
    segment(knuckle,tip,.019,[.79,.33,.13],0,part);
  }

  // 基部粗、分支细。每段带暗色管鞘和凸起的发光内脉，主脉的走向与触须的着生点一致。
  const limbs = [
    [ .11,.86, 1], [ .56,.63,-1], [ .94,.49, 1], [1.47,.37,-1],
    [1.96,.53, 1], [2.49,.75,-1], [3.04,.90, 1], [3.55,.60,-1],
    [4.06,.55, 1], [4.73,.40,-1], [5.23,.51,-1], [5.79,.81, 1],
  ];
  for (const [a,len,side] of limbs) {
    function vessel(t:number, offset=0) {
      const angle=a+.105*sin(t*6+a*3)+.047*sin(16*t-a*4)+.021*cos(36*t)+offset;
      const theta=lerp(.22+.22*abs(sin(a)),1.52,t);
      const x=sin(theta)*cos(angle), y=sin(theta)*sin(angle), z=cos(theta);
      const face=vec(x,y,z).multiplyScalar(halfSide/Math.max(abs(x),abs(y),abs(z)));
      return face.multiplyScalar(1.026+.023*folds(face.x,face.y,face.z));
    }
    function vein(start:number, range:number, offset:number, wide:number, count:number) {
      let p=vessel(start);
      for (let i=1;i<=count;i++) {
        const t=i/count;
        const next=vessel(start+range*t,offset*(t+.054*sin(17*t)));
        const part=plate(p);
        const width=wide*(1-.54*t)*(.92+.15*sin(i*2.8));
        segment(p,next,width,[.135,.002,.013],0,part);
        segment(p.clone().multiplyScalar(1+width*.40),next.clone().multiplyScalar(1+width*.40),
          width*.39,[.42,.006,.01],wide>.04?.65:.39,part);
        p=next;
      }
    }
    vein(0,1,0,.054,33);
    for (let i=0;i<5;i++) vein(.08+.147*i,.18+.121*rand(),(i%2?1:-1)*(.12+.17*rand()),.021,12);

    // 触须绕月缘转折，悬在明亮日冕之前。短枝与倒刺沿节间向外生长。
    const radial=vec(cos(a),sin(a),0), tangent=vec(-sin(a),cos(a),0);
    const phase=rand()*tau;
    const edge=halfSide/Math.max(abs(cos(a)),abs(sin(a)));
    const path=new T.CatmullRomCurve3([
      [.81,0,.36], [.99,-.075,.20], [1+len*.32,.10*len,.10],
      [1+len*.57,.36*len,.20*sin(3*a)], [1+len*.78,.15*len,.36*cos(2*a)],
      [1+len*.77,-.14*len,.28*sin(a)], [1+len*.62,-.22*len,.25*sin(a)+.09],
    ].map(([r,s,z])=>radial.clone().multiplyScalar(r+edge-1).addScaledVector(tangent,s*side).setZ(z)));
    const root=plate(path.getPoint(0));
    const count=31;
    for (let i=0;i<count;i++) {
      const t=i/count;
      const p=path.getPoint(t), q=path.getPoint((i+1)/count);
      const bend=t*t*len;
      const w=(.105+len*.09)*pow(1-t,.82)*(.92+.13*cos(i*1.65))+.003;
      const seg={...root,seam:0};
      const offset=vec(0,0,w*.42);
      segment(p,q,w,[.115+.065*cos(i*1.65),.002,.011],0,seg,bend,phase,w*.93);
      segment(p.clone().add(offset),q.clone().add(offset),w*.29,[.23,.005,.009],.41,seg,bend,phase);
      if (i%3===1 && i<28) {
        const d=path.getTangent(t);
        const blade=vec(-d.y,d.x,.29).normalize().multiplyScalar((i%2?1:-1)*side);
        const joint=p.clone().addScaledVector(blade,w*.77).addScaledVector(d,-w*.34);
        const tooth=joint.clone().addScaledVector(blade,w*.21).addScaledVector(d,-w*.52);
        segment(p,joint,w*.37,[.27,.017,.02],0,seg,bend,phase);
        segment(joint,tooth,w*.19,[.57,.139,.055],0,seg,bend,phase);
      }
      if (i===9 || i===18) {
        const direction=i===9 ? 1 : -1;
        let u=p;
        for (let j=1;j<=12;j++) {
          const f=j/12;
          const v=p.clone().addScaledVector(radial,len*.33*f)
            .addScaledVector(tangent,direction*side*len*(.35*f+.058*sin(5*f))).setZ(p.z-.23*f);
          segment(u,v,w*.35*(1.07-f),[.22,.006,.017],.12,seg,bend+.17*f,phase);
          u=v;
        }
      }
    }
  }

  // 最厚的板块有十一格深。靠近内壁的岩层不规则缺失，翻转后形成能看出深度的台阶。
  const brick:V3=[step*2,step*2,step*2];
  for(let i=-30;i<30;i+=2) for(let j=-30;j<30;j+=2) for(let k=-30;k<30;k+=2){
    const p=vec((i+.5)*step,(j+.5)*step,(k+.5)*step);
    const {x,y,z}=p;
    const r=Math.max(abs(x),abs(y),abs(z));
    if(r<.43 || r>.807) continue;
    const part=plate(p);
    const sx=x-.19*y-.014*sin(y*17);
    const lip=z>.39 ? pow(abs(sx)/.222,1.27)+pow(abs(y)/.466,1.63) : 10;
    const face=halfSide-.136*(1-smoothstep(.43,1.09,lip));
    const grade=folds(x,y,z);
    const depth=face-r;
    const thickness=.206+.094*part.seed+.044*grade+.023*sin(x*24+y*12+z*21);
    if(depth<.034 || depth>thickness) continue;
    const mantle=smoothstep(.023,thickness,depth);
    const cold=.016+.057*(.5+.5*grade);
    tile(p,brick,[cold,cold*.12,cold*.14],0,part,identity,0,0,.23+.77*mantle);
  }
  // 按体积代理质量。与外壳同一块的血管、倒刺和触须沿用同一组动力参数。
  for(let i=0;i<owners.length;i++) strata[3*i+1]=smoothstep(.033,.173,volume[owners[i]]);
  const base=new T.BoxGeometry();
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(base.index);
  for (const [name,attr] of Object.entries(base.attributes)) geo.setAttribute(name,attr);
  for (const [key,arr,n] of [
    ['rest',rest,4],['extent',size,3],['orientation',spin,4],
    ['plate',group,4],['tissue',tissue,4],['motion',motion,3],['strata',strata,3],
  ] as const) geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(arr),n));
  geo.instanceCount=rest.length/4;
  return geo;
}

const crustVertex = /* glsl */ `
attribute vec4 rest, orientation, plate, tissue;
attribute vec3 extent, motion, strata;
uniform float sec, age;
varying vec3 lit;
varying vec2 tileUV;
varying float variant, thermal;

vec3 turn(vec4 q,vec3 v) {return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec3 r=rest.xyz;
  float coreDistance=length(r-vec3(0.,0.,.69));
  float pulse=pow(max(0.,.5+.5*cos(sec*7.38-coreDistance*5.6)),6.);
  float pre=smoothstep(-.37,-.07,age)*(1.-smoothstep(.0,.1,age));
  float mass=strata.y;
  float start=.062+.073*mass+.042*(1.-plate.z)+.031*plate.w;
  float elapsed=max(0.,age-start);
  float kick=1.-exp(-elapsed*13.8);
  float flight=kick*(1.18-.48*mass)+elapsed*(3.94-1.48*mass+.54*plate.w);
  float opening=smoothstep(.001,.144,age+.009*plate.z);
  vec3 axis=normalize(vec3(.31+sin(plate.w*53.),cos(plate.w*18.),plate.x-.28));
  vec3 tilt=normalize(vec3(.369,.241,.896));
  vec3 outDir=normalize(plate.xyz-.48*dot(plate.xyz,tilt)*tilt+.094*axis);
  float angle=(1.28+plate.w*1.37+2.27*(1.-mass))*elapsed+.26*kick;
  vec4 rotation=vec4(axis*sin(angle*.5),cos(angle*.5));
  float outer=max(abs(plate.x),max(abs(plate.y),abs(plate.z)));
  vec3 pivot=plate.xyz*(.716-.039*mass)/outer;

  // 刚脱离时整块翻转。走过一段惯性行程，层理不牢的部分才沿较小的块体掉渣。
  vec3 section=floor(r*7.13+.5);
  float bond=fract(dot(section,vec3(.739,.337,.171))+.54*plate.w);
  float scatter=max(0.,elapsed-.53-.44*bond);
  float erode=smoothstep(.97+.26*bond,1.33+.36*bond,elapsed);
  vec3 n=turn(orientation,normal);
  vec3 local=turn(orientation,position*extent)*(1.+.109*pulse*tissue.w)*(1.-erode);
  float wave=sec*2.45+motion.z-4.5*motion.y;
  r+=motion.y*vec3(.124*cos(wave),.16*sin(wave),.17*sin(wave*.77));
  r*=1.+.007*sin(sec*7.38)-.023*pre;
  vec3 p=pivot+turn(rotation,r+local-pivot);
  p+=outDir*(flight+.091*opening);
  p+=vec3(sin(bond*123.),cos(bond*81.),sin(bond*43.))*1.69*scatter;
  n=turn(rotation,n);
  vec3 radial=turn(rotation,normalize(r));
  vec3 key=normalize(vec3(-.56,.72,.34));
  vec3 face=normalize(.45*radial+.7*n);
  float front=max(0.,dot(face,key));
  float rim=pow(1.-clamp(dot(radial,tilt),0.,1.),3.);
  vec3 e=abs(rest.xyz);
  float sideX=step(max(e.y,e.z),e.x);
  float sideY=step(max(e.x,e.z),e.y);
  float heat=tissue.w*(.77+pulse*.65);
  lit=tissue.rgb*(.41+1.02*front+.16*pulse+.19*max(0.,n.y));
  lit*=mix(vec3(1.),vec3(.34,.34,.6),sideX);
  lit+=sideY*vec3(.145,.021,.014)*(.47+front);
  lit+=vec3(.94,.017,.008)*heat*(1.+.54*pulse);
  lit+=vec3(.59,.093,.013)*rim*(.18+max(0.,dot(face,normalize(vec3(-.47,.61,-.52)))));
  lit+=vec3(.028,.017,.039)*max(0.,-face.x*.25-face.y*.75);
  float origin=1.-smoothstep(.072,.34,coreDistance);
  lit+=vec3(.17,.76,1.05)*origin*smoothstep(-.4,-.27,age)*pre;

  // 主裂缝先亮，旁支后亮。方块表层保持深色，熔岩只出现在侧壁和向心的内壁。
  float path=acos(clamp(normalize(r).z,-1.,1.));
  float arrival=age-.057*path+.008*sin(r.x*11.+r.y*6.);
  float crack=motion.x*smoothstep(-.055,.009,arrival);
  float branch=strata.z*smoothstep(.002,.064,arrival);
  float tear=(crack+.55*branch)*(1.-smoothstep(.078,.41,arrival));
  float flash=smoothstep(-.016,.018,age)*(1.-smoothstep(.06,.29,age));
  lit+=vec3(.46,.103,.026)*flash/(.69+4.*coreDistance);
  lit+=vec3(2.39,.81,.168)*tear;
  float slab=smoothstep(.014,.176,elapsed+.043*opening);
  vec3 toCore=-normalize(p);
  float inward=max(0.,dot(n,toCore));
  float wall=max(0.,dot(n,-radial));
  float stone=smoothstep(.13,.97,strata.x);
  float grain=.47+.21*sin(r.x*31.+2.1*cos(r.y*18.))+ .18*cos(r.z*47.+r.y*17.)+.23*rest.w;
  float fire=stone*max(wall,.18+.56*motion.x)*smoothstep(.27,.92,grain);
  float back=smoothstep(.036,.19,age)*(1.-smoothstep(.84,1.91,age));
  float warmth=back*(.42+.5*exp(-elapsed*1.8));
  float edge=pow(max(0.,1.-abs(dot(n,tilt))),5.);
  vec3 basalt=vec3(.016,.004,.006)*(.57+grain)+vec3(.032,.041,.075)*max(0.,dot(n,key))*.48;
  basalt+=tissue.rgb*(.17+.37*front)*(.34+.76*grain);
  basalt+=vec3(.63,.066,.008)*warmth*inward*(.21+.84*grain);
  basalt+=vec3(.32,.064,.012)*warmth*edge*(.14+.87*inward);
  basalt+=vec3(1.67,.28,.018)*warmth*(fire+.22*motion.x*grain);
  basalt+=vec3(.22,.004,.002)*heat;
  lit=mix(lit,basalt,slab);
  thermal=(fire+.19*inward)*warmth*slab;
  tileUV=uv;
  variant=rest.w;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const crustPixel = /* glsl */ `
varying vec3 lit;
varying vec2 tileUV;
varying float variant,thermal;
void main(){
  vec2 d=min(tileUV,1.-tileUV);
  float rim=1.-smoothstep(.0,.11,min(d.x,d.y));
  vec2 pixel=floor(tileUV*5.);
  float grain=fract((pixel.x*.39+pixel.y*.69+variant)*2.43);
  float fade=1.-smoothstep(.065,.28,fwidth(tileUV.x)+fwidth(tileUV.y));
  vec3 c=lit*(1.+fade*(grain-.5)*(.16+.34*thermal)-rim*(.085+.23*thermal));
  c+=vec3(1.19,.28,.017)*thermal*fade*smoothstep(.78,.95,grain);
  gl_FragColor=vec4(c,1.);
}`;

// 日冕和太阳是不同光源。日面藏在立方体前脸的投影内，开裂前不能从边上漏出来。
const solarVertex = /* glsl */ `
varying vec2 plane;
void main(){
  float depth=length(modelViewMatrix[3].xyz)/max(.001,length(modelViewMatrix[0].xyz));
  plane=position.xy*max(.63,1.-1.06/depth);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const solarPixel = space + /* glsl */ `
varying vec2 plane;
uniform float sec, age;
void main(){
  vec2 p=plane-vec2(-.048,.036);
  float r=max(abs(p.x),abs(p.y));
  vec2 radial=p/max(.001,length(p));
  float rays=field(radial*38.+r*.9+.065*sec);
  float wisps=field(radial*106.-r*4.+.18*sec);
  float flare=pow(max(0.,dot(radial,normalize(vec2(-.83,.46)))),13.);
  float plasma=field(radial*8.+.21*sec-r*.8);
  float fuzz=.48+.59*plasma+.32*rays+.38*flare;
  float sunEdge=1.002+(.021*plasma+.008*wisps);
  float h=abs(r-sunEdge);
  float corona=exp(-h*45.)*(1.16+1.64*rays)+exp(-h*9.6)*(.41+1.38*flare);
  corona+=exp(-h*(2.+4.*(1.-plasma)))*(.11+.7*rays*rays+.3*wisps*wisps)*fuzz;
  corona*=1.-.52*smoothstep(.11,.96,radial.x);
  float exposed=smoothstep(.037,.39,age);
  float limb=max(abs(p.x),abs(p.y));
  float sun=1.-smoothstep(.274,.289,limb);
  float aureole=exp(-max(0.,limb-.28)*10.);
  vec3 c=vec3(1.,.245,.039)*corona*fuzz*(1.-.978*exposed);
  c+=vec3(1.,.58,.26)*pow(max(0.,corona-1.1),1.7)*.21*(1.-exposed);
  c+=vec3(.96,.28,.028)*(aureole*.31+exp(-r*1.94)*.39);
  c+=vec3(1.39,.89,.31)*sun*(.71+.36*field(floor(p*25.)));
  c+=vec3(.47,.18,.015)*exp(-abs(p.y)*90.-r*2.1)*exposed;
  gl_FragColor=vec4(c,1.-smoothstep(2.2,2.8,r));
}`;

export function LivingMoon({sec}:{sec:number}) {
  const age=sec-rupture;
  const geometry=useMemo(shell,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const uniforms={sec:{value:sec},age:{value:age}};
  return <group>
    <mesh position={[0,0,-1.16]} renderOrder={1}>
      <planeGeometry args={[8.4,8.4]}/>
      <shaderMaterial uniforms={uniforms} vertexShader={solarVertex} fragmentShader={solarPixel}
        transparent depthWrite={false} blending={T.AdditiveBlending}/>
    </mesh>
    <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
      <shaderMaterial vertexShader={crustVertex} fragmentShader={crustPixel} uniforms={uniforms}/>
    </mesh>
  </group>;
}


// 主箭和尾迹共用一个局部系，箭尖在原点。光片按视深估宽，需要手动乘模型缩放。
// 原版箭身由十字面和镂空贴图组成，保留箭羽轮廓，把辉光让到箭杆和尾后。
function Comet({sec,tip,dir,scale,wakeLimit=4}:{sec:number;tip:T.Vector3;dir:T.Vector3;scale:number;wakeLimit?:number}) {
  const roll = new T.Quaternion().setFromUnitVectors(vec(1,0,0),dir);
  const g: GlowItem[] = [];
  const far=sec>=cut;
  const wake=far ? 3.37 : Math.min(wakeLimit,3.5);
  const age=sec-contact;
  const travel=1-smoothstep(0,.34,age);
  const line=(a:V3,b:V3,w:number,color:Rgb,alpha:number,hot=0)=>{
    g.push({a,b,w:scale*w,color,alpha:alpha*travel,hot});
  };
  line([-.19,0,0],[-.77,0,0],.13,blue,.27);
  line([-.005,0,0],[-.62,0,0],.042,ice,1.12,.67);
  line([-.65,0,0],[-wake,0,0],.14,blue,.48);
  line([-.67,0,0],[-wake,0,0],.054,ice,1.17,.36);
  line([-.88,0,0],[-wake,0,0],.015,pearl,3.16,.84);
  g.push({a:[0,0,0],w:.145*scale,color:ice,alpha:.76*travel},
    {a:[0,0,0],w:.047*scale,color:pearl,alpha:4.6*travel,bias:.025*scale});
  for (let arm=0;arm<3;arm++) {
    const helix=(t:number):V3=>{
      const a=sec*9+arm*tau/3+10*t, r=.039+.24*t;
      return [-t*wake,r*cos(a),r*sin(a)];
    };
    for (let j=0;j<44;j++) {
      const t=j/44;
      line(helix(t),helix(t+1/44),.007,arm===1?pearl:ice,(1-t)*.83);
    }
  }
  const rand=mulberry32(517);
  for (let i=0;i<210;i++) {
    const t=mod(rand()+sec*(1.7+rand()*.75),1);
    const a=rand()*tau, r=.034+rand()*(.09+t*.39);
    const y=cos(a)*r,z=sin(a)*r,x=-wake*t;
    line([x,y,z],[x-.031-.22*rand()**3,y*1.07,z*1.07],.002+rand()**3*.008,
      i%7?ice:pearl,1.78*sin(Math.PI*t)**.7);
  }
  return <group position={tip} quaternion={roll}>
    {age<.08 && <group scale={scale}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={146*sec}/>
    </group>}
    <group scale={scale}><GlowQuads items={g} nearFade={[.24,.67]}/></group>
  </group>;
}

const orbitSky=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  vec3 c=cosmos(d)*.39;
  float v=dust(d.xy*3.7+d.zy*1.27+2.9);
  c+=vec3(.18,.021,.029)*smoothstep(.38,.86,v)*exp(-abs(d.y-.39*d.x-.05)*4.);
  c+=vec3(.008,.022,.066)*exp(-abs(d.y+.27)*5.);
  gl_FragColor=vec4(c,1.);
}`;

const incoming=vec(-1.07,-.68,2.66);
const target=vec(...atCore);
const forward=target.clone().sub(incoming).normalize();
// 环形网格在局部 XY 面。两次压缩波沿同一条入射轴出发，随摄影机绕行自然产生透视缩短。
const normalTurn=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,0,1),forward));
const shockTurn:V3=[normalTurn.x,normalTurn.y,normalTurn.z];
const coreAxis=target.clone().addScaledVector(forward,-target.dot(forward));

// 首波掠过近景才退开，给破壳留出一段快速扩张的行程。转向后贴着中间一束加速跟入箭群。
function strikeLens(sec:number) {
  const far=1-clamp01((sec-cut)/(contact-cut));
  const u=smoothstep(contact-1.41,rupture+.2,sec);
  const passage=72*far**2.42;
  const t=sec-rupture;
  const shock=t<0 ? 0 : sin(t*61)*exp(-t*8);
  const open=smoothstep(.025,.71,t);
  const dive=smoothstep(.92,2.53,t);
  const pull=smoothstep(.039,.82,t)*(1-smoothstep(1.054,2.01,t));
  const orbit=smoothstep(.03,1.58,t);
  const eye:V3=[
    lerp(-.57+.68*u-.24*open,1.12+1.82*orbit,pull),
    lerp(.25-.29*u-2.19*dive,.26+.14*orbit,pull),
    lerp(6.39+passage-2.81*u+2.19*open-1.94*dive,13.61+1.05*(orbit-.66),pull),
  ];
  const target:V3=[
    (-.55*(1-u)-.15*u*(1-open)-.47*dive)*(1-pull),
    (-.31*(1-u)-.08*u*(1-open)-3.77*dive)*(1-pull)+.023*shock,
    (.09+.29*dive)*(1-pull),
  ];
  const fov=lerp(38.2+10*far-1.9*u+4.35*open+2.2*dive,44,pull)+1.53*shock;
  const roll=.078*(1-u)-.061*open-.134*dive+.065*pull*orbit;
  return {eye,target,fov,roll};
}

// 先打到裂口，再从内侧扯开。高音第一帧就亮，外沿和低频分两拍跟上。
function splitGlows(sec:number):GlowItem[] {
  const t=sec-rupture;
  const hit=sec-contact;
  const list:GlowItem[]=[];
  if (hit<0) return list;
  const rand=mulberry32(73103);
  const source:V3=[atCore[0]*(1-smoothstep(.0,.38,t)),atCore[1]*(1-smoothstep(.0,.38,t)),.93];
  const spark=(w:number,alpha:number,color:Rgb,hot=0)=>{
    if (alpha>.001) list.push({a:source,w,alpha,color,hot});
  };
  const hitFlash=exp(-hit*9);
  spark(.12,.46*(1-smoothstep(0,.26,t))+1.87*hitFlash,ice,.49);
  spark(.39,.76*hitFlash,blue);
  if(t<0) {
    for(let i=0;i<94;i++) {
      const a=rand()*tau;
      const r=.04+hit*(.36+2.61*rand());
      const x=cos(a)*r,y=sin(a)*r;
      list.push({a:[source[0]+x,source[1]+y,.93],b:[source[0]+.89*x,source[1]+.89*y,.93],w:.002+rand()*.004,
        color:i%3?ice:gold,alpha:2.4*(1-smoothstep(.06,.36,hit))});
    }
    return list;
  }
  const flash=exp(-t*6.5), tear=exp(-(((t-.232)/.104)**2));
  spark(.23+.44*t,4.52*flash+.19*tear,pearl,.89);
  spark(.79+.18*t,.68*flash+.07*tear,gold,.34);
  spark(1.62,.08*flash+.032*tear,gold);
  for(const side of [-1,1]){
    list.push({a:source,b:[side*(.98+.38*t),.078*side,1.1],w:.016,color:pearl,
      alpha:1.73*flash+.12*tear,hot:.92});
    list.push({a:source,b:[side*1.64,.13*side,1.1],w:.043,color:gold,alpha:.16*flash+.064*tear});
  }

  // 从裂隙飞出的火星比抛离的壳快，只留一小批闪点。
  for(let i=0;i<376;i++) {
    const a=rand()*tau, rise=rand()-.46;
    const age=t-rand()**2*.224;
    const speed=3.3+rand()**2*11.7;
    const life=.29+rand()*.86;
    const w=.0017+.009*rand()**5;
    const tail=.043+.35*rand()**4;
    if(age<0 || age>life) continue;
    const r=.13+speed*age/(1+age*.38);
    const point=(rho:number):V3=>[rho*cos(a),rho*sin(a),1.06+rise*rho];
    list.push({a:point(r),b:point(r-tail*(1-age/life)),w,alpha:1.89*(1-age/life),
      color:i%5===0?ice:i%3?gold:pearl,hot:.29});
  }
  return list;
}


// 前锋先从日面两侧射出，穿过各自的两个转向点，锁定四组远处的目标；后发的箭从侧面切进同一批航路。
// 把两段速度变化的积分相加。两次变向只占各自附近很短的时间，转向结束后沿目标方向匀速疾飞。
const departures=[
  [-2.36, 3.06,-4.83, 2.19,0], [ 2.53, 3.32, 4.93, 2.87,3],
  [-3.47, 1.43,-4.06,-.67,2], [ 3.73, 1.57, 4.24,-.73,1],
  [-3.92,-.52,-5.32,-2.37,0], [ 3.53,-.77, 5.39,-2.56,3],
  [-2.03,-1.71,-2.85,-3.69,2], [ 2.31,-1.62, 3.16,-3.35,1],
  [-1.24, 2.61,-3.64, 3.73,1], [ 1.37, 2.74, 3.72, 3.58,2],
  [-2.95, .34,-2.25,-2.71,0], [ 2.58,.31,2.39,-2.41,3],
] as const;
const destinations=[-8.7,-3.66,3.44,8.54];
const bankSeconds=.041;
const guidedCount=17280;

function pursuitRoute(i:number,rand:()=>number,beacon=false) {
  const lane=i%departures.length;
  const [ax,ay,bx,by,flock]=departures[lane];
  const primary=beacon && i<departures.length;
  const salvo=i%4;
  const born=primary?.41+.044*salvo:.386+1.752*rand()**.805;
  const pursuit=smoothstep(.78,1.37,born);
  const stage=rand();
  const depth=stage<.59?-5.2+rand()*4.02:stage<.91?-1.24+rand()*2.36:1.15+rand()*1.39;
  const noise=(s:number)=>(rand()-.5)*s;
  const spread=primary?.02:lerp(.39,1.24,pursuit);
  const side=Math.sign(ax);
  const across=(Math.floor(i/departures.length)%5-2)*1.45;
  const group=Math.min(3,Math.floor((across+3.55)/1.79));
  const family=born<1.02||i%5===0?flock:group;
  const chase=destinations[family]+(i%7===0?-Math.sign(destinations[family])*3.1:0);
  const gate=lerp(bx,across,pursuit)+noise(spread)+.37*sin(2.81*born+lane)*pursuit;
  const cross=gate>0?1:gate<0?-1:side;
  const turn=vec(lerp(ax,gate+cross*(1.68+noise(.58)),pursuit)+noise(spread*.55),
    lerp(ay,2.25+.43*salvo,pursuit)+noise(spread*.56),depth*.66);
  const lock=vec(gate,lerp(by,.47+.21*salvo,pursuit)+noise(spread*.65),depth);
  const goal=vec(chase+noise(.71),-14+noise(1.28),depth+noise(.97));
  const launch=vec(turn.x,turn.y,.21*depth).normalize().multiplyScalar(.49+rand()*.41);
  const first=lerp(.195,.137,pursuit)+noise(.046);
  const second=first+lerp(.166,.113,pursuit)+noise(.036);
  const speed=lerp(14.6,19.8,pursuit)+noise(4.2);
  const outward=turn.clone().sub(launch).multiplyScalar(1/first);
  const peel=lock.clone().sub(turn).multiplyScalar(1/(second-first));
  const strike=goal.clone().sub(lock).normalize().multiplyScalar(speed);
  const width=(primary?.032:beacon?.0087+.0121*rand()**3:.0021+.0038*rand()**4)*(1+.21*depth/5);
  const span=(primary?.184:beacon?.069+rand()*.067:.032+rand()**2*.058);
  const light=primary?2.24:beacon?.74+.53*rand():.32+.47*rand();
  return {launch,born,outward,first,peel,second,strike,width,span,light,family,primary};
}

type Pursuit=ReturnType<typeof pursuitRoute>;

function pursuitPoint(route:Pursuit,t:number) {
  const bank=(time:number)=>{
    const s=t-time;
    return s<=-bankSeconds?0:s>=bankSeconds?s:(s+bankSeconds)**2/(4*bankSeconds);
  };
  const a=bank(route.first),b=bank(route.second);
  return route.launch.clone().addScaledVector(route.outward,t-a)
    .addScaledVector(route.peel,a-b).addScaledVector(route.strike,b);
}

const leaders=(()=>{
  const rand=mulberry32(66249);
  return Array.from({length:610},(_,i)=>pursuitRoute(i,rand,true));
})();

// 较近的箭用折线串出实际走过的路径。发光箭尖始终贴着运动切线，两次改向时会有很短的侧向亮点。
function falling(sec:number):GlowItem[] {
  const age=sec-rupture;
  const items:GlowItem[]=[];
  if(age<.386) return items;
  for(const [i,q] of leaders.entries()) {
    const t=age-q.born;
    if(t<.018 || t>1.27) continue;
    const point=pursuitPoint(q,t);
    if(point.y< -12.5) continue;
    const p:V3=point.toArray();
    const direction=point.clone().sub(pursuitPoint(q,t-.006)).normalize();
    const wing=vec(-direction.y,direction.x,0).normalize();
    const turn=1-smoothstep(.0,.051,Math.min(abs(t-q.first),abs(t-q.second)));
    const power=smoothstep(.017,.102,t)*(1-smoothstep(1.09,1.27,t));
    const strength=q.light*power;
    const tone=i%13===0?ice:q.family===1?pearl:gold;
    const w=q.width;
    items.push({a:p,w:w*(2.41+1.3*turn),alpha:strength*(.22+.17*turn),color:tone},
      {a:p,w:w*1.28,alpha:strength*2.48,color:pearl,hot:.88});
    if(q.primary || i%3===0){
      for(const s of [-1,1]) {
        const tip=point.clone().addScaledVector(direction,-7.8*w).addScaledVector(wing,s*w*2.4);
        items.push({a:p,b:tip.toArray(),w:w*.73,color:tone,alpha:strength*1.18});
      }
    }
    let last=p;
    const segments=q.primary?14:7;
    for(let j=1;j<=segments;j++){
      const f=j/segments;
      const next:V3=pursuitPoint(q,Math.max(0,t-q.span*f)).toArray();
      items.push({a:last,b:next,w:w*(1.15-.72*f),alpha:strength*(1.11-f),color:tone,hot:.38*(1-f)});
      last=next;
    }
  }
  return items;
}

function Strike({sec}:{sec:number}) {
  const t=sec-rupture;
  const u=clamp01((sec-cut)/(contact-cut));
  const lens=strikeLens(sec);
  const chase=incoming.clone().setY(-.318).setZ(lens.eye[2]-3.12);
  const approach=smoothstep(contact-.79,contact-.05,sec);
  const tip=chase.lerp(incoming,approach).lerp(target,pow(u,4.22))
    .addScaledVector(forward,Math.max(0,sec-contact)*2.77);
  const dir=target.clone().sub(tip).normalize().lerp(forward,.23+.77*approach).normalize();
  const rain=falling(sec);
  const glows=splitGlows(sec);
  return <>
    <Lens {...lens}/>
    {sec<contact && <Transit sec={sec} eye={lens.eye}/>}
    <Sky sec={sec} fragment={orbitSky}/>
    <LivingMoon sec={sec}/>
    {t>0 && t<1.78 && <Supernova age={t} turn={shockTurn} center={target.clone().lerp(coreAxis,smoothstep(.0,.145,t)).toArray()}/>}
    {t>.015 && <Ejecta age={t}/>}
    {t<0 && <Comet sec={sec} tip={tip} dir={dir} scale={lerp(.74,.17,pow(u,3.1))}/>}
    <GlowQuads items={glows} nearFade={[.28,.68]}/>
    {t>.34 && <Cascade sec={sec}/>}
    <GlowQuads items={rain} nearFade={[.27,.81]}/>
    <ShockDistortion drawsScene={false} sec={sec} shocks={[
      {at:threeToScene(target),sec:contact,radius:.71,strength:.86,ringSec:.25,rim:.18,blur:.021},
      {at:threeToScene(target),sec:rupture,radius:3.16,strength:.83,ringSec:.28,sphereFrac:.032,ringFrac:.023,
        rim:.032,rimColor:pearl,blur:.038,blurSec:.073},
      {at:[0,0,0],sec:rupture+.175,radius:4.56,strength:.72,ringSec:.36,sphereFrac:.035,ringFrac:.025,
        rim:.026,rimColor:gold,blur:.021},
    ]}/>
  </>;
}

export function EclipseSequence({sec}:{sec:number}) {
  const t=sec-rupture;
  const bloom=.36+(t>=0?.22*exp(-t*12)-.216*smoothstep(.01,.129,t)*(1-smoothstep(.47,.83,t)):0);
  return <Stage strength={bloom*(.41+.59*smoothstep(.84,1.25,sec))} exposure={.81+.19*smoothstep(.84,1.27,sec)}>
    <hemisphereLight args={['#ddf6ff','#fea684',1.63]}/>
    <directionalLight color="#c4f7ff" position={[-2,3,1]} intensity={2.35}/>
    {sec<cut?<Ascent sec={sec} comet={props=><Comet {...props} sec={sec}/>} eclipse={<LivingMoon sec={sec}/>}/>:<Strike sec={sec}/>}
  </Stage>;
}

// 同一条追踪路径上取九个样点，尾部会真正绕过转向点。箭头经过太阳前方时局部降光，避免几束重叠盖住日面。
function Cascade({sec}:{sec:number}) {
  const geo=useMemo(()=>{
    const rand=mulberry32(93741);
    const base=new T.PlaneGeometry(1,1,1,8);
    const g=new T.InstancedBufferGeometry();
    g.setIndex(base.index);
    for (const [k,v] of Object.entries(base.attributes)) g.setAttribute(k,v);
    const launch:number[]=[],outward:number[]=[],peel:number[]=[],strike:number[]=[],style:number[]=[];
    for(let i=0;i<guidedCount;i++){
      const q=pursuitRoute(i,rand);
      launch.push(q.launch.x,q.launch.y,q.launch.z,q.born);
      outward.push(q.outward.x,q.outward.y,q.outward.z,q.first);
      peel.push(q.peel.x,q.peel.y,q.peel.z,q.second);
      strike.push(q.strike.x,q.strike.y,q.strike.z,q.span);
      style.push(q.width,q.light,rand(),q.family);
    }
    for(const [name,arr] of Object.entries({launch,outward,peel,strike,style})){
      g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(arr),4));
    }
    g.instanceCount=guidedCount;
    return g;
  },[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <mesh geometry={geo} frustumCulled={false}>
    <shaderMaterial uniforms={{age:{value:sec-rupture},bank:{value:bankSeconds}}} transparent blending={T.AdditiveBlending}
      depthWrite={false} side={T.DoubleSide} forceSinglePass
      vertexShader={`
        attribute vec4 launch,outward,peel,strike,style;
        uniform float age,bank;
        varying vec4 tint;
        varying vec2 coord;
        float distanceAfter(float s) {
          if(s<=-bank) return 0.;
          if(s>=bank) return s;
          return (s+bank)*(s+bank)/(4.*bank);
        }
        void main(){
          float life=age-launch.w;
          if(life<.021 || life>1.37) { gl_Position=vec4(2.,2.,2.,1.); return; }
          float t=max(0.,life-uv.y*strike.w);
          float a=distanceAfter(t-outward.w);
          float b=distanceAfter(t-peel.w);
          vec3 d0=peel.xyz-outward.xyz;
          vec3 d1=strike.xyz-peel.xyz;
          vec3 path=launch.xyz+outward.xyz*t+a*d0+b*d1;
          vec3 velocity=outward.xyz+d0*clamp(.5+(t-outward.w)/(2.*bank),0.,1.)
            +d1*clamp(.5+(t-peel.w)/(2.*bank),0.,1.);
          vec3 pos=(modelViewMatrix*vec4(path,1.)).xyz;
          vec3 along=mat3(modelViewMatrix)*velocity;
          vec2 axis=pos.xy*along.z-along.xy*pos.z;
          vec2 side=vec2(-axis.y,axis.x)/max(.0001,length(axis));
          float w=max(style.x,-pos.z*.00117);
          coord=vec2(uv.x*2.-1.,uv.y);
          float taper=1.-.58*uv.y;
          pos.xy+=side*coord.x*w*taper;
          vec3 sun=(modelViewMatrix*vec4(0.,0.,-1.16,1.)).xyz;
          vec2 gap=pos.xy*(-sun.z)/max(.1,-pos.z)-sun.xy;
          float clear=smoothstep(.51,1.43,max(abs(gap.x),abs(gap.y)));
          float spread=smoothstep(.015,.17,t);
          float alpha=spread*smoothstep(.36,1.3,-pos.z)*style.x/w;
          alpha*=mix(.13,1.,clear)*(1.-smoothstep(1.13,1.36,life));
          float lateral=.29+.21*style.z+.062*style.w;
          vec3 gold=vec3(2.32,2.3*lateral,.087+.21*style.z);
          float gain=mix(.49,.71,smoothstep(.81,1.63,age));
          tint=vec4(gold,alpha*gain*style.y);
          gl_Position=projectionMatrix*vec4(pos,1.);
        }`}
      fragmentShader={`
        varying vec4 tint;
        varying vec2 coord;
        void main(){
          float u=clamp(coord.y,0.,1.);
          float thin=exp(-5.6*coord.x*coord.x);
          float head=exp(-u*39.);
          float line=thin*(1.-u)*(1.-.35*u);
          gl_FragColor=vec4(tint.rgb+vec3(2.1,2.1,1.06)*head,line*tint.a*(1.+head));
        }`}/>
  </mesh>;
}

function Transit({sec,eye}:{sec:number;eye:V3}) {
  const rand=mulberry32(6317);
  const g:GlowItem[]=[];
  const k=smoothstep(cut-.04,cut+.38,sec)*(1-smoothstep(contact-.32,contact,sec));
  const u=clamp01((sec-cut)/(contact-cut));
  for(let i=0;i<520;i++){
    const a=rand()*tau;
    const f=mod(rand()+(1+rand())*(u+1.85*u*u),1);
    const r=.18+f*f*3.8;
    const l=(.08+rand()**2*.9)*(1+.93*u);
    const p=(s:number):V3=>[eye[0]+s*cos(a),eye[1]+s*sin(a),eye[2]-3.13];
    const alpha=k*sin(f*Math.PI)**2*(.19+rand()**3*.71);
    g.push({a:p(r),b:p(r+l),alpha,w:.0017+rand()**3*.005,color:i%5?ice:pearl});
  }
  return <GlowQuads items={g} nearFade={[.25,.61]}/>;
}

// 壳层下方的中块按簇生成，同簇小方块相对位置固定。离开喷口后保留直线速度与自转。
// 细小岩屑有不同的速度和失光时间，靠火面的亮边随自转而变。
function rockCloud() {
  const rand=mulberry32(402239);
  const birth:number[]=[], velocity:number[]=[], chip:number[]=[], mineral:number[]=[];
  const groups=226;
  for(let i=0;i<groups+4520;i++){
    const slab=i<groups;
    const a=rand()*tau;
    const h=(rand()-.5)*(slab?1.74:1.98);
    const r=Math.sqrt(1-h*h);
    const normal=vec(r*cos(a),r*sin(a),h);
    const origin=normal.clone().multiplyScalar((.54+.091*rand())/Math.max(abs(normal.x),abs(normal.y),abs(normal.z)));
    const radius=slab?.032+.037*rand():.004+.019*rand()**2.9;
    const release=.017+.18*rand()**1.87+.047*(1-h)+(slab?.043:0);
    const amount=slab?.94-.42*(radius-.032)/.037:.9+.58*rand();
    const speed=amount*(3.15+5.44*rand());
    const v=normal.clone().add(vec(.45*rand()-.225,.45*rand()-.225,.47*rand()-.235)).normalize().multiplyScalar(speed);
    const axis=rand();
    const angular=(rand()>.5?1:-1)*(slab?2.24+6.62*rand():6.9+rand()*13.11);
    const char=rand();
    const add=(x:number,y:number,z:number)=>{
      birth.push(origin.x,origin.y,origin.z,release);
      velocity.push(v.x,v.y,v.z,angular);
      chip.push(x*radius,y*radius,z*radius,radius);
      mineral.push(axis,char,rand(),slab?1:0);
    };
    add(0,0,0);
    if(!slab) continue;
    for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++) for (let l=-1;l<=1;l++) {
      const d=abs(j)+abs(k)+abs(l);
      if(!d || d===3 || (d===2 && rand()>.42)) continue;
      if(d===1 && rand()>.92) continue;
      add(j,k,l);
    }
  }
  const base=new T.BoxGeometry();
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(base.index);
  for(const [k,v] of Object.entries(base.attributes)) geo.setAttribute(k,v);
  for(const [name,values] of [['birth',birth],['velocity',velocity],['chip',chip],['mineral',mineral]] as const){
    geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
  }
  geo.instanceCount=birth.length/4;
  return geo;
}

function Ejecta({age}:{age:number}) {
  const geometry=useMemo(rockCloud,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
    <shaderMaterial uniforms={{age:{value:age}}} vertexShader={`
      attribute vec4 birth,velocity,chip,mineral;
      uniform float age;
      varying vec3 colorRock;
      varying vec2 tile;
      vec3 tumble(vec3 p,vec3 axis,float s,float c){
        return p*c+cross(axis,p)*s+axis*dot(p,axis)*(1.-c);
      }
      void main(){
        float seed=mineral.x;
        float t=max(0.,age-birth.w);
        float average=mineral.w;
        float rapid=1.-exp(-t*14.);
        vec3 pivot=birth.xyz+velocity.xyz*(.91*t+.106*rapid);
        vec3 axis=normalize(vec3(sin(seed*47.),cos(seed*29.+.33),sin(seed*76.+2.3)));
        float theta=seed*18.+velocity.w*t;
        float s=sin(theta),c=cos(theta);
        vec3 n=tumble(normal,axis,s,c);
        float depth=-(modelViewMatrix*vec4(pivot,1.)).z;
        float erosion=smoothstep(.972+seed*.48,1.49+seed*.38,t);
        float show=smoothstep(.0,.016,t)*(1.-erosion)*smoothstep(.52,1.68,depth);
        vec3 offset=tumble(chip.xyz+position*chip.w,axis,s,c);
        vec3 p=pivot+offset*show;
        float front=max(0.,dot(n,-normalize(pivot)));
        float glint=pow(max(0.,dot(n,normalize(vec3(-.53,.31,.81)))),3.);
        float rough=.64+.36*mineral.z;
        float temp=(1.-smoothstep(.13,1.62,t))*(.26+.74*mineral.y);
        vec3 carbon=vec3(.021,.006,.009)*rough+vec3(.026,.037,.068)*glint;
        vec3 ember=mix(vec3(.78,.047,.003),vec3(2.54,.72,.056),mineral.y*mineral.y);
        float slag=(1.-average)*.28+average*.045;
        colorRock=carbon+ember*rough*temp*(slag+front+.13*glint);
        tile=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`} fragmentShader={`
        varying vec3 colorRock;
        varying vec2 tile;
        void main(){
          vec2 edge=min(tile,1.-tile);
          float ring=smoothstep(.0,.12,min(edge.x,edge.y));
          gl_FragColor=vec4(colorRock*(.73+.27*ring),1.);
        }`}/>
  </mesh>;
}
