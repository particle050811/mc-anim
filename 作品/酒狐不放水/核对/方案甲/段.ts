// 方案甲「狐火跑单」核对段：掏出终端到刀到手（第 20～31 小节），带着歌看拍子。场里的秒就是歌里的秒。纯模块。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { barAt as b } from '../../配乐/雨爱.ts';
import { sounds } from './声音.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({
  scene: '核对',
  events: { start: { 在: { sec: b(20) } }, end: { 在: { sec: b(31) } } },
  sound: () => [{ asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' }, ...sounds],
});

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
