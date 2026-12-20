import { expect, it } from 'vitest';
import { cuts, earthStrikeAreas, scarContains, scars } from './地壳.ts';
import { contactTime, earthLights, incomingStar } from './林地落点.ts';
import { attackArea, distantBelts } from './远域星雨.ts';
import { planRain, skyField } from './主界密度.ts';
import { localSpan, localSurvey, localWidth, surveyCell } from './雷达近区.ts';
import { pillarClock } from './星图机位.ts';
import { smoothstep } from '@engine/core/数学.ts';

it('雷达的十一片轮廓与实地相符，外围光箭恰在对应列开孔时触地',()=>{
  const sites=scars('earth'),mask=localSurvey();
  expect(sites).toHaveLength(11);
  expect(earthLights).toHaveLength(sites.length-1);
  const area=cuts('earth').reduce((a,b)=>a+(b.to[0]-b.from[0]+1)*(b.to[2]-b.from[2]+1),0);
  expect(mask.reduce((n,id)=>n+(id?surveyCell**2:0),0)).toBe(area);
  for(const [i,s] of sites.entries()){
    const x=Math.floor((s.x+localSpan)/surveyCell),z=Math.floor((s.z+localSpan)/surveyCell);
    expect(mask[z*localWidth+x]).toBe(i+1);
    expect(scarContains('earth',s,s.x,s.z)).toBe(true);
    if(i===0)continue;
    const ray=earthLights[i-1];
    expect(contactTime(ray)).toBeCloseTo(s.at,9);
    expect(incomingStar(ray,ray.at)).toEqual([s.x,s.y,s.z]);
    expect(incomingStar(ray,ray.at-1/60)[1]).toBeGreaterThan(s.y);
  }
});

it('大箭面积决定远区数量，每个合束的支数相加等于本帧可见配额',()=>{
  const areas=earthStrikeAreas();
  expect(attackArea).toBeCloseTo(areas.reduce((a,b)=>a+b,0)/areas.length,6);
  const belts=distantBelts(),field=skyField(belts,()=>0);
  expect(belts.cells.every(s=>s.stars>=1&&Math.abs(s.area-s.stars*attackArea)<.0001)).toBe(true);
  const counts=[.4,70/60,1.4,1.5,112/60].map(beat=>{
    const frame=planRain(field,pillarClock(beat),beat,smoothstep(1.27,1.5493,beat),1);
    expect(frame.expected).toBe(Math.round(frame.area/attackArea));
    expect(frame.allocated).toBe(frame.expected);
    expect(frame.beams.reduce((n,v)=>n+v.mass,0)).toBe(frame.visible);
    expect(frame.bundled+frame.beams.length).toBe(frame.visible);
    return frame.beams.length;
  });
  expect(counts[1]).toBeGreaterThan(counts[2]);
  expect(counts[2]).toBeGreaterThan(counts[3]);
  expect(counts[4]).toBe(0);
});
