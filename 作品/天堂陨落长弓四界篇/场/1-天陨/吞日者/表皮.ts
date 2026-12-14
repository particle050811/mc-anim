// 寄巢母星是一颗被侵蚀的方月。先生成月海、重叠陨坑与阶地，再让寄生区穿过这些地形。
// 颜色分区依据用户提供的 SRParasites 1.10.9 寄巢石、寄巢骨块、寄生节点及寄染石贴图。
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { clamp01, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { halfSide } from '../轨道.ts';
import { extent, facePoint, indexOf, middle, seat, side, step, type CrustMesh } from './造型.ts';

const field = new ImprovedNoise();
const { abs,sqrt,round,max,min } = Math;
const ridge = (v: number, width: number) => 1-smoothstep(0,width,abs(v));
const boundary = side/2;
export const chartIndex = (face:number,x:number,y:number) => x+extent*(y+extent*face);
type Basin = [x:number,y:number,radius:number];

function impactSites(face:number) {
  const random=mulberry32(4102+face);
  const sites:Basin[]=face===2 ? [
    [.064,-.036,.293],[-.504,.318,.172],[-.341,.384,.075],[-.312,-.474,.086],
    [.447,.502,.106],[.49,-.424,.19],[.292,-.335,.089],[-.067,.629,.091],[.615,.166,.058],
    [-.247,.038,.102],[.123,-.241,.058],[-.512,-.466,.142],[.139,.381,.116],
  ] : face===0 ? [[.339,.19,.262],[-.298,-.382,.217],[-.119,.519,.146]] : [];
  for(let i=0;i<137;i++){
    const x=random()*1.52-.76, y=random()*1.52-.76;
    const r=.014+(face===2?.082:.124)*random()**3;
    if (face===2 && Math.hypot(x,y)<r+.13) continue;
    sites.push([x,y,r]);
  }
  return sites;
}

function heightChart(face:number) {
  const basins=impactSites(face);
  const sample=(u:number,v:number)=>{
    const pt=facePoint(face%3,u,v,face<3?halfSide:-halfSide);
    const {x,y,z}=pt;
    const shelf=field.noise(2.83*x+.38,2.43*y+3.19,2.61*z+8.7);
    const reef=field.noise(x*6.13+1.78*shelf,y*7.03,z*6.23+.45);
    const grit=field.noise(31*x+4.18*shelf,34*y+3*reef,29*z+.42);
    const plains=field.noise(11*x+reef,12*y+1.3,9*z+.54);
    const seam=field.noise(3.8*x+8+1.48*shelf,3.3*y+10+.33*reef,4.4*z+12.5);
    const sediment=.51*shelf+.27*reef+.17*plains+.09*grit;
    const exposed=smoothstep(-.067,.22,sediment);
    const talus=field.noise(19.4*x+12*reef,17.5*y,18*z+.31*grit);
    let h=.71+6.83*sediment+1.86*plains+1.12*grit+.62*talus;
    let rim=0, floor=0, scar=0;
    for(const [cx,cy,r] of basins){
      if(abs(u-cx)>r*1.54||abs(v-cy)>r*1.54) continue;
      const dr=sqrt((u-cx)**2+(v-cy)**2)/r+.078*reef+.072*grit;
      const wall=ridge(dr-1,.217);
      const flat=1-smoothstep(.39,1.04,dr);
      const peak=1-smoothstep(.0,.26,dr);
      const large=r>.118;
      const bowl=(large?.344:.456)*flat-(large?.081:0)*peak;
      h+=r/step*((.18+.057*talus)*wall-bowl);
      rim=max(rim,wall);
      floor=max(floor,flat);
      scar=max(scar,ridge(dr-1.18,.27));
    }

    // 宽的寄染带中分出细支，沿地势断续铺向陨坑。地表的红脉和地下发光的节理分开取样。
    const roots=ridge(seam+.166*plains+.071*grit,.073);
    const capillary=ridge(plains+.32*reef+.17*grit,.094);
    const stain=smoothstep(-.28,.23,shelf-.47*reef+.089*grit);
    const parasite=ridge(reef+.047*talus,.146)*smoothstep(-.24,.14,plains+grit);
    const infestation=clamp01(.68*stain+.28*roots+.19*capillary+.16*reef+.31*parasite);
    const blood=clamp01((.38+.56*stain)*roots+capillary*.57*stain+.34*parasite+.19*max(0,grit+.34));
    h+=2.76*roots+.78*capillary*stain+1.83*parasite;
    const border=1-smoothstep(.685,.81,max(abs(u),abs(v)));
    const center=face===2?1-smoothstep(.014,.152,Math.hypot(u,v)):0;
    const height=round(lerp(boundary+h*border,seat.z/step,center));
    const stone=.29+.49*exposed+.26*plains+.16*grit+.31*rim-.23*floor-.118*scar;
    return {height,stone,infestation,blood,scar:rim+.31*scar};
  };
  return sample;
}

export function mapSurface(model:CrustMesh) {
  const heights = new Uint8Array(6*extent**2);
  for(let face=0;face<6;face++){
    const sample=heightChart(face);
    for(let j=0;j<extent;j++)for(let i=0;i<extent;i++){
      const index=chartIndex(face,i,j);
      const {height,stone,infestation,blood,scar}=sample((i+.5-middle)*step,(j+.5-middle)*step);
      heights[index]=min(middle-1,height);
      model.map[index*4]=round(255*clamp01(stone));
      model.map[index*4+1]=round(255*infestation);
      model.map[index*4+2]=round(255*blood);
      model.map[index*4+3]=round(255*clamp01(scar));
    }
  }
  return heights;
}

// 两个高位分别标记相邻板块的横纵断边。低六位仍是陨坑亮度，完整地层不会凭空长出裂缝。
export function markFaults(model: CrustMesh,heights: Uint8Array,tracks: {parent:number}[]) {
  for(let face=0;face<6;face++) {
    const owner=(u:number,v:number) => {
      const h=heights[chartIndex(face,u,v)];
      const p=facePoint(face%3,u,v,face<3?middle+h-1:middle-h);
      const id=model.cells[indexOf(p.x,p.y,p.z)]-1;
      return id<0?-2:tracks[id].parent;
    };
    for(let j=0;j<extent;j++)for(let i=0;i<extent;i++){
      const k=chartIndex(face,i,j)*4+3;
      const current=owner(i,j);
      const across=i>0?owner(i-1,j):current,below=j>0?owner(i,j-1):current;
      const xEdge=current>=0&&across>=-1&&across!==current;
      const yEdge=current>=0&&below>=-1&&below!==current;
      model.map[k]=(model.map[k]>>2)+(xEdge?64:0)+(yEdge?128:0);
    }
  }
}
