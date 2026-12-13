import { expect, it } from 'vitest';
import { cueGainAt } from '@engine/段/音量包络.ts';
import { segFps } from '@engine/段/段定义.ts';
import timeline, {scoreIn, exhibitClock, castingTime, poseOrigin, handoverSec, loreStart, loreEnd, receiveSec, grasp} from './时间线.ts';
import forge from '../../段/1-无尽锻造/段.ts';
import witch from '../../段/1-星之魔女/段.ts';
import escape from '../../段/1-击穿血月/段.ts';
import radar from '../../段/1-实景星图/段.ts';
import earth from '../../段/1-林地贯穿/段.ts';
import roof from '../../段/1-基岩穹顶/段.ts';
import nether from '../../段/1-下界燃烧/段.ts';
import rings from '../../段/1-末地沸腾/段.ts';
import endIsland from '../../段/1-外岛坠星/段.ts';
import turn from '../../段/1-天河折返/段.ts';
import sky from '../../段/1-天堂陨落/段.ts';
import daybreak from '../../段/1-重见天日/段.ts';

import afterlight from '../../段/1-日照余音/段.ts';

const windows=[forge,witch,escape,radar,earth,roof,nether,rings,endIsland,turn,sky,daybreak,afterlight];
const cuts=[0,330,669,1029,1218,1494,1569,1785,2121,2337,2427,2742,3012,3282];

it('全片按四界的十三段窗口取样，首个采样和每段时长都与预混一致',()=>{
  let samples=0;
  expect(windows.length).toBe(cuts.length-1);
  for(const [index,segment] of windows.entries()){
    const start=cuts[index]/segFps;
    expect(segment.sceneWindow.startSec).toBeCloseTo(start,7);
    expect(segment.sec*segFps).toBeCloseTo(cuts[index+1]-cuts[index],7);
    expect(segment.sound).toHaveLength(1);
    const clip=segment.sound![0];
    if(!clip.asset)throw new Error('预混必须使用带入点的音频资产');
    expect(clip.asset).toBe('配乐/天陨四界预混');
    expect(clip.sec).toBeCloseTo(0,7);
    expect(clip.入点秒??0).toBeCloseTo(start,7);
    expect(clip.长秒).toBeCloseTo(segment.sec,7);
    expect(clip.速率??1).toBe(1);
    expect(clip.fadeOutSec??0).toBe(0);
    expect(Math.round((clip.入点秒??0)*48000)).toBe(samples);
    samples+=Math.round(clip.长秒*48000);
    for(let i=0;i<cuts[index+1]-cuts[index];i++)expect(cueGainAt(clip,i/segFps)).toBe(1);
  }
  expect(samples).toBe(2625600);
});
it('高音、岩顶和六次重击保留片内时标',()=>{
  const e=timeline.events;
  expect(e.rupture.sec+scoreIn).toBeCloseTo(58,7);
  for(const [n,f] of [
    ['loose',645],['rupture',879],['forestImpact',1302],['breach',1521],
    ['lavaImpact',1653],['wave',1989],['islandImpact',2205],['gateImpact',2511],
  ] as const)expect(e[n].sec*segFps).toBeCloseTo(f,7);
});

it('银河读完面板才原位接弓，交接和离弦都对齐原镜头',()=>{
  expect(handoverSec*segFps).toBe(330);
  expect(castingTime(handoverSec)).toBe(poseOrigin);
  expect([loreStart,loreEnd,receiveSec].map(t=>Math.round(t*segFps))).toEqual([350,535,550]);
  expect(castingTime(receiveSec)).toBe(grasp);
  expect(exhibitClock(462/60)-exhibitClock(366/60)).toBeCloseTo(162/60,7);
  expect(exhibitClock(484/60)).toBeCloseTo(receiveSec,7);
  expect(exhibitClock(645/60)).toBeCloseTo(11.85,7);
  for(let f=330;f<669;f++){
    const t=exhibitClock(witch.sceneWindow.startSec+(f-330)/segFps);
    const dt=castingTime(exhibitClock((f+1)/segFps))-castingTime(t);
    expect(dt).toBeGreaterThan(0);
    expect(dt).toBeLessThan(1.65/segFps);
    expect(castingTime(t)>=grasp).toBe(f>=484);
    if(t>=11.75)expect(castingTime(t)).toBe(t);
  }
});
