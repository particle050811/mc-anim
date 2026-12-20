import { expect, it } from 'vitest';
import { cueGainAt } from '@engine/段/音量包络.ts';
import { segFps } from '@engine/段/段定义.ts';
import forge from '../../段/1-无尽锻造/段.ts';
import witch from '../../段/1-星之魔女/段.ts';
import ascent from '../../段/1-击穿血月/段.ts';
import nether from '../../段/1-下界燃烧/段.ts';
import rings from '../../段/1-末地沸腾/段.ts';
import island from '../../段/1-外岛坠星/段.ts';
import sky from '../../段/1-天堂陨落/段.ts';
import daybreak from '../../段/1-重见天日/段.ts';
import timeline, {scoreIn} from './时间线.ts';

it('八个窗口共用同一首原速音乐，片头片尾之外不按爆点调整增益',()=>{
  const gain=new Set<number>();
  let count=0;
  for(const segment of [forge,witch,ascent,nether,rings,island,sky,daybreak]){
    const start=segment.sceneWindow.startSec;
    const score=segment.sound?.filter(cue=>cue.asset?.startsWith('配乐/'));
    expect(score).toHaveLength(1);
    const clip=score![0];
    if(!clip.asset)throw new Error('配乐切片丢失');
    expect(clip.速率??1).toBe(1);
    expect(clip.入点秒).toBeCloseTo(scoreIn+start+clip.sec,6);
    for(let frame=0;frame<Math.round(segment.sec*segFps);frame++){
      const time=frame/segFps;
      if(start+time<.84||start+time>38.05)continue;
      expect(time).toBeGreaterThanOrEqual(clip.sec);
      expect(time).toBeLessThan(clip.sec+clip.长秒);
      gain.add(cueGainAt(clip,time-clip.sec));
      count++;
    }
  }
  expect(count).toBeGreaterThan(37*segFps);
  expect(gain.size).toBe(1);
  expect(Math.min(...gain)).toBeGreaterThan(0);
});

it('爆声只在自己的声轨上调，首个壳裂、远爆和四界触地各有一个准点的主声',()=>{
  const events=timeline.events;
  for(const [layer,lead,sec] of [
    ['血月轰裂',.37,events.rupture.sec],
    ['岩海崩腾',.4,events.nether.sec+1.4],
    ['环带闷雷',0,events.rings.sec+1.39],
    ['空岛炸裂',.4,events.endIsland.sec+1.4],
    ['晶岩破空',.4,events.sky.sec+1.4],
    ['山林轰塌',.4,events.daybreak.sec+1.4],
  ] as const){
    const sounds=timeline.sound!.filter(cue=>cue.asset==='音效/天陨/'+layer);
    expect(sounds).toHaveLength(1);
    expect(sounds[0].startSec+lead).toBeCloseTo(sec,7);
    expect(sounds[0].peakDb).toBeUndefined();
  }
});
