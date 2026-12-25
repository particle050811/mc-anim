// 开头第二镜核对段：几版接着放，每版带自己的音效和同一截歌。纯模块。
import { defineSceneTimeline, windowSeg } from '@engine/段/窗口段.ts';
import { settleCrowd } from '../../场/1-教堂前/叠响.ts';
import { sounds as yardSounds } from '../../场/1-教堂前/戏/开头-声音.ts';
import type { SceneSound } from '../../场/1-教堂前/戏/类型.ts';
import soundTable from './声音表.生成.ts';
import { span, takes, totalSec } from './视图.ts';

const secOf = (s: SceneSound) => ('sec' in s.在 && typeof s.在.sec === 'number' ? s.在.sec : -1);
/** 一版里落在这几秒的音效，挪到这一版放的地方 */
const sounds = () => takes.flatMap(({ name, cut, start }): SceneSound[] => [
  { asset: '配乐/战斗/雨爱DJ', 在: { sec: start }, 入点秒: span.from, end: { 长秒: span.sec }, loudness: -16, name: `雨爱-${name}` },
  ...settleCrowd([...yardSounds, ...cut.sounds]).filter((s) => secOf(s) >= span.from && secOf(s) < span.from + span.sec).map((s) => ({ ...s, 在: { sec: secOf(s) - span.from + start }, name: `${s.name}-${name}` })),
]);
const timeline = defineSceneTimeline({ scene: '核对', events: { start: { 在: { sec: 0 } }, end: { 在: { sec: totalSec } } }, sound: sounds });

export default windowSeg(timeline, { start: 'start', end: 'end', soundTable });
