// 12 月 13 日，末地约三成陆地寄染。用实际岛岸面积加权，不计环间虚空。
// 环带、近域的菌落按各自的世界坐标固定。近域按格顶采样，在相机移动和落地后仍沿用同一份分布。
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { endCoast, islandCoverage } from './岛影.ts';
import { scars } from './地壳.ts';

const target=.334;
const direction=mulberry32(3241213);
const noise=Float32Array.from({length:256*256},()=>direction()-.5);
function value(x:number,z:number,s:number){
  const u=x/s,v=z/s,i=Math.floor(u),j=Math.floor(v);
  const a=smoothstep(0,1,u-i),b=smoothstep(0,1,v-j);
  const sample=(x:number,y:number)=>noise[((y&255)<<8)+(x&255)];
  return (1-b)*((1-a)*sample(i,j)+a*sample(i+1,j))+b*((1-a)*sample(i,j+1)+a*sample(i+1,j+1));
}
function gradient(x:number,z:number){
  const dx=6*value(x+123,z,14),dz=7*value(x,z-66,9);
  return .61*value(x+dx,z+dz,19)+.42*value(x-dz,z+dx,6)+.23*value(x,z,2)+.1*value(x,z,1);
}
export function colonyMap(macro:boolean){
  const {x,y,width,height,step}=endCoast;
  const w=macro?768:width,h=macro?768:height;
  const coast=macro?null:islandCoverage(), land=new Uint8Array(w*h);
  const data=new Float32Array(w*h);
  const hist=new Uint32Array(4096);
  const sites=scars('end');
  let sum=0;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=i+j*w;
    if(coast){
      land[k]=coast[k];
      const east=x+(i+.5)*step-1268.5,south=-y-(j+.5)*step-190.5;
      const spread=sites.reduce((d,s)=>Math.min(d,((east-s.x)**2+(south-s.z)**2)/(s.r*s.r)),4);
      const hub=1-smoothstep(.017,.77,spread);
      data[k]=gradient(i,j)+.49*hub+.78*(1-smoothstep(.0,.05,spread));
    }else{
      const square=((i+.5-w*.5)**2+(j+.5-h*.5)**2)/(w/16)**2;
      land[k]=Math.floor(square)%2===0&&square<64?1:0;
      data[k]=gradient(i+233,j-71);
    }
    sum+=land[k];
    hist[Math.max(0,Math.min(4095,Math.round(1500+1500*data[k])))] += land[k];
  }
  let last=4095,area=0;
  while(last>0&&area<sum*target)area+=hist[last--];
  const threshold=(last+.5-1500)/1500;
  const bytes=Uint8Array.from(data,v=>Math.round(Math.max(0,Math.min(255,127.5+(v-threshold)*581))));
  const portion=bytes.reduce((a,b,i)=>a+(b>=128?land[i]:0),0)/sum;
  return {bytes,w,h,portion};
}
let islands:ReturnType<typeof colonyMap>|undefined,rings:ReturnType<typeof colonyMap>|undefined;
export function ringColonies(){
  return rings??=colonyMap(true);
}
export function endMask(macro=false){
  const {bytes,w,h}=macro?ringColonies():(islands??=colonyMap(false));
  const t=new T.DataTexture(bytes,w,h,T.RedFormat);
  t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  t.generateMipmaps=true;
  if(macro)t.wrapS=t.wrapT=T.RepeatWrapping;
  t.needsUpdate=true;
  return t;
}
export const coastNormal=/* glsl */`
uniform sampler2D infectionExtent;
float landInfection(vec2 bed){
  vec2 cell=vec2(1268.5,190.5)+bed;
  vec2 uv=(vec2(cell.x,-cell.y)-vec2(${endCoast.x}.,${endCoast.y}.))/vec2(${endCoast.width*endCoast.step}.,${endCoast.height*endCoast.step}.);
  float power=texture2D(infectionExtent,uv).r;
  return smoothstep(.40,.60,power);
}
`;
