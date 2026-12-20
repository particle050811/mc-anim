// Java 1.20.1 的默认边界是正方形。先扣奇数环，再以同种子的岛礁实测覆盖率和陆上寄染面积作外推。
// 远景每个像素统计一簇箭。这个数是按面积得到的演出规模，未把每支箭当成单独的渲染实例。
import { endStrikeAreas } from './地壳.ts';

export const ringUnit=8*Math.sqrt(2**31);
export const halfWorld=29_999_984;
function diskInside(r:number,edge:number){
  if(r<=edge)return Math.PI*r*r;
  if(r>=Math.SQRT2*edge)return 4*edge*edge;
  const cap=r*r*Math.acos(edge/r)-edge*Math.sqrt(r*r-edge*edge);
  return Math.PI*r*r-4*cap;
}
export function beltArea(edge:number){
  let total=0;
  for(let b=0;b*ringUnit*ringUnit<2*edge*edge;b+=2){
    total+=diskInside(Math.sqrt(b+1)*ringUnit,edge)-diskInside(Math.sqrt(b)*ringUnit,edge);
  }
  return total;
}
export function endPopulation(tiles:Uint8Array,portion:number){
  const coverage=tiles.reduce((v,a)=>v+a,0)/(255*tiles.length);
  const belts=beltArea(halfWorld);
  const footprints=endStrikeAreas();
  const mean=footprints.reduce((a,v)=>a+v,0)/footprints.length;
  const infected=belts*coverage*portion;
  const arrows=Math.ceil(infected/mean);
  return {coverage,portion,belts,footprints,mean,infected,arrows,perBelt:arrows/belts,perColony:arrows/(belts*portion)};
}
