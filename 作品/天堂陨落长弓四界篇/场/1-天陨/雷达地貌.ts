// 方块列心相对林地顶面。大包的 16 格粗图含树冠，中央叠加林地的 L0 筛选样点。
// 地图伸至地平线。只有粗图缺失的部分延续已测起伏，外推区不参与实地命中。
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { CoarseHeightMap } from '@engine/voxel/区段包.ts';
import { ejectaSites, scars } from './地壳.ts';
import { outerSites } from './扩散雨点.ts';
import { rainSites } from './雨点.ts';
import { anchor } from './地形.ts';

const step=12, inner=92, outer=106;
const half=inner+outer;
const stride=half*2+1;
const index=(x:number,z:number)=>z*stride+x;
function axis(n:number){
  const k=Math.abs(n)-inner;
  if(k<=0)return step*n;
  // 内区每 12 格一顶点。外围格距依次扩大，远界超过三十四万格。
  return Math.sign(n)*step*(inner+Math.expm1(k*.073)/Math.expm1(.073));
}

function survey(coarse?:CoarseHeightMap){
  const [cx,cy,cz]=anchor('earth');
  const sample=(x:number,z:number)=>{
    if(!coarse)return undefined;
    const i=Math.floor((x+cx-coarse.x0)/coarse.cell),j=Math.floor((-z-cz-coarse.y0)/coarse.cell);
    if(i<0||j<0||i>=coarse.nx||j>=coarse.ny)return undefined;
    const top=coarse.height[j*coarse.nx+i];
    return top===-32768?undefined:top-cy;
  };
  // 在存档中央完整的长方形内回取同源山脊。折返点缓慢错开，远处不会出现整齐的镜像地砖。
  const skirt=(x:number,z:number)=>{
    const a=x*.00051+Math.sin(.00021*z)*.57;
    const b=z*.00046+Math.sin(.00025*x)*.63;
    const u=1460*Math.sin(a)+620,v=1820*Math.sin(b);
    const major=sample(u,v)??-35,detail=sample(v*.76,u)??major;
    return .77*major+.23*detail;
  };
  return {sample,skirt};
}

export function radarSurface(coarse?:CoarseHeightMap){
  const {sample,skirt}=survey(coarse);
  const position=new Float32Array(stride*stride*3);
  const measured=new Float32Array(stride*stride);
  const weights=new Float32Array(stride*stride),sums=new Float32Array(weights.length);
  const indices=new Uint32Array((stride-1)**2*6);
  const fields=scars('earth');
  const marks=[...outerSites('earth'),...rainSites('earth'),...fields.flatMap(f=>ejectaSites('earth',f))];
  // 与主界实地一致的采样。挖除表里的落点权重更高，避免树尖把星标托离格顶。
  const add=(x:number,y:number,z:number,boost:number)=>{
    const u=x/step+half,v=z/step+half;
    for(let j=Math.max(0,Math.ceil(v-3));j<=Math.min(stride-1,v+3);j++)
      for(let i=Math.max(0,Math.ceil(u-3));i<=Math.min(stride-1,u+3);i++){
        const d=(u-i)**2+(v-j)**2,w=boost*Math.exp(-d*.55)/(.47+d),k=index(i,j);
        sums[k]+=w*y;
        weights[k]+=w;
      }
  };
  for(const [x,y,z] of marks)add(x,y,z,1);
  for(const p of fields)add(p.x,p.y,p.z,20);
  let offset=0;
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const x=axis(i-half),z=axis(j-half),k=index(i,j);
    const top=sample(x,z),valid=top!==undefined;
    const distant=top??skirt(x,z);
    // 林地里优先用现有测量，样点边缘逐渐回到原坐标粗图。
    const known=weights[k]>0?sums[k]/weights[k]:distant;
    const blend=clamp(weights[k]*2,0,1)*(1-smoothstep(870,1100,Math.max(Math.abs(x),Math.abs(z))));
    const base=lerp(distant,known,blend);
    measured[k]=valid||weights[k]>0?1:0;
    position.set([x,base,z],k*3);
    if(i+1<stride&&j+1<stride){
      indices.set([k,k+stride,k+1,k+1,k+stride,k+stride+1],offset);
      offset+=6;
    }
  }
  // 从同一张曲面查询雷达阵列的投影高度。网格内按绘制三角形插值，采样和渲染共用对角线。
  const cell=(v:number)=>{
    const a=Math.abs(v)/step;
    const u=a<=inner?a:inner+Math.log1p((a-inner)*Math.expm1(.073))/.073;
    return clamp(Math.floor(half+Math.sign(v)*u),0,stride-2);
  };
  const heightAt=(x:number,z:number)=>{
    const i=cell(x),j=cell(z),k=index(i,j);
    const p=position,u=(x-p[k*3])/(p[(k+1)*3]-p[k*3]),v=(z-p[k*3+2])/(p[(k+stride)*3+2]-p[k*3+2]);
    const a=p[k*3+1],b=p[(k+1)*3+1],c=p[(k+stride)*3+1],d=p[(k+stride+1)*3+1];
    return u+v<=1?a*(1-u-v)+b*u+c*v:d*(u+v-1)+b*(1-v)+c*(1-u);
  };
  return {position,measured,indices,heightAt};
}
