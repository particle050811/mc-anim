import { it,expect } from 'vitest';
import { pillarDuration,pillarLens } from './星图机位.ts';
import { shots,islandArrowHeight } from './地形.ts';
import { alignGround,startHeight,incoming } from './星图出画.ts';
import { catalogue } from './材料.ts';
import { parts,latch,scrollAt } from '../../段/1-无尽锻造/装配.ts';

it('十个弓臂和七件同材弦各占一格；最后一格进入时结尾七行完整可读',()=>{
  expect(new Set(parts.map(p=>catalogue[p.id].material)).size).toBe(12);
  expect(parts.filter(p=>catalogue[p.id].material==='polychrome_alloy#shined'&&catalogue[p.id].traits.length)).toHaveLength(7);
  expect(parts.filter(p=>catalogue[p.id].name.endsWith('弓臂')).length).toBe(10);
  const hand=[...parts].sort((a,b)=>latch(a)-latch(b));
  for(const [i,p] of hand.entries())expect(scrollAt(latch(p))).toBeCloseTo(Math.max(0,Math.min(i,10)-6+(i===17?1:0)),6);
  expect(hand.at(-1)?.id).toBe('C');
});
it('从星图到林地时共用同一投影，主光高度和接缝速度连续',()=>{
  const a=pillarLens(pillarDuration),b=shots('earth',0);
  expect(a).toEqual(b);
  const altitude=(s:number)=>islandArrowHeight(alignGround(s));
  expect(altitude(0)).toBeCloseTo(startHeight,8);
  expect((altitude(0)-altitude(.00001))/.00001).toBeCloseTo(incoming.rise*3*.945*1.38/2.52,2);
  for(let n=0;n<1400;n++)expect(altitude((n+1)/1000)).toBeLessThan(altitude(n/1000));
  for(let f=74;f<=84;f++)expect(alignGround(f/60)).toEqual(f/60);
});
it('天境从银殿高空一镜直抵菌丘，跨段镜头不停顿、不翻仰',()=>{
 const exact=shots('sky',0),prior=shots('sky',-1/60);
 const drift=Math.hypot(...exact.eye.map((x,i)=>x-prior.eye[i]));
 const step=shots('sky',1/60);
 const next=Math.hypot(...exact.eye.map((x,i)=>step.eye[i]-x));
 expect(drift).toBeGreaterThan(2);
 expect(drift/next).toBeGreaterThan(.85);
 expect(drift/next).toBeLessThan(1.21);
 for(let f=-90;f<=84;f++){
   const {eye,target}=shots('sky',f/60);
   expect(eye[1]-target[1]).toBeGreaterThan(7);
 }
});
