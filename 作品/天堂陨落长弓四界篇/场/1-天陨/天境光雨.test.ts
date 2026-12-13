import { expect,it } from 'vitest';
import { islandSurface } from './天境断面.ts';
import { distantBatch } from './天境远岛.tsx';
import { islandTargets,summitRain,skyDemand,skyFootprint,skyReach,rainFrame } from './天境光雨.tsx';
import { scars,scarContains } from './地壳.ts';

it('天境按感染地表与实际贯穿面积派箭，合列和燃烧碎块都不派额外的箭',()=>{
  const map=islandSurface();
  const field=summitRain(distantBatch(),map.surface,true);
  expect(skyFootprint).toBeCloseTo(64316.8,6);
  expect(skyDemand(map.affected)).toBe(scars('sky').length);
  expect(field.arrows.length).toBeGreaterThan(skyDemand(map.affected+field.infected));
  const hits=scars('sky');
  expect(field.arrows.some(a=>hits.some(s=>scarContains('sky',s,a.cap.x,a.cap.z)))).toBe(false);
  for(const [t,area,n] of [[-1.45,527194,9],[-.75,249477,4],[0,19049,1],[209/60,2184477,34]]){
    const shot=rainFrame(field,t);
    expect(shot.infected).toBe(area);
    expect(shot.expected).toBe(n);
    if(t===-1.45)expect(shot.count).toBeLessThan(40);
    if(t===0)expect(shot.count).toBe(0);
    if(t===209/60)expect(shot.count).toBeGreaterThan(n);
  }
});

it('同一击可带走邻近小岛，独立的岛仍然保留落点，已被主击覆盖的地表不再派箭',()=>{
  const point=(x:number,z:number,area:number)=>({x,y:0,z,n:-1,area});
  const sample=[point(0,0,80),point(850,40,500),point(940,52,35),point(930,80,28),point(1270,65,87)];
  const chosen=islandTargets(sample);
  expect(chosen.length).toBe(2);
  expect(chosen.reduce((s,p)=>s+p.area,0)).toBe(650);
  for(const p of sample.slice(1)){
    expect(chosen.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<=skyReach)).toBe(true);
  }
});
