// 两个时钟共享一个局部原点。相机沿慢放样条运动，十一处命中按实地挖除时间推进。
import { useBypassTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { CrossingStars, groupMix, skyMix, starMix } from './跨星.tsx';
import { ScanFigures } from './主界星图.tsx';
import { PillarVeil, pillarBeat, pillarClock, pillarDuration, worldReveal } from './彩柱.tsx';
import { locations } from './地形.ts';
import { flightPack } from './地形包.ts';

const intact:LandmarkCutout[]=[];
function Relief({sec,duration,showLight}:{sec:number;duration:number;showLight:boolean}){
  // 只读取穿云大包的地表粗图。实地体素仍由原来的小包和它的挖框独立负责。
  const terrain=useBypassTerrain(flightPack,intact);
  if(!terrain)return null;
  if(terrain.origin.some((v,i)=>v!==locations.earth.origin[i]))throw new Error('雷达地形原点与林地不一致');
  return <ScanFigures sec={pillarClock(sec,duration)} chart={skyMix(sec)} trails={groupMix(sec)}
    leader={showLight?starMix(sec):0} coarse={terrain.coarse}
    beat={pillarBeat(sec,duration)} reveal={worldReveal(sec,duration)}/>;
}

export function WorldPrisms({sec,duration=pillarDuration,mist=true,showLight=true}:{
  sec:number; duration?:number; mist?:boolean; showLight?:boolean;
}){
  return <>
    <CrossingStars sec={sec} primary={showLight}/>
    <Relief sec={sec} duration={duration} showLight={showLight}/>
    <PillarVeil sec={sec} duration={duration} terrainMix={worldReveal(sec,duration)} mist={mist}/>
  </>;
}
