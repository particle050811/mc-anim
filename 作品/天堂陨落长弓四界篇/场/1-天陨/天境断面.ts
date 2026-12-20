// 取景区间与 sourcing/extract/天境浮岛.py 一致。菌斑只附着最高自然岩土列，侧面的含矿断口和银殿仍用原皮。
import { faces,islandBoxes } from './天境方块.ts';
import { cutTime,scars } from './地壳.ts';
import { locations } from './地形.ts';
import type { V3 } from '@engine/core/坐标.ts';

export const area={x:-704,z:-768,width:1040,height:1136};
export const center=locations.sky.center;
const {x:x0,z:z0,width,height}=area;
const tileIndex=(x:number,z:number)=>x-x0+(z-z0)*width;
const erode=(n:number)=>{
  const u=Math.imul(n^(n>>>15),0x735a2d97);
  const v=Math.imul(u^(u>>>15),0x735a2d97);
  return ((v^(v>>>15))>>>0)/4294967296;
};

// 红色通道为裸地高度，绿色为菌膜，蓝色为不含云的树冠与建筑高度。取样与相机无关。
// 每两百列留一格未受侵蚀的草皮。按无序格号的排列抽取，不让整列规则条纹穿过空岛。
export function islandSurface(){
  const src=islandBoxes(),surface=new Uint8Array(width*height*4);
  let land=0,clouds=0;
  for(let n=0;n<src.length;n+=8){
    const f=faces[src[n+6]],y=src[n+1]+src[n+4];
    const cloud=f.kind===4,stone=src[n+7]===0&&(f.kind===1||f.kind===2);
    for(let z=src[n+2];z<src[n+2]+src[n+5];z++)
      for(let x=src[n];x<src[n]+src[n+3];x++){
        const i=4*tileIndex(x,z);
        if(stone&&surface[i]<y){if(!surface[i])land++;surface[i]=y;}
        if(!cloud&&f.kind!==5)surface[i+2]=Math.max(surface[i+2],y);
        if(cloud)surface[i+3]=Math.max(surface[i+3],y);
      }
  }
  const wanted=Math.round(land*.005);
  let healthy=0;
  // 容器长 1040×1136。步幅与总数互素，单次循环覆盖全域。
  for(let j=0;j<width*height;j++){
    const i=4*((j*65537+3359)%(width*height));
    if(surface[i+3]>surface[i+2])clouds++;
    if(!surface[i])continue;
    if(healthy<wanted&&erode(i)<.018)healthy++;
    else surface[i+1]=255;
  }
  return {surface,land,clouds,affected:land-healthy};
}

const sites=scars('sky');
// 以坐标为锚挑选裂面。一片内的树冠、地基、柱廊同转同落，近处冲击则以实测的波前逐列剥离。
export function plateAt(x:number,y:number,z:number,tag:number){
  const a=Math.floor((x+center[0])/8)*8+4,b=Math.floor((z+center[2])/8)*8+4;
  const wobble=5*Math.sin(a*.051+b*.038);
  const step=tag===2?24:tag?32:64;
  const gx=(Math.floor((a+wobble)/step)+.5)*step-center[0];
  const gz=(Math.floor((b+6*Math.sin(a*.062-b*.048))/step)+.5)*step-center[2];
  const seed=erode((gz*2+9000)*4111+gx*2);
  const born=2.33+Math.hypot(gx,gz)*.00116+.39*seed;
  const py=tag===2?5:tag===3?9:-35;
  const breakAt=cutTime('sky',x,z);
  if(!Number.isFinite(breakAt))return [gx,py,gz,born,seed,0,0,0] as const;
  let nearest=sites[0],d=Infinity;
  for(const s of sites){
    const d1=Math.hypot(x-s.x,z-s.z);
    if(d1<d){d=d1;nearest=s;}
  }
  const q=erode((x*2+2048)*877+(z*2+1105)*1217+Math.round(y*177));
  return [x,y,z,breakAt,q,(x-nearest.x)/(d+.1),(z-nearest.z)/(d+.1),1] as const;
}

type Crop={from:V3;to:V3;pivot:V3};
export function islandBatch(crop?:Crop){
  const src=islandBoxes(),count=crop?0:src.length/8;
  const from=crop?.from??[x0,0,z0],to=crop?.to??[x0+width,256,z0+height],offset=crop?.pivot??center;
  const indices:number[]=[];
  if(crop)for(let n=0;n<src.length;n+=8){
    if(src[n]>=to[0]||src[n+1]>=to[1]||src[n+2]>=to[2]||src[n]+src[n+3]<=from[0]||
      src[n+1]+src[n+4]<=from[1]||src[n+2]+src[n+5]<=from[2])continue;
    indices.push(n);
  }
  const size=crop?indices.length:count;
  const attr=()=>new Float32Array(size*4);
  const site=attr(),extent=attr(),skin=attr(),slab=attr(),burst=attr();
  for(let i=0;i<size;i++){
    const n=crop?indices[i]:i*8;
    const f=faces[src[n+6]];
    for(let j=0;j<3;j++){
      const start=Math.max(src[n+j],from[j]);
      const span=Math.min(to[j],src[n+j]+src[n+j+3])-start;
      const scale=j===1?f.thin:1;
      extent[4*i+j]=span*scale;
      site[4*i+j]=start+span*.5*scale-offset[j];
    }
    site[4*i+3]=src[n+7];
    extent[4*i+3]=f.kind;
    skin.set([f.side,f.top,f.below,src[n+6]],4*i);
    if(crop)continue;
    const data=plateAt(site[4*i],site[4*i+1],site[4*i+2],src[n+7]);
    for(let j=0;j<4;j++){
      slab[4*i+j]=data[j];
      burst[4*i+j]=data[j+4];
    }
  }
  return {site,extent,skin,slab,burst};
}
