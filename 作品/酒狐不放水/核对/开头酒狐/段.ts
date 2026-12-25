// 开头第一镜酒狐几版的核对段：带着歌和各版自己的音效，好听脚步、点脚、抬头落在哪一拍。纯模块。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { sounds as rest } from '../../场/1-教堂前/戏/开头-声音.ts';
import { cue } from '../../场/1-教堂前/戏/开头-走位.ts';
import type { SceneSound } from '../../场/1-教堂前/戏/类型.ts';
import { each, takes } from './视图.ts';
import soundTable from './声音表.生成.ts';

const secOf = (x: SceneSound) => (x.在 as { sec: number }).sec;
/** 一版的声音挪到它放的那一截，放到下一版的头就停 */
const moved = (x: SceneSound, i: number): SceneSound => ({ ...x, 在: { sec: i * each + secOf(x) }, end: { sec: Math.min((i + 1) * each, x.end && typeof x.end === 'object' && '长秒' in x.end ? i * each + secOf(x) + x.end.长秒 : Infinity) }, name: `${i}-${x.name}` });
const timeline = defineSceneTimeline({
  scene: '核对',
  events: { start: { 在: { sec: 0 } }, end: { 在: { sec: takes.length * each } } },
  sound: () => takes.flatMap((take, i) => [{ asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' } as SceneSound, ...take.sounds, ...rest.filter((x) => secOf(x) >= cue.hall && secOf(x) < each)].map((x) => moved(x, i))),
});

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
