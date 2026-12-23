// 去声音：改声音不改剩下的文本，改别的一定改；只给声音用的常量、import 一起去掉，画面也用的留着；画面自己读声音的认得出来。
import { describe, expect, it } from 'vitest';
import { isGeneratedSoundFile, readsSound, stripSound } from './去声音.ts';

const sceneText = (o: { peakDb?: number; fade?: number; cutBeat?: number } = {}) => `import { defineSceneTimeline } from "@engine/段/窗口段.ts";
import { beatAt, filmSec } from "../../演出/节拍.ts";
import { bank } from "../../演出/音效.ts";
const cut = (bar, beat, basis) => ({ 在: { sec: beatAt(bar, beat) }, basis });
const tail = { fadeOutSec: ${o.fade ?? 0.25} };
const hit = (asset, sec, peakDb) => ({ asset: \`\${bank}\${asset}\`, 在: { sec }, peakDb, ...tail });
const walk = [1, 2].map((bar) => [bar, "step"]);
var stdin_default = defineSceneTimeline({
  scene: "1-场",
  duration: filmSec,
  events: { filmStart: { 在: { sec: 0 } }, thunder: cut(${o.cutBeat ?? 3}, 1, "雷") },
  sound: [hit("雷", beatAt(3, 1), ${o.peakDb ?? -6}), ...walk.map(([bar, step]) => hit(step, beatAt(bar, 1), -19))],
  gainAutomation: [{ asset: "配乐", points: [[0, 1], [2, ${o.fade ?? 0.25}]] }]
});
export {
  stdin_default as default
};
`;

describe('去掉声音定义', () => {
  it('改响度、淡出、增益曲线，剩下的一样；改事件的时刻不一样', () => {
    const base = stripSound(sceneText());
    expect(stripSound(sceneText({ peakDb: -20, fade: 1.5 }))).toBe(base);
    expect(stripSound(sceneText({ cutBeat: 4 }))).not.toBe(base);
  });

  it('只给声音用的常量、函数、import 一起去掉（隔几层也去），事件用着的留着', () => {
    const rest = stripSound(sceneText());
    for (const gone of ['sound', 'gainAutomation', 'hit', 'tail', 'walk', 'bank', '音效.ts']) expect(rest).not.toContain(gone);
    for (const kept of ['beatAt', 'filmSec', 'cut(3, 1', '节拍.ts', '窗口段.ts', 'defineSceneTimeline({']) expect(rest).toContain(kept);
  });

  it('同一条 import 里只去掉声音用的那个名字；导出的、本来就没人用的留着', () => {
    const text = (extra: string) => `import { windowSeg } from "@engine/段/窗口段.ts";
import timeline from "../时间线.ts";
import soundTable from "./声音表.生成.ts";
import { packs, footsteps } from "./镜头.ts";
import unused from "./没人用.ts";
export const shared = [${extra}];
export default windowSeg(timeline, { start: "a", end: "b", terrain: packs, soundTable, excludeSceneSound: ["风"], sound: () => [footsteps, shared] });
`;
    const rest = stripSound(text('1'));
    expect(rest).toContain('import { packs } from "./镜头.ts"');
    expect(rest).toContain('没人用.ts');
    expect(rest).toContain('export const shared = [1]');
    expect(rest).toContain('{ start: "a", end: "b", terrain: packs }');
    expect(rest).not.toContain('声音表.生成.ts');
    // 导出的常量别的模块可能用：改它照样算画面变了
    expect(stripSound(text('2'))).not.toBe(rest);
  });

  it('没有声音定义的一个字不动；别的对象里叫 sound 的不动', () => {
    for (const text of ['export const a = { sound: [1], b: 2 };\n', 'import { defineSceneTimeline } from "x";\nexport default defineSceneTimeline({ scene: "s", events: {} });\n', 'defineOther({ sound: 1 }); windowSeg;\n']) expect(stripSound(text)).toBe(text);
  });
});

describe('画面读不读声音', () => {
  const files: Record<string, string> = { './声音地址.生成.ts': '/w/段/1-甲/声音地址.生成.ts', './声音表.生成.ts': '/w/段/1-甲/声音表.生成.ts', './段.ts': '/w/段/1-甲/段.ts', '../../场/时间线.ts': '/w/场/时间线.ts', './别的.ts': '/w/别的.ts' };
  const reads = (text: string) => readsSound(text, (s) => files[s]);
  const url = 'import soundUrl from "./声音地址.生成.ts";\n';

  it('声音地址整个交给 definePicture 或作品自己的包装函数，不算读', () => {
    expect(reads(`${url}import seg from "./段.ts";\nexport default definePicture(seg, soundUrl, () => null);`)).toBe(false);
    expect(reads(`${url}export default storySegPicture("6-甲", seg, soundUrl, lines);`)).toBe(false);
    expect(reads('export const storySegPicture = (key, seg, soundUrl) => definePicture(seg, soundUrl, () => null);')).toBe(false);
  });

  it('拆开声音地址、引声音表、读段和场时间线上的 sound，都算读', () => {
    for (const text of [
      `${url}export default () => visualize(soundUrl.urls);`,
      `${url}export const src = soundUrl["urls"];`,
      `${url}const all = { ...soundUrl };`,
      'export const wrap = (soundUrl) => Object.keys(soundUrl.表);',
      'import table from "./声音表.生成.ts"; export default table;',
      'import seg from "./段.ts"; export const n = seg.sound.length;',
      'import t from "../../场/时间线.ts"; const { sound } = t;',
      'import t from "../../场/时间线.ts"; export const g = t["gainAutomation"];',
      'export const Beat = () => useSeg(def).sound;',
      'export const f = (props) => props.seg.sound;',
    ]) expect(reads(text), text).toBe(true);
  });

  it('不相干的同名字段不算', () => {
    expect(reads('import x from "./别的.ts"; export const n = x.sound; export const 表 = [1];')).toBe(false);
    expect(reads('export const f = (props) => props.sound;')).toBe(false);
  });

  it('认得 anim cues 生成的两份', () => {
    expect(['/a/声音表.生成.ts', '/a/声音地址.生成.ts', '/a/高度.生成.ts', '/a/段.ts'].map(isGeneratedSoundFile)).toEqual([true, true, false, false]);
  });
});
