// 末地镜头的地面统计与光束布局共用世界坐标。先按视锥积分，再按总额挑选固定的世界落点。
// 跨过环带、岛图、存档的尺度时只换采样精度。报告和画面的入口均为 endRainFrame。
import { gameToScene } from '@engine/core/坐标.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { clamp01, deg, lerp, mod, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { makeCamera } from '@engine/core/three换算.ts';
import { png } from '@engine/model/贴图.ts';
import farField from 'asset:贴图/天陨/末地分布外圈';
import nearField from 'asset:贴图/天陨/末地分布内圈';
import { endPopulation, ringUnit } from './末地规模.ts';
import { colonyMap, ringColonies } from './末地菌落.ts';
import { endCoast, islandCoverage } from './岛影.ts';
import { islandArrowHeight, locations, shots } from './地形.ts';
import { cutAt, scars } from './地壳.ts';
import { arrivalHeight, hoverSec, orbitLead as leadIn } from './末地时钟.ts';

const [cx,,cz] = locations.end.center;
const ratio = 16 / 9;
function readField(){
  const near = png(nearField).px, far = png(farField).px;
  const ring = ringColonies(), coast = islandCoverage(), local = colonyMap(false);
  const population = endPopulation(far,ring.portion);
  return {near,far,ring,coast,local,population};
}
type Field = ReturnType<typeof readField>;
let atlas: Field | undefined;

// 以镜头正本恢复主画幅。望远只改变绘制时的投影，原镜头中的光束选择不随取景窗口重抽。
function look(sec:number){
  const {eye,target,roll,fov} = shots('end',sec);
  const camera = makeCamera({pos:gameToScene(eye),tgt:gameToScene(target),roll:deg(roll),
    lens:fovToLens(fov,ratio)},1280,720,{near:Math.max(.075,eye[1]/2500),far:Math.max(520,3.82*eye[1])});
  const mat=camera.matrixWorld.elements, view=camera.matrixWorldInverse.elements;
  const [east,height,south]=eye, x0=east+cx, z0=south+cz;
  const v=Math.tan(rad(fov)*.5), u=v*ratio;
  const nominal=height*v/360;
  const ray=(a:number,b:number)=>{
    const t=height/(mat[9]-a*u*mat[1]-b*v*mat[5]);
    return [x0+t*(a*u*mat[0]+b*v*mat[4]-mat[8]),z0+t*(a*u*mat[2]+b*v*mat[6]-mat[10])];
  };
  const edges=[ray(-1,-1),ray(1,-1),ray(1,1),ray(-1,1)];
  const xs=edges.map(p=>p[0]),zs=edges.map(p=>p[1]);
  return {sec,mat,view,u,v,height,x0,z0,nominal,far:camera.far,
    left:Math.min(...xs),right:Math.max(...xs),back:Math.min(...zs),front:Math.max(...zs)};
}
type Survey=ReturnType<typeof look>;

// 对应远域材质的环面、内外岛群、存档三档。环带图与菌落图均以像素中心为采样点。
function stain(bytes:Uint8Array,w:number,x:number,z:number){
  const a=x*w-.5,b=z*w-.5,ix=Math.floor(a),iz=Math.floor(b);
  const i=mod(ix,w),j=mod(iz,w)*w,k=i===w-1?0:i+1,l=j+w===bytes.length?0:j+w;
  return lerp(lerp(bytes[j+i],bytes[j+k],a-ix),lerp(bytes[l+i],bytes[l+k],a-ix),b-iz)/255;
}
function coverage(field:Field,cam:Survey){
  const {near,far,coast,local,ring,population}=field;
  const {nominal,sec}=cam;
  const cloud=smoothstep(220,1460,nominal);
  const macro=smoothstep(72,920,nominal);
  const region=smoothstep(60,540,nominal);
  const real=smoothstep(1.58,2.42,sec+leadIn);
  const islands=smoothstep(1.61,2.47,sec+leadIn);
  const span=ringUnit*16;
  const {width,height,step}=endCoast;
  return (x:number,z:number)=>{
    const belt=Math.floor((x*x+z*z)/(ringUnit*ringUnit));
    if(belt%2!==0)return 0;
    const wide=Math.max(Math.abs(x),Math.abs(z));
    // 天然空环从最远一档就按实际岛图排除，不用画面半径造缺口。
    if(wide<1200&&!near[Math.floor(z/8+2048)*4096+Math.floor(x/8+2048)])return 0;
    const shore=Math.max(Math.abs(x-cx),Math.abs(z-cz));
    let cover=population.coverage;
    let patch=0;
    if(real>0&&wide<64900){
      const outer=far[Math.floor(z/32+2048)*4096+Math.floor(x/32+2048)]/255;
      let land=wide<16200?lerp(near[Math.floor(z/8+2048)*4096+Math.floor(x/8+2048)]/255,
        outer,smoothstep(12800,16200,wide)):outer;
      // 原点主岛与外岛间为实测虚空。已有原档的部分使用岛岸的同一行序。
      const east=(x-endCoast.x)/step,south=(-z-endCoast.y)/step;
      const i=Math.floor(east),j=Math.floor(south);
      if(i>=0&&i<width&&j>=0&&j<height){
        const k=i+j*width;
        const blend=1-smoothstep(1200,1740,shore);
        land=lerp(land,coast[k]/255,blend);
        patch=smoothstep(.40,.60,local.bytes[k]/255);
      }
      if(wide<12800&&land===0&&real===1)return 0;
      cover=lerp(cover,land,real*(1-smoothstep(49300,64900,wide)));
    }
    if(!cover)return 0;
    const sample=(scale:number,offset:number)=>stain(ring.bytes,ring.w,x/scale+offset,z/scale+offset);
    const broad=cloud===1?sample(span,.5):lerp(sample(632000,.293),sample(span,.5),cloud);
    const red=smoothstep(.408,.592,broad);
    if(macro===1)return cover*red;
    const mid=smoothstep(.418,.582,sample(49600,.716));
    const bed=lerp(patch,mid,smoothstep(1200,1740,shore));
    return cover*lerp(lerp(lerp(mid,red,region),bed,islands),red,macro);
  };
}
type Cover=ReturnType<typeof coverage>;

// 透视下，同样一格画面在远侧占地更多。用视锥与地平面的交点雅可比累加平方格，
// 分层抖动避免窄环与屏幕采样栅格共振。积分和实际落点使用不同的采样序列。
function integrate(cam:Survey,cover:Cover,rows:number){
  const {mat,u,v,x0,z0,height}=cam;
  const cols=Math.round(rows*ratio);
  const random=mulberry32(877901);
  const jac=4*u*v*height*height/(cols*rows);
  let infected=0,domain=0,outer=0,removed=0;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=((i+random())*2/cols-1)*u,b=((j+random())*2/rows-1)*v;
    const down=mat[9]-a*mat[1]-b*mat[5];
    if(down<=0)continue;
    const t=height/down;
    if(t>=cam.far)continue;
    const x=x0+t*(a*mat[0]+b*mat[4]-mat[8]),z=z0+t*(a*mat[2]+b*mat[6]-mat[10]);
    const cell=jac/(down*down*down);
    const red=cell*cover(x,z);
    domain+=cell;
    infected+=red;
    if(red>0&&cam.sec>=1.4&&cutAt('end',x-cx,z-cz,cam.sec))removed+=red;
    if(x*x+z*z>=9*ringUnit*ringUnit)outer+=red;
  }
  return {domain,infected,outer,remaining:Math.max(0,infected-removed)};
}

// 一个固定格有一支候选。拉近时保留旧格，再从半格、四分之一格中按固定次序补细。
// 取景变化不会重新播种整场雨。末档只挑所需数量，维持每束的世界位置和波次。
function hash(i:number,j:number,step:number){
  let x=Math.imul(i,0x1b873593)^Math.imul(j,0x5bd1e995)^Math.imul(step,0x9e3779b1);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
type Ray={x:number;z:number;head:number;tail:number;hue:number;width:number;power:number;key:number;windX:number;windZ:number;px:number;py:number;flux:number;gleam:number};
const offsets=scars('end').map(s=>s.at-scars('end')[0].at);

function collect(cam:Survey,cover:Cover,count:number){
  const rays:Ray[]=[];
  if(count===0)return rays;
  const {left,right,back,front,view,u,v,height,sec}=cam;
  const mainHeight=arrivalHeight(sec,islandArrowHeight);
  const focus=1-smoothstep(72,6100,count);
  const mapped=1-smoothstep(1100,9500,count);
  const inner=smoothstep(1.6,2.55,sec+leadIn);
  const distant=smoothstep(36,710,cam.nominal);
  // 用本机位下的主光尖端及其向上方向测量距离。变焦、横摇和滚转时不在固定屏幕坐标留暗斑。
  const leadDepth=-view[14]-view[6]*mainHeight;
  const leadX=(view[12]+view[4]*mainHeight)/(leadDepth*v);
  const leadY=(view[13]+view[5]*mainHeight)/(leadDepth*v);
  const upX=view[4]/v+leadX*view[6],upY=view[5]/v+leadY*view[6];
  const upScale=1/Math.max(.001,Math.hypot(upX,upY));
  const axisX=upX*upScale,axisY=upY*upScale;
  const trace=Math.min(.32,Math.hypot(upX,upY)*.31);
  const elapsed=sec+leadIn+hoverSec;
  const caption=smoothstep(0,.13,elapsed)*(1-smoothstep(1.08,1.4,elapsed));
  const ceiling=(gap:number,slope:number)=>slope>.000001?gap/slope:Infinity;
  const add=(x:number,z:number,seed:number,key:number,layer:number)=>{
    const dx=x-cx,dz=z-cz;
    const a=view[0]*dx+view[8]*dz+view[12];
    const b=view[1]*dx+view[9]*dz+view[13];
    const d=-(view[2]*dx+view[10]*dz+view[14]);
    if(d<=0||d>=cam.far||Math.abs(a)>=d*u||Math.abs(b)>=d*v)return;
    const random=mulberry32(seed);
    const chance=cover(x,z);
    if(layer<0?random()>=chance:chance<=0)return;
    const batch=layer>=0?layer:Math.floor(random()*offsets.length);
    const lag=offsets[batch];
    const depth=random(), gleam=random()**8;
    // 高空各批从略错开的天区入射。落区在世界上固定，俯冲见到岛岸时逐渐回正。
    const speed=.5+.32*random();
    const travel=(sec+leadIn)*speed+random()*Math.PI*2;
    const shade=random(),reachRoll=random(),sizeRoll=random(),gainRoll=random();
    const phase=.44+lag*.65+.26*Math.sin((x-z)/580000+lag*2.7);
    const spread=.30+.13*Math.cos(lag*5.4)+.08*random();
    const windX=distant*(Math.cos(phase)*spread+.065*(random()-.5));
    const windZ=distant*(Math.sin(phase)*spread+.075*(random()-.5));
    const ax=view[0]*windX+view[4]+view[8]*windZ;
    const ay=view[1]*windX+view[5]+view[9]*windZ;
    const az=view[2]*windX+view[6]+view[10]*windZ;
    const margin=Math.min(1-Math.abs(a)/(d*u),1-Math.abs(b)/(d*v));
    const close=Math.min(.29*height,mainHeight*(.074+.35*depth+.19*lag)*(.90+.10*Math.cos(travel)))
      *(.08+.92*smoothstep(.0,.42,margin));
    // 越靠画边越多地取低层。沿光流和四个裁剪面的交点限高，不把高层卡成一圈亮边。
    const room=Math.min(ceiling(d*u-a,ax+az*u),ceiling(d*u+a,-ax+az*u),
      ceiling(d*v-b,ay+az*v),ceiling(d*v+b,-ay+az*v));
    const layerHeight=mainHeight*(.115+.32*depth+.97*lag)*(.86+.14*Math.cos(travel));
    const cap=Math.min(.44*height,room*(.42+.45*random()));
    const high=layerHeight/Math.cbrt(1+(layerHeight/cap)**3);
    const head=lerp(close,high,distant);
    const proj=d-az*head;
    const px=(a+ax*head)/(proj*u),py=(b+ay*head)/(proj*v);
    const edge=1-Math.max(Math.abs(px),Math.abs(py));
    if(proj<=0||edge<.001)return;
    const radius=Math.hypot(x,z)/ringUnit;
    const wave=(sec+leadIn)-(radius-.15)/6.7-lag;
    const crest=Math.exp(-((wave/.142)**2));
    // 低层先越过光潮转为洋红，再让金色波峰追过。上层仍留青蓝。相位跟着世界坐标，无逐帧随机闪动。
    const sweep=sec+leadIn-.69*lag+.12*Math.sin((x-z)*.000005+lag*4.1)-.09*depth;
    const warm=smoothstep(.29,1.01,sweep);
    const amber=smoothstep(.9,1.48,sweep)*.86+.49*crest;
    // 整数部分沿用入岛配色，小数部分是高空六层的连续色相。共用十栏缓冲。
    const hue=(shade<.17?2:shade<.52?1:0)+distant*(warm+.91*warm*clamp01(amber))*.25;
    const reach=(.052+.066*reachRoll+.026*gleam)*(.83+.43*lag);
    const length=lerp(reach*(.37+.91*focus+.18*mapped),.012+.032*reachRoll**2+.046*gleam,distant);
    // 光潮各层的掠过时间不同。以屏幕投影速度反求尾长上限，远处保留短亮头，少数近层才拖长尾。
    const nearLayer=smoothstep(.06,.29,head/height);
    const pass=.5+.5*Math.cos(5.1*wave+.7*depth);
    const brush=3.3+4.2*depth+4.1*pass+11.5*nearLayer+gleam*(9+13*nearLayer);
    const velocity=Math.hypot((ax/u+px*az)*640,(ay/v+py*az)*360);
    const limit=brush*proj/Math.max(.001,velocity+brush*az);
    const tail=head+lerp(height*length,Math.min(height*length,limit),distant);
    const width=(.86+.36*sizeRoll+.28*gleam)*(1+.82*focus+.24*mapped)*(1+distant*(.04+.26*nearLayer));
    const shadow=1-.7*caption*(1-smoothstep(.45,1.18,Math.hypot(px/.23,(py-.78)/.19)));
    const vx=px*ratio-leadX,vy=py-leadY;
    const along=Math.max(0,Math.min(trace,axisX*vx+axisY*vy));
    const gap=Math.hypot(vx-along*axisX,vy-along*axisY);
    const protect=.075+.925*smoothstep(.043,.265,gap);
    const current=.38+.22*pass+.16*nearLayer+.25*crest+.39*gleam;
    const power=(.51+.42*gainRoll+.94*gleam+.39*crest)*(.87+.24*smoothstep(1,5,radius)+.14*inner)
      *(1+1.19*focus+.29*mapped)*(.27+.73*smoothstep(0,.027,edge))*shadow*lerp(1,protect*current,distant);
    const tailDepth=d-az*tail;
    const len=Math.hypot((px-(a+ax*tail)/(tailDepth*u))*640,(py-(b+ay*tail)/(tailDepth*v))*360);
    const flux=power*width*Math.min(65,len)/Math.sqrt(1+.018*len);
    rays.push({x:dx,z:dz,head,tail,hue,width,power,key,windX,windZ,px,py,flux,gleam});
  };
  // 先留下本次六个真实落区，中心由独立的主箭负责，不重复添加。
  if(cam.nominal<100){
    const sites=scars('end');
    // 最后留在左侧画幅内的是东南岛。优先保留，避免另外一束出画时忽然换到这座岛。
    for(const i of [2,1,3,4,5]){
      const {x,z}=sites[i];
      add(x+cx,z+cz,hash(x,z,0),i/10,i);
    }
  }
  const floor=Math.max(8,Math.sqrt((right-left)*(front-back)/5000000));
  for(let step=8192;step>=floor&&rays.length<count;step/=2){
    const start=rays.length;
    const x1=Math.floor(right/step),z1=Math.floor(front/step);
    for(let j=Math.floor(back/step);j<=z1;j++)for(let i=Math.floor(left/step);i<=x1;i++){
      const seed=hash(i,j,step);
      const x=(i+.055+.89*(seed&65535)/65536)*step;
      const z=(j+.055+.89*(seed>>>16)/65536)*step;
      if(x<left||x>right||z<back||z>front)continue;
      const id=hash(j,i,step+11);
      add(x,z,id,hash(i,j,step+23)/4294967296,-1);
    }
    if(rays.length>count&&start<count){
      const extra=rays.splice(start);
      extra.sort((a,b)=>a.key-b.key);
      for(let i=0;i<count-start;i++)rays.push(extra[i]);
    }
  }
  if(rays.length<count)throw new Error('可见污染地上的光雨候选不足，需细化落点取样');
  rays.length=count;
  return rays;
}

// 不减支数。先把扇入同一小片画幅的亮度双线性分摊给四邻，再用局部总量压住泛光，
// 同时给少数箭尖留出高光。屏幕网格只参与测光，不参与落点或时间。
function meter(rays:Ray[],nominal:number){
  const amount=smoothstep(36,710,nominal);
  if(amount<=0)return;
  const luma=new Float32Array(42*25);
  const sample=(r:Ray,write:boolean)=>{
    const x=(r.px+1)*20+.5,z=(r.py+1)*11.25+.5;
    const i=Math.floor(x),j=Math.floor(z),k=i+j*42;
    const u=x-i,v=z-j;
    if(write){
      luma[k]+=r.flux*(1-u)*(1-v);luma[k+1]+=r.flux*u*(1-v);
      luma[k+42]+=r.flux*(1-u)*v;luma[k+43]+=r.flux*u*v;
    }else{
      const pressure=lerp(lerp(luma[k],luma[k+1],u),lerp(luma[k+42],luma[k+43],u),v)/1024;
      const gain=(.78+.27*r.gleam)/Math.pow(1+.78*pressure,.76);
      r.power*=lerp(1,gain,amount);
    }
  };
  for(const ray of rays)sample(ray,true);
  for(const ray of rays)sample(ray,false);
}
export const rainStride=10;
export function endRainFrame(sec:number,rows=180){
  const field=atlas??=readField();
  const cam=look(sec),cover=coverage(field,cam);
  const area=integrate(cam,cover,rows);
  const raw=area.infected/field.population.mean;
  const required=Math.ceil(raw);
  const lead=sec<1.4?1:0;
  const secondary=sec<0?Math.max(0,required-lead):0;
  // 稀疏区逐支画，密到单个像素无法分辨时平滑合束。每束带整支权重，余数沿序列均摊。
  const demand=secondary<=20000?secondary:Math.ceil(20000+18000*(-Math.expm1(-(secondary-20000)/18000)));
  const selected=sec<0?collect(cam,cover,demand):[];
  meter(selected,cam.nominal);
  const count=selected.length;
  const data=new Float32Array(count*rainStride);
  let represented=0,outer=0;
  for(let i=0;i<count;i++){
    const s=selected[i];
    const weight=Math.round((i+1)*secondary/count)-represented;
    // 数量降到个位时，按照最后一支还余下的覆盖份额柔和收束。
    const kept=clamp01(raw-lead-i);
    const falloff=lerp(.13,1,smoothstep(0,.94,kept))*(.42+.58*smoothstep(-.6,Math.min(8,count*.13),count-1-i));
    data.set([s.x,s.z,s.head,s.tail,s.hue,s.width,s.power*falloff,weight,s.windX,s.windZ],i*rainStride);
    represented+=weight;
    if(Math.hypot(s.x+cx,s.z+cz)>=3*ringUnit)outer+=weight;
  }
  return {area,required,lead,demand,count,represented,outer,data,halfView:cam.v,distant:smoothstep(36,710,cam.nominal)};
}
