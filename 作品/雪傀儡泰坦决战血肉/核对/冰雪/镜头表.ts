// 核对-冰雪 的视图：机位、布光直接取成片各镜的 frame，按分镜先后接起来，每镜从整拍起，摆动左右、拍点和成片一样。
// 地形包还没定，都用替身地面（terrain 给 null）；成片时间换算在 filmClock，组件拿到的 film 就是全片秒。
import { beatAt, beatSec } from '../../手书/节拍.ts';
import type { Cam } from '@engine/core/机位.ts';
import { battleMountain } from '../../地点/舞台表.ts';
import { mixLook, type Look } from '../../手书/布光.ts';
import { liveCam } from '../../手书/卡点.ts';
import type { Shot, ShotClock } from '../../手书/镜头.ts';
import { onStage, stageCam, type Stage } from '../../手书/舞台.ts';
import s01 from '../../镜头/S01-净雪/镜头.ts';
import s03 from '../../镜头/S03-侵蚀/镜头.ts';
import s17 from '../../镜头/S17-泰坦/镜头.ts';
import s18a from '../../镜头/S18a-对峙/镜头.ts';
import s18b from '../../镜头/S18b-环冰/镜头.ts';
import s19a from '../../镜头/S19a-扎满/镜头.ts';
import s20a from '../../镜头/S20a-对撞/镜头.ts';
import s21a from '../../镜头/S21a-雪阵/镜头.ts';
import s21b from '../../镜头/S21b-贯穿/镜头.ts';
import s22b from '../../镜头/S22b-炸断/镜头.ts';
import s24a from '../../镜头/S24a-天塌/镜头.ts';
import s24b from '../../镜头/S24b-埋葬/镜头.ts';

const source: readonly Shot[] = [s01, s03, s17, s18a, s18b, s19a, s20a, s21a, s21b, s22b, s24a, s24b];

let at = 0;
const pieces = source.map((shot) => {
  const start = at;
  // 第一镜带着配乐前的 0.264 秒，之后每镜都是整拍
  at += Math.round((shot.end - beatAt(1) - Math.max(0, shot.start - beatAt(1))) / beatSec) * beatSec + (start === 0 ? beatAt(1) : 0);
  return { shot, start, end: at };
});
export const checkEnd = at;

/** 核对段里的时钟 → 那一镜在成片里的时钟 */
export const filmClock = (key: string, clock: ShotClock): ShotClock => {
  const { shot } = pieces.find((p) => p.shot.key === key)!;
  return { ...clock, film: shot.start + clock.sec };
};

/**
 * 在各镜原来的布光上建议改的几项（交卷里照抄给镜头文件）：暴雪的镜头不开景深，风雪在合成里跟着背景一起虚，雪粒就糊了；
 * clear 要盖过主体最远的那一面，不然后半身泡在雾里。
 */
const advice: Record<string, (look: Look, clock: ShotClock, stage: Stage) => Look> = {
  // 这一镜没有巨山，品红侧光照在雪浪上只会发脏
  'S17-泰坦': (look) => mixLook(look, { storm: { clear: 84 }, focus: { blur: 0 }, kick: { strength: 0.05 } }),
  'S18a-对峙': (look) => mixLook(look, { focus: { blur: 0 } }),
  'S18b-环冰': (look) => mixLook(look, { storm: { clear: 132 }, focus: { blur: 0 } }),
  'S19a-扎满': (look) => mixLook(look, { storm: { clear: 150 }, focus: { blur: 0 } }),
  'S20a-对撞': (look) => mixLook(look, { storm: { clear: 200 }, focus: { blur: 0 } }),
  'S21a-雪阵': (look) => mixLook(look, { storm: { clear: 260 }, focus: { blur: 0 } }),
  'S21b-贯穿': (look) => mixLook(look, { storm: { clear: 140 }, focus: { blur: 0 } }),
  'S22b-炸断': (look) => mixLook(look, { storm: { clear: 120 }, focus: { blur: 0 } }),
  'S24a-天塌': (look, _clock, stage) => mixLook(look, { storm: { density: 0.42, strength: 0.6, clear: 620, reach: 620, veil: 0.22, deep: '#0a1a4c', eye: { center: onStage(stage, [battleMountain.base[0], 0, 60]), radius: 46, height: 330, flare: 0.8, spin: 110, amount: 0.15 } }, sky: { top: '#050b20', horizon: '#20407c' }, fog: { max: 0.35 }, focus: { blur: 0 } }),
  'S24b-埋葬': (look) => mixLook(look, { storm: { clear: 60 }, focus: { blur: 0 } }),
};
/** 建议改的机位（舞台坐标）：没写的照镜头文件 */
const camAdvice: Record<string, Pick<Cam, 'pos' | 'tgt' | 'lens'>> = {
  // 原来的画面下沿在主角胸口，脚印整个在画外：抬高一点往下看，露出脚边和身后两米地
  'S03-侵蚀': { pos: [0, -4.3, 1.75], tgt: [0, 0, 0.98], lens: 38 },
  // 原来看不到地面，雪浪和结霜都在画外：往后退九米、放宽一点，脚下露出一条地
  'S17-泰坦': { pos: [19, -56, 7], tgt: [1, 0, 25.5], lens: 21 },
  // 雪阵被画面上沿裁掉一半：抬头、放宽
  'S21a-雪阵': { pos: [battleMountain.crown[0] - 96, -128, 45], tgt: [battleMountain.crown[0] - 2, 0, 202], lens: 19 },
  // 漏斗大半在画外：退远、抬头、放宽
  'S24a-天塌': { pos: [battleMountain.base[0] - 70, -285, 26], tgt: [battleMountain.base[0], 0, 128], lens: 19 },
};
export const checkShots: readonly Shot[] = pieces.map(({ shot, start, end }) => ({
  ...shot,
  start,
  end,
  terrain: null,
  frame: (clock) => {
    const film = filmClock(shot.key, clock), f = shot.frame(film), tried = camAdvice[shot.key];
    // 走路的镜头跟着主角平移
    const drift = shot.key.startsWith('S03') ? f.cam.tgt[0] - shot.stage.at[0] : 0;
    const cam = tried ? stageCam(shot.stage, liveCam({ ...tried, pos: [tried.pos[0] + drift, tried.pos[1], tried.pos[2]], tgt: [tried.tgt[0] + drift, tried.tgt[1], tried.tgt[2]] }, film.k, film.film, { punch: 0.025, push: 0.05 })) : f.cam;
    return { ...f, cam, look: advice[shot.key]?.(f.look, film, shot.stage) ?? f.look };
  },
}));
