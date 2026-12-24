// 抽刀核对段：带着歌和这一段自己的音效，好听撑开、伸手、脱出、合上各落在哪一拍。场里的秒就是歌里的秒。纯模块。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { settleCrowd } from '../../场/1-教堂前/叠响.ts';
import { scene, window } from './视图.ts';
import soundTable from './声音表.生成.ts';

const timeline = defineSceneTimeline({
  scene: '核对',
  events: { start: { 在: { sec: window.from } }, end: { 在: { sec: window.to } } },
  sound: () => settleCrowd([{ asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' }, ...scene.act.sounds!]),
});

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
