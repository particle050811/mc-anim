// 整首《雨爱》这一段的声音：配乐从头放，打中声、法术声按 全场.ts 里的编排自动叠，各段自己的声音写在各自的文件里。纯数据。
// 用户在上一部嫌音乐比音效小、听不出来，这部配乐放 −16 LUFS，音效都压在它下面；具体响度是 Agent 取的，用户没听过。
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { spellSoundAt } from '@库/法术/演出/接口.ts';
import { castSounds } from '@库/法术/施放声.ts';
import { synthesisSounds } from './合成/声音.ts';
import { artSounds, blinkSounds, blowSounds, bodySounds, cageSounds, herMoveSounds, phantomSounds, rockSounds, swingSounds, whirlSounds } from './动作声.ts';
import { actSounds, arts, blinks, blows, cageThuds, casts, foxAt, foxCuts, herMoves, phantoms, pillars, rocks, trails, wandNear, whirls } from './全场.ts';
import { ambience, footsteps, pillarSounds } from './自动声.ts';
import { forgeSounds } from './锻刀/声音.ts';
import { b } from './戏/交接.ts';
import { openAt, slashAt } from './戏/世界斩.ts';
import type { SceneSound } from './戏/类型.ts';
import { settleCrowd } from './叠响.ts';

/** 一个资产一下：名字带时刻，不会重 */
const one = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound & { 在: { sec: number } } => ({ asset, 在: { sec }, peakDb, name: `${name}${sec.toFixed(2)}`, ...(rate === 1 ? {} : { 速率: rate }) });

const spells = casts
  .filter((c) => c.loud)
  .flatMap((c, i) => {
    const cast = castSounds[c.id], start = cast ? [one(cast[i % cast.length]!, Math.max(0, c.sec - 0.05), -21, `起手${i}-`)] : [];
    const own = spellSoundAt(getSpellMeta(c.id), wandNear(c.sec), c.target, c.options).slice(0, 2).filter((x) => c.end === undefined || c.sec + x.sec < c.end);
    return [...start, ...own.map((x, j) => one(x.asset, c.sec + x.sec, -20, `法术${i}-${j}-`, x.音高))];
  })
  // 抽空那一小节全场停住，不起新的声音
  .filter((x) => x.在.sec < b(32) || x.在.sec > b(33));
/** 酒狐在地面上打的那几段：脚步、起跳、落地、起冲从走位里认 */
const onField = [[b(2, 2), b(17)], [b(20), b(21, 2)], [b(30, 1), b(32)]] as const;

/** 全片只有世界斩让音效盖过歌：从出刀到世界裂开的那一下 */
export const sounds: readonly SceneSound[] = settleCrowd([
  { asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' },
  ...ambience, ...footsteps(foxAt, onField, foxCuts), ...bodySounds(foxAt, onField, foxCuts), ...pillarSounds(pillars),
  ...blowSounds(blows), ...swingSounds(trails), ...artSounds(arts), ...phantomSounds(phantoms), ...blinkSounds(blinks), ...rockSounds(rocks), ...whirlSounds(whirls), ...herMoveSounds(herMoves), ...cageSounds(cageThuds),
  ...actSounds, ...synthesisSounds, ...forgeSounds, ...spells,
], [[slashAt - 0.05, openAt + 0.25]]);
