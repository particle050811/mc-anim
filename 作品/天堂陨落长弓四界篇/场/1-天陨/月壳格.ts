// 近月和远景共用板块分区。远景的薄层壳格只在回望镜头需要时生成，GPU 缓冲随镜头释放。
import * as T from 'three';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { contact, halfSide, spacing } from './天体.ts';

export const plateCount=48;
const tau=Math.PI*2;
const { sin, cos, abs, pow }=Math;
const vec=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);

// 用几层尺度不同的组织起伏压出褶皱，表面生长的血管也贴着同一组褶皱走。
function folds(x: number, y: number, z: number) {
  return .54 * sin(11*x + 3*sin(y*5) - z*6) * cos(9*y + z*3)
    + .30 * sin(x*22 + y*19 - z*13) * cos(y*16 - 3*sin(x*9))
    + .16 * cos(y*38 + 4*sin(15*x + z*12));
}

// 生成分区和后续壳格共用的确定性随机序列。近月只需要分区，省去另一整套远景网格。
export function shellPartition() {
  const rand = mulberry32(74019);
  const cells = Array.from({length: plateCount}, (_, i) => {
    const h = 1 - (2*i + .5 + rand())/plateCount;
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
  return {cells,plate,rand};
}

function buildShell() {
  const {cells,plate,rand} = shellPartition();
  const centers=Array.from({length:plateCount},()=>new T.Vector3());
  const count=Array.from({length:plateCount},()=>0);
  const rest: number[] = [], size: number[] = [], spin: number[] = [];
  const group: number[] = [], tissue: number[] = [], motion: number[] = [];
  const strata: number[] = [], owners: number[] = [], volume: number[] = [];
  // 前两项为软壁内收向量，后两项为凹处遮蔽和褶脊湿润权重。
  const relief: number[] = [];
  const axis = vec(0, 1, 0);
  const identity = new T.Quaternion();
  function tile(p: T.Vector3, dims: V3, tone: Rgb, pulse: number, part = plate(p),
    rotation = identity, bend = 0, phase = 0, layer = 0, closeX = 0, closeY = 0, shade = 0, wet = 0) {
    rest.push(p.x,p.y,p.z,rand());
    size.push(...dims);
    spin.push(rotation.x,rotation.y,rotation.z,rotation.w);
    // 内部砖优先沿层面剥离，外侧破口只带少量薄片。须肢始终系在原来的壳根。
    const seam=part.seam>.56 && layer>.02;
    const stratum=layer>.47 ? 1 : seam && part.fork>.09 ? 2 : 0;
    group.push(part.id+stratum*plateCount,part.seed);
    tissue.push(...tone,pulse);
    motion.push(part.seam,bend,phase);
    strata.push(layer,0,part.fork);
    relief.push(closeX,closeY,shade,wet);
    owners.push(part.id);
    const weight=dims[0]*dims[1]*dims[2];
    volume[part.id]=(volume[part.id]??0)+weight;
    centers[part.id].addScaledVector(p,weight);
    count[part.id]++;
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

  // 远景板块的三处次口切过表皮孔。抬起这一侧的内唇，保留主裂缝格。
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
  const plates=cells.map(({pivot:direction,seed},id)=>({
    id,direction,seed,volume:volume[id],count:count[id],pivot:centers[id].divideScalar(volume[id]),
  }));
  const attribute=(a:number[],width:number)=>({array:new Float32Array(a),width});
  return {plates,count:owners.length,attributes:{
    rest:attribute(rest,4),extent:attribute(size,3),orientation:attribute(spin,4),
    plate:attribute(group,2),tissue:attribute(tissue,4),motion:attribute(motion,3),
    strata:attribute(strata,3),relief:attribute(relief,4),
  }};
}

let shell: ReturnType<typeof buildShell> | undefined;
export function shellModel(){
  return shell??=buildShell();
}
