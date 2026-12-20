// 方块顶高来自地形包。柱脚和每处丘体都从各自那一格的地面长出，冲击抵达才一起脱落。
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { cutTime } from './地壳.ts';
import { footholds, surface, type Realm } from './地形.ts';

type AddCluster = (origin: V3, release: number, angle: number, speed: number, rise: number) => number;
type AddBox = (id: number, layer: number, at: V3, size: V3, tint: string, rotation?: V3) => void;
type Bed = { id: number; origin: V3; surface: number; pad: number };
const {cos,sin,hypot,abs,atan2} = Math;
const key = (x:number,z:number) => Math.round(x)*64+Math.round(z);

// 原地生物靠近温床的高侧，活动生物在低侧。台阶跟着各界实测格心落位。
const ledges = {
  earth: [.55,1.8,.64,.23,.15,1.21],
  sky: [.21,1.28,.77,.36,.092,.84],
  nether: [.53,.44,.73,.21,.14,1.08],
  end: [.61,.12,1.82,.25,.12,1.02],
};

export function growMound(realm:Realm, view:number, seed:number, cluster:AddCluster, box:AddBox) {
  const random=mulberry32(seed+179);
  const original=footholds(realm).map((p):V3=>[...p]);
  // 两处旧脚点挨着中心承托面，侧移到同一层的实测格顶。
  if (realm==='earth') {
    original[1]=[3,0,4];
    original[5]=[-3,0,6];
  }
  if (realm==='sky') original[1]=[5,0,3];
  const shelves=ledges[realm];
  const sites=original.map(([x,y,z],i):V3 => [x,y+shelves[i]-.15,z]);
  const bed=new Map<number,Bed>();
  const ground=new Map<number,number>();
  const shelf=sites[5];
  const summit=1.8;
  const ridgeIndex=realm==='sky'?1:0;
  const ridge=sites[ridgeIndex];
  const angle=view+(realm==='sky'?.21:realm==='end'?.13:-.052);
  const u=cos(angle),v=sin(angle);
  const shift=realm==='sky'?1.48:realm==='earth'?-.13:.05;
  const offset = (out:number,y:number,across:number):V3 => [u*out-v*(across+shift),y,v*out+u*(across+shift)];
  const onPad = (x:number,z:number) => original.findIndex(([px,,pz]) => abs(px-x)<=1 && abs(pz-z)<=1);

  // 一片实心肉丘，中心向背光侧抬高。主腔前方故意压低，露出开口下沿和贴地细根。
  for (const [x,y,z] of surface(realm)) {
    const r=hypot(x,z),a=atan2(z,x);
    const pad=onPad(x,z);
    const out=x*u+z*v,across=z*u-x*v-shift;
    const distance=7.03+.86*sin(a*3+seed)+.49*cos(a*5.1+seed)+.35*sin(a*8.7);
    const stalk=hypot((out+.79)*.91,(across+shift)*.84);
    const shelfR=hypot(x-shelf[0],z-shelf[2]);
    const ridgeR=hypot(x-ridge[0],z-ridge[2]);
    const cover=Math.max(1-smoothstep(distance-1.88,distance,r),1-smoothstep(1.62,2.87,shelfR),
      1-smoothstep(1.42,2.46,ridgeR));
    const opening=smoothstep(.32,1.57,out)*(1-smoothstep(2.34,3.46,abs(across)));
    const crown=(1-smoothstep(.08,4.5,stalk))*(1.89+.29*sin(x*1.5+z)-.18*cos(z*2.25-x));
    const crease=.095+.13*sin(a*5.1+r*.51+seed)**4;
    const bulk=(.19+crease+crown)*(1-.83*opening);
    const shoulder=Math.max((1-smoothstep(.47,3.47,shelfR))*1.37,(1-smoothstep(.9,3.19,ridgeR))*.87);
    const central=Math.abs(x)<=2&&Math.abs(z)<=2;
    const lower=pad>=0 ? shelves[pad] : Math.round(cover*Math.max(shoulder,bulk)*12)/12;
    // 只有柱根脚下保留最高格。外圈顺着裂口和根脉退坡，避免出现方桌状的整块平台。
    const noise=sin(x*3.19+z*.844+seed)*.5+.5*cos(x*1.39+z*3.9-seed);
    const fold=1-smoothstep(.17,3.13,r-.22*noise);
    const crest=(.32+1.5*fold+.17*noise);
    const rim=1.65-smoothstep(.67,2.27,abs(across))*.74;
    const coverHeight=Math.max(crest,out>1.16&&out<2.63?rim:0);
    const top=central?(r===0?summit:Math.max(y+.068,coverHeight)):y+lower;
    const height=central?Math.max(.06,Math.min(lower,top-y-.19)):lower;
    ground.set(key(x,z),top);
    if (!central && height<.04) continue;
    const origin:V3=[x,y,z];
    const id=cluster(origin,cutTime(realm,x,z),a+.28*(random()-.5),4.2+random()*5.5,4+random()*4.2);
    bed.set(key(x,z),{id,origin,surface:top,pad});
    if(central && top>y+height){
      const low=out>1.25?Math.max(y+height-.02,top-.237):y+height-.032;
      const tiers=Math.max(1,Math.ceil((top-low)/.72));
      const cell=(top-low)/tiers;
      for (let j=0;j<tiers;j++) box(id,(j+x+z)%2===0?1:0,[0,low-y+(j+.5)*cell-.009,0],
        [.999,cell+.018,.999],j?'#c598ab':'#b98596',[0,(x+2*z)*Math.PI*.5,0]);
      // 浅碎褶附在相同的格心上，脱落与烧灼跟着主体走。
      if(r>.78){
        const dx=.23*cos(13.34*x+7.67*z),dz=.19*sin(3.42*x+7.67*z);
        const strip=.17+.12*(1+noise);
        box(id,1,[dx,top-y+.023,dz],[.435,strip,.38],'#d38a93',[.12,angle+noise*.2,.15]);
        box(id,0,[-dx,top-y+.016,-dz],[.31,.19,.41],'#ce9fbe',[-.19,-angle,.08]);
      }
    }
    const count=Math.max(1,Math.ceil(height/.92));
    const step=height/count;
    const mood=.65*sin(x*.89+z*.42)+.35*cos(z*.88-x*.31);
    for (let k=0;k<count;k++) {
      const topLayer=k===count-1,skirt=k===0?.185:.036;
      const depth=k*step+step*.5-skirt*.5;
      const layer=topLayer&&mood>.23 ? 1 : 0;
      const tint=mood<-.37?'#b8a5c2':mood>.38?'#eed0bd':'#ddbfca';
      box(id,layer,[0,depth,0],[.999,step+skirt,.999],topLayer?tint:'#bc9ba6',[0,(k+(x+2*z)%4)*Math.PI*.5,0]);
    }
  }

  // 坡壁上横向分叉，遇台阶便沿立面续接。每段都绑定实际承托格，根和根瘤不会在空中留下。
  const sprout=(spot:Bed,x:number,z:number,h:number,size:V3,layer:number,tint:string,rot:V3=[0,0,0]) =>
    box(spot.id,layer,[x-spot.origin[0],h-spot.origin[1],z-spot.origin[2]],size,tint,rot);
  const cable=(a:number,start:number,limit:number,side:number,radius:number) => {
    let prev: {x:number;z:number;spot:Bed}|undefined;
    const spacing=side===0?.43:.31;
    for (let r=start;r<limit;r+=spacing) {
      const turn=a+side*(r-start)*.135;
      const bend=.29*sin(1.37*r+seed+3*a);
      const x=r*cos(turn)-bend*sin(turn),z=r*sin(turn)+bend*cos(turn);
      const spot=bed.get(key(x,z));
      if (!spot || spot.pad>=0 || hypot(x,z)<.65 || (hypot(x,z)<2.99 && abs(atan2(sin(turn-angle),cos(turn-angle)))<.77)) {
        prev=undefined;
        continue;
      }
      const weight=1-smoothstep(start,limit,r);
      const w=radius*(.38+.62*weight);
      if (prev) {
        const dx=x-prev.x,dz=z-prev.z,len=hypot(dx,dz);
        const yaw=-atan2(dz,dx),px=(x+prev.x)*.5,pz=(z+prev.z)*.5;
        const rise=spot.surface-prev.spot.surface;
        if (abs(rise)>.024) {
          // 沿台阶两端分别落脚，在实际格线处折弯；跨过高差后半段不能悬在下一级上方。
          const endX=spot.origin[0]-prev.spot.origin[0];
          const fraction=endX!==0 ? (prev.spot.origin[0]+endX*.5-prev.x)/dx
            : (prev.spot.origin[2]+(spot.origin[2]-prev.spot.origin[2])*.5-prev.z)/dz;
          const edgeX=prev.x+dx*fraction,edgeZ=prev.z+dz*fraction;
          sprout(spot,edgeX,edgeZ,spot.surface-rise*.5,[w+.037,abs(rise)+w,w+.048],1,'#dba4b5',[0,yaw,0]);
          sprout(prev.spot,(prev.x+edgeX)*.5,(prev.z+edgeZ)*.5,prev.spot.surface+.022,
            [len*fraction+.09,w*.87,w],1,'#dc98aa',[0,yaw,0]);
          sprout(spot,(x+edgeX)*.5,(z+edgeZ)*.5,spot.surface+.022,
            [len*(1-fraction)+.09,w*.87,w],1,'#dc98aa',[0,yaw,0]);
        } else sprout(spot,px,pz,spot.surface+.022,[len+.093,w*.87,w],1,'#dc98aa',[0,yaw,0]);
        if (side===0 && r<5.8 && abs(rise)<=.024) {
          sprout(spot,px,pz,spot.surface+.031+w*.38,[len+.043,.047,w*.31],3,
            r<2.7?'#892a4f':'#6f2540',[0,yaw,.018]);
        }
      }
      if (random()<.17 && r<6.7) {
        const tall=.11+.22*random();
        sprout(spot,x,z,spot.surface+.34*tall,[w+.19,tall,w+.155],0,'#fbbac8',[0,a,.042]);
      }
      prev={x,z,spot};
    }
  };
  for (let j=0;j<11;j++) {
    const a=angle+(j+.27*random())*(Math.PI*2/11);
    const reach=6.51+2.17*random();
    cable(a,.73,reach,0,.183+.139*random());
    if (j%3!==1) cable(a,3.17,Math.min(7.2,reach+.37),j%2?-1:1,.136);
  }

  // 三处洞口按截面挖空。前口宽而不齐，内层向后收窄，深处留少量酸液。
  const openings = [
    {center:-.89,width:3.81,y:.943,h:.493},
    {center:-6.66,width:1.36,y:1.04,h:.215},
    {center:5.35,width:1.74,y:.687,h:.253},
  ];
  const band=.287;
  const throatBase={nether:1.76,sky:1.69,end:1.41,earth:1.57}[realm];
  for (let n=-9;n<=9;n++) {
    const across=n*band;
    const outer=abs(n)/9;
    const lip=2.58-.96*outer**2+.077*sin(n*2.61+seed);
    const port=openings.find(o => abs(n-o.center)<o.width);
    const [px,,pz]=offset(lip-.35,0,across);
    const [gx,,gz]=offset(lip,0,across);
    const start=Math.min(ground.get(key(px,pz))??0,ground.get(key(gx,gz))??0)-.214;
    const top=summit-.126-.49*outer**2+.072*sin(n*1.47+seed);
    const id=cluster([px,0,pz],cutTime(realm,px,pz),atan2(pz,px),4.8+2.79*random(),5.53+3.1*random());
    const add=(layer:number,d:number,h:number,length:number,height:number,width:number,color:string,lean=0) => {
      const [x,,z]=offset(d,h,across);
      box(id,layer,[x-px,h,z-pz],[length,height,width],color,[0,-angle,lean]);
    };
    const stack=(low:number,high:number,front:number,back:number,tint:string) => {
      if (high<=low+.015 || front<=back+.04) return;
      const pieces=Math.ceil((high-low)/.761);
      const height=(high-low)/pieces;
      for (let m=0;m<pieces;m++) {
        const jitter=(random()-.5)*.081;
        add(m%2?1:0,(front+back+jitter)*.5,low+(m+.5)*height,
          front-back+jitter,height+.026,band+.008,tint);
      }
    };
    if (!port) {
      stack(start,top,lip,.11,'#e3afc2');
      if (n!==9 && n!==-9) add(1,lip,top*.43,.29,1.04,band*.93,'#f5afac',.083);
      continue;
    }
    const f=(n-port.center)/port.width;
    const half=port.h*Math.sqrt(1-f*f)*(.96+.058*cos(n*2.29));
    const center=port.y+.089*f;
    const low=center-half,high=center+half;
    const big=port===openings[0];
    const base=big?throatBase:lip-.49;
    // 末地向上开口，天空岛略仰。过深的上颚从俯冲方向会遮掉整片酸液。
    const slope=realm==='end'?.91:realm==='sky'?.38:realm==='nether'?.094:0;
    const roof=lip-slope*(lip-base);
    stack(start,low,lip,.1,'#d3b3c1');
    stack(high,Math.max(high+.25,top),roof,.13,'#eac7cf');
    add(1,lip+.047,low+.03,.357,big?.219:.129,band+.034,'#f89f9b',.06);
    add(0,roof-.017,high-.067,.39,big?.215:.093,band+.028,'#f4b8ab',-.139);
    add(3,base-.087,center,.188,half*2+.079,band+.009,'#240d22');
    for (const sign of [-1,1]) {
      add(1,base+.139,center+half*sign*.83,.341,half*.46,band+.023,'#b4879a',sign*.22);
    }
    if (big) {
      // 深色喉底只露出弯曲的液面，下唇有局部缺口，不在孔边勾一圈光。
      const level=.706+.03*sin(2.14*n);
      if (level>low+.047) {
        add(3,base+.204,level-.062,.511,.138,band+.003,'#516030');
        add(4,base+.222,level+.019,.386,.041,band+.004,n%2?'#8ea839':'#b2c34c');
      }
    }
  }
  const chamber=realm==='end'?offset(2.14,1.08,-.26):offset(2.64,.84,-.26);
  return {sites,ground,chamber,summit};
}
