import { it,expect } from 'vitest';
import { png } from '@engine/model/贴图.ts';
import farField from 'asset:贴图/天陨/末地分布外圈';
import { beltArea,endPopulation,halfWorld,ringUnit } from './末地规模.ts';
import { ringColonies,colonyMap } from './末地菌落.ts';
import { area,islandSurface } from './天境断面.ts';
import { dungeons,islandBoxes } from './天境方块.ts';
import { reentries,reentryPose } from './再入航迹.ts';
import { cutAt,scars } from './地壳.ts';
import { lightPeak,returnLight } from './耀变.ts';
import { distantBelts,attackArea } from './远域星雨.ts';

it('按环带、同种子外圈实测和贯穿投影求覆盖数，虚空不算陆地',()=>{
  const colony=ringColonies();
  expect(colony.portion).toBeCloseTo(.33477,4);
  expect(colonyMap(false).portion).toBeCloseTo(.33439,4);
  expect(beltArea(ringUnit)/(ringUnit**2)).toBeCloseTo(Math.PI,7);
  const n=endPopulation(png(farField).px,colony.portion);
  expect(n.belts/(4*halfWorld**2)).toBeCloseTo(.5,3);
  expect(n.footprints).toEqual([525296,430544,462592,439648,483808,430480]);
  expect(n.coverage).toBeCloseTo(.439164,6);
  expect(n.arrows).toBe(572760854);
  expect(n.arrows*n.mean).toBeGreaterThanOrEqual(n.infected);
  expect((n.arrows-1)*n.mean).toBeLessThan(n.infected);
  const chart=distantBelts();
  expect(chart.stars).toBe(Math.round(chart.area/attackArea));
  expect(chart.cells.reduce((sum,c)=>sum+c.stars,0)).toBe(chart.stars);
});

it('按天境实地取样，近处、四个次击各自有地面，地牢实物和模板相符',()=>{
  expect(dungeons).toHaveLength(7);
  const src=islandBoxes();
  let blocks=0;
  for(let n=0;n<src.length;n+=8)if(src[n+7])blocks+=src[n+3]*src[n+4]*src[n+5];
  expect(blocks).toBe(82006);
  expect(dungeons.reduce((sum,d)=>sum+d.blocks,0)).toBe(blocks);
  const {affected,land,surface}=islandSurface();
  expect(affected/land).toBeCloseTo(.995,5);
  for(const s of scars('sky')){
    const i=4*(s.x-190-area.x+(s.z-201-area.z)*area.width);
    expect(surface[i]).toBe(95+s.y);
    expect(surface[i+1]).toBe(255);
    expect(surface[i+2]).toBe(surface[i]);
  }
});
it('再入主撞点避让贯穿范围，与四次配声同帧，收尾峰值晚于流星',()=>{
  const hits=reentries.filter(shot=>!!shot.hit);
  expect(hits.map(t=>2706+Math.round((t.at-4.6)*60))).toEqual([2755,2785,2831,2859]);
  for(const t of hits){
    const [x,,z]=t.hit!;
    expect(cutAt('earth',x,z,t.at)).toBe(false);
    expect(reentryPose(t,t.at).age).toBe(0);
  }
  expect(returnLight(lightPeak)).toBe(1);
  expect(Math.round(2706+(lightPeak-4.6)*60)).toBe(2932);
  expect(returnLight(4.6+269/60)).toBe(0);
});
