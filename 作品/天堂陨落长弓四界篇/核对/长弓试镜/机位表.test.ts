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

it('同系列图标紧接旋转展示，只占每组末帧',()=>{
  for(let slot=0;slot<editions.length;slot++){
    const origin=durationSec*slot;
    expect(previewAt(origin+718/segFps).view).toBe('studio');
    expect(previewAt(origin+719/segFps).view).toBe('lineup');
  }
});
