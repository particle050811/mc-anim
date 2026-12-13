import { expect, it } from 'vitest';
import { cutAt, cuts, cutTime, earthLights, forestDrills, ejectaSites, scarCapacity, scars, waveDelay, waveRadius } from './地壳.ts';
import { endRainSites } from './末地远雨点.ts';
import { rainSites } from './雨点.ts';
import timeline, { scoreIn } from './时间线.ts';

it('血月高音固定在原曲起势，低频和壳片随后到达',()=>{
  expect(timeline.events.rupture.sec+scoreIn).toBeCloseTo(58,6);
  expect(timeline.events.loose.sec).toBeLessThan(timeline.events.escape.sec);
  expect(timeline.events.escape.sec).toBeLessThan(timeline.events.rupture.sec);
});

it('末地远景落点与近地镜头共用原点，排除重复的地表列',()=>{
  const sites=[...rainSites('end'),...endRainSites()];
  expect(new Set(sites.map(([x,,z])=>x+','+z)).size).toBe(sites.length);
  expect(sites.length).toBeGreaterThan(10000);
});

it('四界冲击面经过碎块的格心时才抛起该格，末地能贯穿大于十七区块宽的岛群',()=>{
  const realmList=['nether','end','sky','earth'] as const;
  for(const realm of realmList){
    const sites=scars(realm);
    expect(sites[0].at).toBe(1.4);
    expect(sites.length).toBeLessThanOrEqual(scarCapacity);
    const [floor,top]=realm!=='earth'?[0,255]:[-64,319];
    expect(cuts(realm).every(({from,to})=>from[1]===floor&&to[1]===top)).toBe(true);
    expect(cutTime(realm,0,0)).toBeCloseTo(1.4,6);
    expect(cutTime(realm,4096,4096)).toBe(Infinity);
    expect(cuts(realm).every(({from,to})=>from.every((v,i)=>v<=to[i]))).toBe(true);
    for(const hole of sites){
      const sampled=ejectaSites(realm,hole);
      expect(sampled.length).toBeGreaterThan(0);
      const before=realm==='earth'?-1.7:1.39;
      expect(sampled.every(([x,,z])=>!cutAt(realm,x,z,before)&&cutAt(realm,x,z,realm==='earth'?5.1:3.6))).toBe(true);
      const worst=Math.max(...sampled.map(([x,,z])=>{
        const d=Math.hypot(x-hole.x,z-hole.z);
        const t=hole.at+waveDelay(realm,hole,d);
        return Math.abs(waveRadius(realm,hole,t)-d);
      }));
      expect(worst).toBeLessThan(1e-6);
    }
  }
  expect(scars('earth')[0].r).toBeGreaterThanOrEqual(205);
  expect(scars('earth').slice(1).every(s=>s.at<0)).toBe(true);
  expect(scars('end').every(s=>s.r*2>17*16)).toBe(true);
});

it('三界主落点在触地后一帧掀开近身地表，余波到达外围前保留原地形',()=>{
  for(const realm of ['nether','end','sky'] as const){
    const main=scars(realm)[0];
    const next=main.at+1/60;
    expect(waveRadius(realm,main,main.at)).toBe(0);
    expect(cutTime(realm,2,0)).toBeLessThan(next);
    expect(cutTime(realm,8,0)).toBeGreaterThan(next);
    expect(waveDelay(realm,main,waveRadius(realm,main,next))).toBeCloseTo(1/60,6);
  }
});

it('星图的每一束都是林地的同一个贯穿口，伸到基岩，不能提前或重新命中',()=>{
  const boxes=cuts('earth');
  expect(earthLights.length).toBe(699);
  expect(new Set(earthLights.map(p=>p.x+','+p.z)).size).toBe(earthLights.length);
  const forestStart=timeline.events.earth.sec-timeline.events.radar.sec;
  for(const [i,p] of forestDrills.list.entries()){
    const hit=earthLights[i];
    expect(hit.start+hit.fall-forestStart).toBeCloseTo(p.at,6);
    const frame=Math.ceil(p.at*60-1e-6);
    expect(cutTime('earth',p.x,p.z)).toBeCloseTo(p.at,6);
    expect(cutAt('earth',p.x,p.z,(frame-1)/60)).toBe(false);
    expect(cutAt('earth',p.x,p.z,frame/60)).toBe(true);
    expect(cutAt('earth',p.x,p.z,4.6)).toBe(true);
    const x=7966+p.x,z=-5496+p.z;
    expect(boxes.filter(box=>x>=box.from[0]&&x<=box.to[0]&&z>=box.from[2]&&z<=box.to[2]&&
      box.from[1]===-64&&box.to[1]===319)).toHaveLength(1);
  }
  expect(cutAt('earth',0,0,83/60)).toBe(false);
  expect(cutAt('earth',0,0,84/60)).toBe(true);
});
