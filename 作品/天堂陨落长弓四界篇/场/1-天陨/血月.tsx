// 三维坐标沿用星幕。月心在原点，面向 +Z，半边长为 0.82。秒数以「击穿血月」段头为零。
// 母体先沿立方体表面分区，每块的外壳、筋脉、骨刺共用自转中心。主裂缝跑完后才甩开整块，再剥落细屑。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { threeToScene, type V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Arrow, ARROW, heavenLength } from './星冠箭.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { moonInk } from './月爆反色.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { CelestialField } from './天空星图.tsx';
import { Stage, Lens, space } from './星幕.tsx';
import { Eclipse, StarCut } from './全食.tsx';
import { Ascent, launchShare } from './穿云.tsx';
import { escapeAge, groundScale, launchScale, orbitAt } from './轨道.ts';
import { moonSide, satellite, satelliteTilt,
  spaceCut as cut, rupture, contact, halfSide, spacing, viewTilt, target,
  shockTurn, coreAxis, strikeLens } from './天体.ts';
import { StarShower } from './散星.tsx';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import tendon from 'asset:贴图/天陨/fibrous_flesh';
import { Supernova, burstUniforms, burstLight, impactGlows, addEarlyChips, earlyChipCount } from './星爆.tsx';

const tau = Math.PI * 2;
const { sin, cos, abs, pow, exp } = Math;
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const pearl: Rgb = [1, .94, .74];
const ice: Rgb = [.20, .91, 1];
const blue: Rgb = [.055, .29, 1];
const gold: Rgb = [1, .37, .055];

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
  // 前两项为软壁内收向量，后两项为凹处遮蔽和褶脊湿润权重。
  const relief: number[] = [];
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
    rotation = identity, bend = 0, phase = 0, layer = 0, closeX = 0, closeY = 0, shade = 0, wet = 0) {
    rest.push(p.x,p.y,p.z,rand());
    size.push(...dims);
    spin.push(rotation.x,rotation.y,rotation.z,rotation.w);
    group.push(part.pivot.x,part.pivot.y,part.pivot.z,part.seed);
    tissue.push(...tone,pulse);
    motion.push(part.seam,bend,phase);
    strata.push(layer,0,part.fork);
    relief.push(closeX,closeY,shade,wet);
    owners.push(part.id);
    volume[part.id]=(volume[part.id]??0)+dims[0]*dims[1]*dims[2];
  }

  // 六面共用原来的壳格。先算各列的实际表面，洞壁、内壳退让和筋脉都按这一张高度表取位。
  const step = spacing;
  const unit: V3 = [step,step,step];
  const grain = mulberry32(736025);
  const atFace = (side: number, u: number, v: number, h: number) => {
    const n = side<3 ? h : -h;
    return side%3===0 ? vec(u,v,n) : side%3===1 ? vec(n,v,u) : vec(u,n,v);
  };
  const index = (u: number,v: number) => (u+30)*61+v+30;
  function faceCell(x: number,y: number,z: number) {
    const r = Math.max(abs(x),abs(y),abs(z));
    const axis = r===abs(z) ? 0 : r===abs(x) ? 1 : 2;
    const sign = axis===0 ? z : axis===1 ? x : y;
    return { side: axis+(sign<0 ? 3 : 0), u: axis===1 ? z : x, v: axis===2 ? z : y, r };
  }

  // 次口成群偏在同一条生长带，正面左下的破口不围成闭环。尺寸和深度用壳格数。
  const vents = [
    [[-18,11,3.9,5.7,-.34],[-13,7,1.8,3.2,.18],[-20,4,2.2,2.4,.53],
      [12,18,3.8,2.9,.29],[18,16,2.1,2.7,-.21],[19,-8,3.3,5.1,.41],
      [15,-15,1.8,2.9,-.32],[10,-18,2.5,2.1,.14],[-16,-19,2.8,1.8,.72]],
    [[10,12,4.1,3.7,-.4],[14,17,2,2.3,.6],[-12,-4,2.3,4.3,.41],[21,-15,3,2.5,-.31]],
    [[-18,8,3.1,3.8,.42],[8,18,4.3,2.8,.11],[13,14,2.4,1.4,.31]],
  ];
  const ridge = (d: number,w: number) => 1-smoothstep(0,w,abs(d));
  function profile(side: number, u: number,v: number) {
    const p = atFace(side,u,v,30).multiplyScalar(step);
    const grade = folds(p.x,p.y,p.z);
    const border = 1-smoothstep(25,29,Math.max(abs(u),abs(v)));
    const growth = .55*grade+.29*sin(.39*u+.13*v+side*2)+.16*cos(.23*v-.19*u+side);
    let height = 30.34+1.74*grade+.47*growth;
    let shade = 0, wet = 0, ember = 0, closeX = 0, closeY = 0;

    if (side===0 && abs(u)<22 && abs(v)<25) {
      // 断开的外唇、内壁回折、深腔。左下的沟槽与主腔相通，右上抬高形成逆光可读的台阶。
      const x = (u-.34*v-1.06*sin(.31*v+.3)+.51*cos(.57*v))/9.25;
      const y = (v-.73+.68*sin(.47*u+.16*v))/14.2;
      const bank = smoothstep(-.48,.62,.93*x+.55*y);
      const cleft = Math.hypot((x+.69)*1.55,(y+.48)*2.26)+.33;
      const radius = Math.min(Math.hypot(x*(1+.096*sin(.54*v)),y),cleft)+grade*.095;
      const skirt = ridge(radius-1.063,.25)*(.17+.83*bank);
      const fold = ridge(radius-.746-.041*cos(.42*u+.22*v),.14)*(.54+.40*sin(.44*v+.16*u));
      const lip = ridge(radius-.494+.06*sin(.49*v),.12)*(.46+.35*cos(.31*u-.53*v));
      const pocket = 1-smoothstep(.22,1.01,radius);
      const channel = smoothstep(.09,.54,-x-y)*(1-smoothstep(.09,.39,abs(.62*x-y)));
      const bankDepth = 7.3*pocket+3.9*(1-smoothstep(.31,.58,radius));
      height += 4.2*skirt+2.77*fold+1.81*lip-bankDepth-2.1*channel*ridge(radius-.86,.51);
      // 只保留接触面的那束组织。深腔从命中点左后方继续下切，微光藏在下切处，不画发光瞳孔。
      const seat = Math.hypot((u+.85*v)/2.18,v/3.24);
      height = Math.max(height,25.33-7.5*smoothstep(.18,1.3,seat));
      if(u===0 && v===0) height = 25;
      const recess = Math.hypot((u+2.8-.29*v)/2.3,(v-1.8)/2.75);
      ember = .44*(1-smoothstep(.12,1.04,recess))+.065*lip;
      shade = .87*pocket+.11*ridge(radius-.87,.14);
      wet = Math.max(skirt,fold,lip,.23*pocket);
      const close = -.34*step*ridge(radius-.82,.55)*smoothstep(.22,.55,radius);
      closeX = close*(x-.17*y);
      closeY = close*y*.74;
    }
    for(const [cx,cy,rx,ry,slant] of vents[side]??[]) {
      const dx = u-cx-slant*(v-cy), dy = v-cy;
      if(abs(dx)>rx*1.6 || abs(dy)>ry*1.6) continue;
      const d = Math.hypot(dx/rx,dy/ry)+.17*grade;
      const bowl = 1-smoothstep(.26,.96,d);
      const rim = ridge(d-1.04,.39)*(.63+.37*sin(.81*dx+.46*dy));
      height += 1.98*rim-(1.85+.7*ry)*bowl;
      shade = Math.max(shade,.86*bowl);
      wet = Math.max(wet,rim);
      ember = Math.max(ember,.064*bowl*ridge(d-.24,.21));
    }
    const top = Math.floor(30+(height-30)*border);
    const pores = .006+.31*smoothstep(-.16,.61,growth);
    const narrow = side!==0 || Math.hypot(u,v)>6;
    const pore = narrow && border>.6 && wet<.52 && shade<.5 && grain()<pores;
    return { top, grade, shade, wet, ember, closeX, closeY, pore };
  }
  const surfaces = Array.from({length:6},(_,side)=>Array.from({length:61*61},(_,i)=>
    profile(side,Math.floor(i/61)-30,i%61-30)));
  const layerAt = (side:number,u:number,v:number) => surfaces[side][index(u,v)];

  // 星爆.tsx 的右侧三处喷口刚好切过次口和表皮孔。抬起这一侧的内唇，保留原来的主裂缝格。
  for(const [x,y,z] of [[16,11,30],[30,14,8],[16,-15,30]]) {
    const hit = faceCell(x,y,z);
    const s = layerAt(hit.side,hit.u,hit.v);
    s.top = Math.max(s.top,hit.r+Number(s.pore));
  }

  // 把一格表皮切成四段厚唇和一片内底。孔径、偏心与隆起量随簇变化，小孔不会透出背后的方日。
  function poreAt(side:number,u:number,v:number,h:number,part:ReturnType<typeof plate>,tone:Rgb) {
    const halfWidth = .084+.213*grain(), halfHeight = .097+.21*grain();
    const centerX = (grain()-.5)*.24, centerY = (grain()-.5)*.24;
    const x = centerX-halfWidth, y = centerY-halfHeight;
    const right = centerX+halfWidth, top = centerY+halfHeight;
    function pad(a:number,b:number,w:number,d:number,depth:number,inner=false) {
      const p = atFace(side,u+a+w*.5,v+b+d*.5,h-.51+depth*.5).multiplyScalar(step);
      const dims = atFace(side,w+.008,d+.008,depth).multiplyScalar(step);
      const toneScale = inner ? .14 : .79+.34*grain();
      tile(p,[abs(dims.x),abs(dims.y),abs(dims.z)],
        [tone[0]*toneScale,tone[1]*toneScale,tone[2]*toneScale],0,part,identity,0,0,.06,
        0,0,inner ? .96 : .13,inner ? .24 : .74);
    }
    pad(-.5,-.5,x+.5,1,.92+.46*grain());
    pad(right,-.5,.5-right,1,.78+.37*grain());
    pad(x,-.5,right-x,y+.5,.74+.49*grain());
    pad(x,top,right-x,.5-top,.86+.37*grain());
    pad(x,y,right-x,top-y,.13+.31*grain(),true);
  }

  const impactScale = 1+.007*sin(contact*7.38);
  for (let side=0;side<6;side++) for(let u=-30;u<=30;u++) for(let v=-30;v<=30;v++) {
    const s = layerAt(side,u,v);
    // 邻列下降处保留整个侧壁，孔缘不会只挂一层表皮。外围接回立方体的三条棱。
    let floor = s.top-1;
    if(abs(u)<30 && abs(v)<30) {
      floor = Math.min(floor,layerAt(side,u-1,v).top-1,layerAt(side,u+1,v).top-1,
        layerAt(side,u,v-1).top-1,layerAt(side,u,v+1).top-1);
    }
    for(let h=s.top;h>=floor;h--) {
      const grid = atFace(side,u,v,h);
      if(faceCell(grid.x,grid.y,grid.z).side!==side) continue;
      const p = grid.multiplyScalar(step);
      const part = plate(p);
      const depth = s.top-h;
      const lobe = .48+.38*s.grade+.11*cos(4*p.x-6*p.y+3*p.z)+.16*(rand()-.5);
      const shade = Math.min(.98,s.shade+.13*depth);
      const value = (.072+.36*lobe*lobe+.048*s.wet)*(1-.41*part.seam)*(1-.78*shade);
      const tone:Rgb = [value,.002+.033*value,.005+.093*value];
      if(s.pore && !depth) {
        poreAt(side,u,v,h,part,tone);
        continue;
      }
      const targetCell = side===0 && u===0 && v===0 && !depth;
      const dims:V3 = targetCell ? [step,step,step*impactScale] : unit;
      tile(p,dims,tone,depth || targetCell ? 0 : s.ember,part,identity,0,0,.035+.11*Math.min(1,depth),
        s.closeX,s.closeY,shade,s.wet);
    }
  }

  function segment(a:T.Vector3, b:T.Vector3, w:number, shade:Rgb, pulse:number,
    part=plate(a), bend=0, phase=0, thickness=w) {
    const delta=b.clone().sub(a);
    const rot=new T.Quaternion().setFromUnitVectors(axis,delta.clone().normalize());
    tile(a.clone().lerp(b,.5),[w,delta.length()+.31*w,thickness],shade,pulse,part,rot,bend,phase,0,0,0,.07,.48);
  }

  // 细支沿生长带扎进表皮，只有断续的内层有余光。基部粗，远端按不同节律回卷。
  const limbs = [
    [ .11,.86, 1], [ .56,.63,-1], [ .94,.49, 1], [1.47,.37,-1],
    [1.96,.53, 1], [2.49,.75,-1], [3.04,.90, 1], [3.55,.60,-1],
    [4.06,.55, 1], [4.73,.40,-1], [5.23,.51,-1], [5.79,.81, 1],
  ];
  for (const [a,len,side] of limbs) {
    const phase = grain()*tau;
    function vessel(t:number, offset=0) {
      const angle = a+.126*sin(t*6+a*3)+.069*sin(16*t-a*4)+.017*cos(36*t)+offset;
      const theta = lerp(.42+.18*abs(sin(a))+.046*sin(phase),1.37,t);
      const n = vec(sin(theta)*cos(angle),sin(theta)*sin(angle),cos(theta));
      const face = n.multiplyScalar(30/Math.max(abs(n.x),abs(n.y),abs(n.z)));
      const hit = faceCell(Math.round(face.x),Math.round(face.y),Math.round(face.z));
      const surface = layerAt(hit.side,hit.u,hit.v);
      return face.multiplyScalar((surface.top+.28+.27*cos(t*14+phase))*step/30);
    }
    function vein(start:number, range:number, offset:number, wide:number, count:number) {
      let p=vessel(start);
      for (let i=1;i<=count;i++) {
        const t=i/count;
        const next=vessel(start+range*t,offset*(t+.054*sin(17*t)));
        const part=plate(p);
        const width=wide*(1-.74*t)*(.97+.21*sin(i*1.46+phase));
        const light=smoothstep(.23,.91,sin(i*.73+phase));
        segment(p,next,width,[.105,.005,.015],0,part);
        if (light>.12) {
          const recess = 1+width*.44;
          segment(p.clone().multiplyScalar(recess),next.clone().multiplyScalar(recess),
            width*.29,[.19,.009,.021],.082*light,part);
        }
        p=next;
      }
    }
    vein(0,1,0,.026+.041*len,37);
    const branches=2+Math.floor(4*grain());
    for(let i=0;i<branches;i++) vein(.067+.71*grain(),.11+.17*grain(),(i%2?1:-1)*(.11+.18*grain()),.017+.012*grain(),14);

    const radial=vec(cos(a),sin(a),0), tangent=vec(-sin(a),cos(a),0);
    const edge=halfSide/Math.max(abs(cos(a)),abs(sin(a)));
    const curl=.62+.61*grain(), dip=.12*sin(phase);
    const path=new T.CatmullRomCurve3([
      [.81,0,.36], [.99,-.075,.20], [1+len*.32,.10*len,.10+dip],
      [1+len*.57,.36*len*curl,.20*sin(3*a)+dip], [1+len*.78,.15*len,.36*cos(2*a)],
      [1+len*.77,-.14*len*curl,.28*sin(a)], [1+len*.62,-.22*len*curl,.25*sin(a)+.09-dip],
    ].map(([r,s,z])=>radial.clone().multiplyScalar(r+edge-1).addScaledVector(tangent,s*side).setZ(z)));
    const root=plate(path.getPoint(0));
    const seg={...root,seam:0};
    const baseWidth=.105+len*.09;
    // 入壳处被组织半裹住。褶脊按切向弯成弧，根部和末端分别埋入管鞘。
    for(let j=0;j<5;j++) {
      const start=.101+j*.031;
      const normal=path.getTangent(start);
      const across=vec(-normal.y,normal.x,0).normalize();
      const back=vec(0,0,0).crossVectors(normal,across);
      const angle=phase+j*1.7;
      const span=1.9+1.61*grain();
      const radius=baseWidth*(.86-.065*j);
      function pleat(f:number) {
        const theta=angle+span*f;
        const r=radius*(.48+.56*sin(f*Math.PI));
        return path.getPoint(start+.024*sin(f*3.1+angle)).addScaledVector(across,r*cos(theta))
          .addScaledVector(back,r*sin(theta));
      }
      for(let k=0;k<8;k++) segment(pleat(k/8),pleat((k+1)/8),.53*radius,
        [.136,.007,.016],0,seg,start*start*len,phase,.41*radius);
    }
    const count=31;
    for (let i=0;i<count;i++) {
      const t=i/count;
      const p=path.getPoint(t), q=path.getPoint((i+1)/count);
      const bend=t*t*len;
      const w=baseWidth*pow(1-t,.82)*(.92+.13*cos(i*1.65))+.003;
      const offset=vec(0,0,w*.405);
      segment(p,q,w,[.115+.045*cos(i*1.65),.005,.011],0,seg,bend,phase,w*.93);
      if(sin(phase+i*.89)>-.47) segment(p.clone().add(offset),q.clone().add(offset),
        w*.24,[.17,.006,.015],.059,seg,bend,phase);
      if (i>5 && i<28 && grain()<.24) {
        const d=path.getTangent(t);
        const blade=vec(-d.y,d.x,.29).normalize().multiplyScalar((i%2?1:-1)*side);
        const joint=p.clone().addScaledVector(blade,w*.77).addScaledVector(d,-w*.34);
        const tooth=joint.clone().addScaledVector(blade,w*.21).addScaledVector(d,-w*.52);
        segment(p,joint,w*.37,[.18,.013,.021],0,seg,bend,phase);
        segment(joint,tooth,w*.19,[.235,.032,.026],0,seg,bend,phase);
      }
      if (i===9 || (i===18 && len>.55)) {
        const direction=i===9 ? 1 : -1;
        let u=p;
        for (let j=1;j<=12;j++) {
          const f=j/12;
          const v=p.clone().addScaledVector(radial,len*.33*f)
            .addScaledVector(tangent,direction*side*len*(.35*f+.058*sin(5*f))).setZ(p.z-.23*f);
          segment(u,v,w*.35*(1.07-f),[.15,.007,.021],.016,seg,bend+.17*f,phase);
          u=v;
        }
      }
    }
  }

  // 内部双倍格的砖按足迹内最低的表皮退让。翻转后仍保有原来的质量差、冷壳和不规则内壁。
  const brick:V3=[step*2,step*2,step*2];
  for(let i=-30;i<30;i+=2) for(let j=-30;j<30;j+=2) for(let k=-30;k<30;k+=2){
    const grid=vec(i+.5,j+.5,k+.5);
    const hit=faceCell(grid.x,grid.y,grid.z);
    if(hit.r<13 || hit.r>29) continue;
    const u=Math.floor(hit.u), v=Math.floor(hit.v);
    const roof=Math.min(layerAt(hit.side,u,v).top,layerAt(hit.side,u+1,v).top,
      layerAt(hit.side,u,v+1).top,layerAt(hit.side,u+1,v+1).top);
    const depth=(roof-hit.r)*step;
    if(depth<1.49*step) continue;
    const p=grid.multiplyScalar(step);
    const {x,y,z}=p;
    const part=plate(p);
    const grade=folds(x,y,z);
    const thickness=.206+.094*part.seed+.044*grade+.023*sin(x*24+y*12+z*21);
    if(depth>thickness) continue;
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
    ['plate',group,4],['tissue',tissue,4],['motion',motion,3],['strata',strata,3],['relief',relief,4],
  ] as const) geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(arr),n));
  geo.instanceCount=rest.length/4;
  return geo;
}


const crustVertex = /* glsl */ `
attribute vec4 rest, orientation, plate, tissue, relief;
attribute vec3 extent, motion, strata;
uniform float sec, age;
varying vec3 lit, tissuePoint;
varying vec4 moisture;
varying vec2 tileUV;
varying float variant, thermal;
${burstLight}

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
  r.xy+=relief.xy*pulse*(1.-smoothstep(-.06,.10,age));
  r*=1.+.007*sin(sec*7.38)-.023*pre;
  vec3 p=pivot+turn(rotation,r+local-pivot);
  p+=outDir*(flight+.091*opening);
  p+=vec3(sin(bond*123.),cos(bond*81.),sin(bond*43.))*1.69*scatter;
  n=turn(rotation,n);
  vec3 radial=turn(rotation,normalize(r));
  // 只有斜后方的日冕越过棱线，正面受散射光和孔内生物光照亮。
  vec3 key=normalize(vec3(-.56,.72,.22));
  vec3 face=normalize(.38*radial+.82*n);
  float front=max(0.,dot(face,key));
  vec3 viewDir=normalize(-(modelViewMatrix*vec4(p,1.)).xyz);
  vec3 eyeNormal=normalize(normalMatrix*n);
  float grazing=pow(1.-clamp(dot(eyeNormal,viewDir),0.,1.),3.);
  vec3 halfVec=normalize(normalMatrix*key+viewDir);
  float spec=pow(max(0.,dot(normalize(normalMatrix*face),halfVec)),15.);
  float wrap=smoothstep(-.36,.92,dot(radial,key));
  float thickness=1.-relief.z;
  float highlight=(.05+.95*wrap)*(.12+.88*thickness);
  float heat=tissue.w*(.29+pulse*1.31);
  float scatterLight=pow(max(0.,dot(radial,normalize(vec3(-.49,.78,-.43)))),2.);
  lit=tissue.rgb*vec3(.63,1.19,1.16)*(.33+.83*front+.23*wrap+.065*pulse)*(.42+.58*thickness);
  lit+=vec3(.022,.021,.049)*max(0.,n.y*.64-.37*n.x)*thickness;
  // 纤维背光面受银河漫反射，须肢外侧留冷的镜面点，保住边缘的截面。
  float frost=max(0.,dot(n,normalize(vec3(.73,.14,-.95))));
  lit+=vec3(.013,.012,.037)*thickness*frost*frost;
  lit+=vec3(.186,.018,.013)*motion.x*max(0.,pulse-.36)*relief.z;
  lit+=vec3(1.32,.033,.006)*heat*(.79+.57*pulse);
  lit+=vec3(.56,.085,.021)*scatterLight*(.25+.72*front)*thickness;
  float damp=relief.w;
  float glint=(.17+.83*damp)*(.025+.29*grazing+.62*spec)*(.06+.94*highlight);
  float haze=smoothstep(.06,1.4,-rest.z+.24*length(rest.xy));
  moisture=vec4(glint,haze,thickness,0.);
  tissuePoint=rest.xyz+local;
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
  // 脱落的体素只保留焦炭冷光和灼热的断层。接触区在爆裂之前已经碳化。
  vec3 basalt=vec3(.008,.004,.005)*(.41+grain)+vec3(.018,.024,.037)*max(0.,dot(n,key))*.85;
  basalt+=vec3(.21,.029,.008)*warmth*inward*(.16+.51*grain);
  basalt+=vec3(.24,.042,.009)*warmth*edge*(.17+.49*inward);
  basalt+=vec3(.64,.071,.004)*warmth*(fire+.16*motion.x*grain);
  float scorch=origin*smoothstep(-.38,-.21,age)*(1.-smoothstep(-.045,.02,age));
  lit=mix(lit,basalt,max(.88*scorch,slab));
  if(age>0.) {
    // 裂缝的肩部先焦化，向内的岩壁接住热云和两道压缩面的光。
    float exposed=smoothstep(.01,.11,age);
    float hotEdge=smoothstep(.31,.87,tear)*exposed;
    lit/=1.+.37*hotEdge*max(0.,lit.r-.64);
    lit+=scatteredLight(p,n,age)*(.12+.88*slab)*(.52+.47*grain);
  }
  thermal=(fire+.19*inward)*warmth*slab;
  moisture.w=max(slab,scorch);
  tileUV=uv;
  variant=rest.w;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const crustPixel = /* glsl */ `
varying vec3 lit, tissuePoint;
varying vec4 moisture;
varying vec2 tileUV;
varying float variant,thermal;
uniform sampler2D skinTex,cordTex;
void main(){
  vec2 d=min(tileUV,1.-tileUV);
  float rim=1.-smoothstep(.0,.095,min(d.x,d.y));
  float fade=1.-smoothstep(.045,.34,fwidth(tileUV.x)+fwidth(tileUV.y));
  vec3 skin=texture2D(skinTex,tileUV).rgb;
  vec3 cord=texture2D(cordTex,vec2(1.-tileUV.y,tileUV.x)).rgb;
  float cell=sin(dot(tissuePoint,vec3(16.1,11.,9.))+1.7*cos(tissuePoint.y*17.));
  vec3 pore=mix(skin,cord,smoothstep(.1,.97,cell)*.69);
  float grain=clamp(.14+1.73*pore.r+1.01*pore.g,0.,1.);
  float rough=mix(.51,grain,fade);
  vec3 c=lit*(.53+.85*rough+.12*cell-rim*(.19+.18*thermal)*fade);
  c+=vec3(.023,.012,.007)*rough*moisture.z*(1.-moisture.w)*smoothstep(.63,.9,rough);
  c=mix(c,vec3(.017,.003,.011)+c*vec3(.36,.58,1.),
    .38*max(0.,cell)*(1.-moisture.w)*moisture.z);
  c+=vec3(1.18,.87,.91)*moisture.x*(.039+2.13*rough*rough)*(.46+.54*variant)*(1.-moisture.w);
  c=mix(c,vec3(.035,.0083,.013),moisture.y*.47*(1.-moisture.w));
  c+=vec3(.57,.045,.004)*thermal*fade*smoothstep(.78,.95,grain);
  gl_FragColor=vec4(c,1.);
}`;

const moonPlane=/* glsl */ `
varying vec3 pt,n;
void main(){
  pt=position*2.;
  n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const moonRock=space+/* glsl */ `
varying vec3 pt,n;
void main(){
  vec3 p=floor(pt*16.+.5)/16.;
  float f=field((p.xy+p.z*vec2(.37,-.5))*5.6+3.7);
  float stone=.357+.077*floor(f*5.)-.169*step(f,.32);
  float sun=.12+.86*max(n.y,0.)+.87*max(-n.x,0.)+.58*max(0.,n.z);
  gl_FragColor=vec4(vec3(.69,.79,.91)*stone*sun,1.);
}`;

export function LivingMoon({sec}:{sec:number}) {
  const age=sec-rupture;
  const geometry=useMemo(shell,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const uniforms={sec:{value:sec},age:{value:age},...burstUniforms(age),skinTex:{value:entityTexture(png(malignant))},cordTex:{value:entityTexture(png(tendon))}};
  return <group>
    <mesh position={satellite} rotation={satelliteTilt}>
      <boxGeometry args={[moonSide,moonSide,moonSide]}/>
      <shaderMaterial vertexShader={moonPlane} fragmentShader={moonRock}/>
    </mesh>
    <Eclipse sec={sec} age={age}/>
    <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
      <shaderMaterial vertexShader={crustVertex} fragmentShader={crustPixel} uniforms={uniforms}/>
    </mesh>
  </group>;
}


// 主箭和尾迹共用一个局部系，箭尖在原点。光片按视深估宽，需要手动乘模型缩放。
// 穿云沿用离弦时的尖端、长度和滚转补偿。切入月心坐标后，实体投影不到一像素，由同一尖端的光片接续。
function Comet({sec,tip,dir,scale,wakeLimit=4}:{sec:number;tip:T.Vector3;dir:T.Vector3;scale:number;wakeLimit?:number}) {
  const roll = new T.Quaternion().setFromUnitVectors(vec(1,0,0),dir);
  const g: GlowItem[] = [];
  const far=sec>=cut;
  const wake=far ? 3.37 : Math.min(wakeLimit,3.5);
  const age=sec-contact;
  const entry=launchShare(sec);
  const travel=(1-entry)*(1-smoothstep(0,.34,age));
  const line=(a:V3,b:V3,w:number,color:Rgb,alpha:number,hot=0)=>{
    g.push({a,b,w:scale*w,color,alpha:alpha*travel,hot});
  };
  line([-.19,0,0],[-.77,0,0],.13,blue,.27);
  line([-.005,0,0],[-.62,0,0],.042,ice,1.12,.67);
  // 跟拍稍慢时会看见尾光的末端。把同一束光的终点摊开，近处的总亮度不变，尾端逐渐收细。
  const taper=smoothstep(cut,cut+.31,sec)*(1-smoothstep(contact-.25,contact,sec));
  const plume=(span:number,width:number,share:number)=>{
    const tail:V3=[-span,0,0];
    line([-.65,0,0],tail,.14*width,blue,.48*share);
    line([-.67,0,0],tail,.054*width,ice,1.17*share,.36);
    line([-.88,0,0],tail,.015*width,pearl,3.16*share,.84);
  };
  if(taper<1)plume(wake,1,1-taper);
  if(taper>0)for(let i=0;i<12;i++){
    const u=(i+.5)/12;
    const share=smoothstep(0,1,(i+1)/12)-smoothstep(0,1,i/12);
    plume(wake*(.77+.31*u),1.29-.58*u,share*taper);
  }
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
  // 近镜的轴向光芯保持离弦时的世界宽度。光片半径按世界单位算，只有端点跟着局部缩放换算。
  if(entry>0){
    const mint:Rgb=[.14,1.12,1.68],white:Rgb=[1.52,1.62,1.81];
    const head:V3=[0,0,0],tail:V3=[-launchScale*heavenLength/scale,0,0];
    g.push({a:head,w:.14,color:mint,alpha:.49*entry},{a:head,w:.039,color:white,alpha:1.8*entry},
      {a:tail,b:head,w:.026,color:mint,alpha:.95*entry},{a:tail,b:head,w:.008,color:white,alpha:1.47*entry});
  }
  return <group position={tip} quaternion={roll}>
    {/* 实体保持离弦长度，发光区随离地气流扩展。 */}
    {age<.08 && <group scale={far?launchScale/groundScale:launchScale}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={146*sec}/>
    </group>}
    <group scale={scale}><GlowQuads items={g} nearFade={far?[.026,.075]:[lerp(.24,.26,entry),lerp(.67,.82,entry)]}/></group>
  </group>;
}

const orbitSky=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  vec2 p=d.xy/(1.55+d.z)*1.7+d.zy*.43;
  vec3 c=cosmos(d)*.027+vec3(.52,.65,.85)*(.43*stars(p*150.,.057)+.88*stars(p*51.,.042));
  float v=dust(d.xy*3.7+d.zy*1.27+2.9);
  c+=vec3(.019,.004,.006)*smoothstep(.38,.86,v)*exp(-abs(d.y-.39*d.x-.05)*4.);
  c+=vec3(.001,.002,.004)*exp(-abs(d.y+.27)*5.);
  float mist=1.-smoothstep(.835,.968,time);
  vec3 thinAir=vec3(.012,.002,.017)+vec3(.091,.004,.017)*exp(-abs(d.y+.5)*5.);
  thinAir+=vec3(.026,.002,.011)*pow(max(0.,-d.z),26.);
  gl_FragColor=vec4(mix(c,thinAir,mist*.92),1.);
}`;

function Strike({sec}:{sec:number}) {
  const t=sec-rupture;
  const lens=strikeLens(sec);
  const {tip,dir,scale}=orbitAt(sec+escapeAge);
  const glows=impactGlows(t);
  return <>
    <Lens {...lens}/>
    {sec<contact && <Transit sec={sec} eye={lens.eye}/>}
    <CelestialField sec={sec} gain={.53}/>
    <LivingMoon sec={sec}/>
    {t>0 && t<1.78 && <Supernova age={t} turn={shockTurn} center={target.clone().lerp(coreAxis,smoothstep(.0,.145,t)).toArray()}/>}
    {sec>=contact && <Ejecta age={t}/>}
    {t<0 && <Comet sec={sec} tip={tip} dir={dir} scale={scale}/>}
    <GlowQuads items={glows} nearFade={[.28,.68]}/>
    {t>0&&<StarShower sec={sec}/>}
    <ShockDistortion drawsScene={false} sec={sec} shocks={[
      {at:threeToScene(target),sec:contact,radius:.71,strength:.86,ringSec:.25,rim:.18,blur:.021},
      {at:threeToScene(target),sec:rupture,radius:3.16,strength:.83,ringSec:.28,sphereFrac:.032,ringFrac:.023,
        rim:.032,rimColor:pearl,blur:.038,blurSec:.073},
      {at:[0,0,0],sec:rupture+.175,radius:4.56,strength:.72,ringSec:.36,sphereFrac:.035,ringFrac:.025,
        rim:.026,rimColor:gold,blur:.021},
    ]}/>
    <InvertFlash state={moonInk(t)} />
  </>;
}

export function EclipseSequence({sec}:{sec:number}) {
  const t=sec-rupture;
  const bloom=.36+(t>=0?.22*exp(-t*12)-.216*smoothstep(.01,.129,t)*(1-smoothstep(.47,.83,t)):0);
  const pulse=(t:number,w:number)=>Math.exp(-(t*t)/(w*w));
  const thrust=-.019*pulse(sec-.42,.27)-.024*pulse(sec-contact+.26,.21)-.027*pulse(sec-rupture-.089,.078)
    -.012*pulse(sec-rupture-.49,.09)-.046*pulse(sec-5.94,.18);
  const entry=launchShare(sec);
  return <Stage optics={{shutter:thrust*(1-entry),falloff:lerp(.47,.51,entry),centre:[.49,.48]}}
    strength={lerp(bloom*(.41+.59*smoothstep(.84,1.25,sec)),.31,entry)}
    exposure={lerp(.81+.19*smoothstep(.84,1.27,sec),1,entry)}>
    <StarCut delta={sec-cut}/>
    {sec>=cut && <>
    <hemisphereLight args={['#ddf6ff','#fea684',1.63]}/>
    <directionalLight color="#c4f7ff" position={[-2,3,1]} intensity={2.35}/>
    </>}
    {sec<cut?<Ascent sec={sec} moons={<LivingMoon sec={sec}/>} sky={orbitSky} comet={props=><Comet {...props} sec={sec}/>}/>:<Strike sec={sec}/>}
  </Stage>;
}

// 星尘保持在世界中。只在越出取景范围时重新分配，拖线长度取决于这帧相机实际掠过的距离。
const orbitEyeZ=strikeLens(cut).eye[2];
function Transit({sec,eye}:{sec:number;eye:V3}) {
  const rand=mulberry32(6317);
  const g:GlowItem[]=[];
  const k=smoothstep(cut,cut+.31,sec)*(1-smoothstep(contact-.69,contact-.19,sec));
  const travel=orbitEyeZ-eye[2];
  const shutter=Math.max(0,strikeLens(Math.max(cut,sec-.013)).eye[2]-eye[2]);
  for(let i=0;i<278;i++){
    const a=rand()*tau;
    const z=.36+mod(rand()*6.7-travel,6.7);
    const radius=.24+rand()*2.31;
    const length=shutter*(.66+1.46*rand());
    const fade=smoothstep(.36,1.24,z)*(1-smoothstep(5.65,7.06,z));
    const power=k*fade*(.068+.38*rand()**4);
    const x=radius*cos(a),y=radius*sin(a);
    g.push({a:[x,y,eye[2]-z],b:[x,y,eye[2]-z-length],alpha:power,w:.0015+rand()**3*.005,color:i%5?ice:pearl});
  }
  return <GlowQuads items={g} nearFade={[.25,.61]}/>;
}

// 壳层下方的中块按簇生成，同簇小方块相对位置固定。离开喷口后保留直线速度与自转。
// 细小岩屑有不同的速度和失光时间，靠火面的亮边随自转而变。
function rockCloud() {
  const rand=mulberry32(402239);
  const birth:number[]=[], velocity:number[]=[], chip:number[]=[], mineral:number[]=[];
  addEarlyChips(birth,velocity,chip,mineral);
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

export function Ejecta({age,passage=0}:{age:number;passage?:number}) {
  const geometry=useMemo(rockCloud,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  geometry.instanceCount=age<=.015 ? earlyChipCount : geometry.getAttribute('birth').count;
  return <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
    <shaderMaterial uniforms={{age:{value:age},passage:{value:passage},...burstUniforms(age)}} vertexShader={`
      attribute vec4 birth,velocity,chip,mineral;
      uniform float age,passage;
      varying vec3 colorRock;
      varying vec2 tile;
      ${burstLight}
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
        if(birth.w<0.) show*=1.-smoothstep(.16+.08*seed,.31+.11*seed,t);
        // 翻到月背仍是同一批碎壳。距离镜头太近的炭块淡出，只留细屑擦身。
        if(passage>0.)show*=smoothstep(3.,11.,depth)*(1.-smoothstep(.31,.78,passage))
          *smoothstep(.68,.93,seed)*(.75-.55*average);
        vec3 offset=tumble(chip.xyz+position*chip.w,axis,s,c);
        vec3 p=pivot+offset*show;
        float front=max(0.,dot(n,-normalize(pivot)));
        float glint=pow(max(0.,dot(n,normalize(vec3(-.53,.31,.81)))),3.);
        float rough=.64+.36*mineral.z;
        float temp=(1.-smoothstep(.13,1.62,t))*(.26+.74*mineral.y);
        vec3 carbon=vec3(.008,.005,.006)*rough+vec3(.018,.027,.043)*glint;
        vec3 ember=mix(vec3(.06,.007,.003),vec3(.48,.039,.006),mineral.y*mineral.y);
        float slag=(1.-average)*.28+average*.045;
        colorRock=carbon+ember*rough*temp*(.14*slag+.29*front+.14*glint);
        colorRock+=scatteredLight(p,n,age)*rough*(.54+.31*mineral.y);
        if(birth.w<0.) colorRock+=vec3(.95,.145,.021)*temp*(.19+.87*glint)*exp(-t*11.);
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
