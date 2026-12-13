import { expect,it } from 'vitest';
import { segFps } from '@engine/段/段定义.ts';
import witch from '../../段/1-星之魔女/段.ts';
import closing from '../../段/1-日照余音/段.ts';
import { previewAt,durationSec,editions } from './机位表.ts';

it('每款试镜完整复用正片两个段，交接、释放和片尾均取同一机位',()=>{
  const start=Math.round(witch.sec*segFps),end=start+Math.round(closing.sec*segFps);
  expect(end).toBeLessThan(durationSec*segFps);
  for(const [slot,name] of editions.entries()){
    const origin=durationSec*slot;
    for(const frame of [0,60,153,154,300,315,start-1,start,start+140,end-1,end]){
      const shot=previewAt(origin+frame/segFps);
      expect(shot.edition).toBe(name);
      expect(shot.view).toBe(frame<start?'cast':frame<end?'closing':'studio');
      expect(shot.startSec+shot.sec).toBeCloseTo(origin+frame/segFps,9);
      expect(shot.sec).toBeCloseTo((frame-(frame<start?0:frame<end?start:end))/segFps,9);
    }
  }
});

it('封面保留原来的三种构图，同系列图标只占末帧',()=>{
  for(let slot=0;slot<editions.length;slot++){
    const origin=durationSec*slot;
    for(const frame of [716,717,718]){
      const shot=previewAt(origin+frame/segFps);
      expect(shot.view).toBe('cover');
      expect(shot.sec).toBeCloseTo((frame-716)/segFps,8);
    }
    expect(previewAt(origin+719/segFps).view).toBe('lineup');
  }
});
