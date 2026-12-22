// 核对-血肉 的视图：直接用正片各镜的机位和布光（镜头/S??-*/镜头.ts），一镜接一镜排，画面里只摆反派这一方。
// 核对段的秒和全片的秒对不上：realClock 换回那一镜在全片里的时刻，摆动、拍点按它算。
import type { Shot, ShotClock, ShotFrame } from '../../手书/镜头.ts';
import { clockIn } from '../../手书/镜头.ts';
import { onStage, sceneStage, stageCam } from '../../手书/舞台.ts';
import { battleMountain, stages } from '../../地点/舞台表.ts';
import { mixLook, redDark } from '../../手书/布光.ts';
import { acidLamp } from '../../血肉/灯.ts';
import s08 from '../../镜头/S08-睁眼/镜头.ts';
import s09 from '../../镜头/S09-血肉巨山/镜头.ts';
import s11 from '../../镜头/S11-一颗雪球/镜头.ts';
import s12 from '../../镜头/S12-血浪/镜头.ts';
import s18b from '../../镜头/S18b-环冰/镜头.ts';
import s19a from '../../镜头/S19a-扎满/镜头.ts';
import s19b from '../../镜头/S19b-缠臂/镜头.ts';
import s20a from '../../镜头/S20a-对撞/镜头.ts';
import s20b from '../../镜头/S20b-光束/镜头.ts';
import s22a, { surge } from '../../镜头/S22a-过载/镜头.ts';
import s22b from '../../镜头/S22b-炸断/镜头.ts';
import s23b from '../../镜头/S23b-抱住/镜头.ts';

/** 转一圈看头的模样，素光，不属于哪一镜 */
const turntable: Shot = {
  key: '转台',
  start: 0,
  end: 2.6,
  terrain: null,
  stage: sceneStage,
  frame: ({ k }) => ({
    cam: { pos: [Math.sin((k - 0.5) * 2.6) * 96, -Math.cos((k - 0.5) * 2.6) * 96, 12], tgt: [0, 0, 16], lens: 42 },
    look: mixLook(redDark, {
      sky: { top: '#5b7fb8', horizon: '#c8d6ee', bottom: '#8fa3c4', stars: 0 },
      sun: { dir: [-0.6, -0.5, 0.6], color: '#fff4ea', strength: 0.95 },
      shade: { up: '#8794c8', down: '#6a4a78', strength: 0.5 },
      kick: { dir: [0.8, 0.2, -0.2], color: '#ff2f9a', strength: 0.1 },
      ink: { fadeFrom: 90, fadeTo: 300 },
      fog: { near: 200, far: 900, max: 0.2 },
      focus: { dist: 90, depth: 90, blur: 0 },
      grade: { vignette: 0.2 },
    }),
  }),
};

/** 酸液池、往天上伸的触手：素光下看，成片里还没有哪一镜单独拍它们 */
const bench: Shot = {
  ...turntable,
  key: '技能台',
  end: 1.3,
  frame: (clock) => {
    const base = turntable.frame(clock);
    return { ...base, cam: { pos: [-6, -27, 13], tgt: [1, 4, 9], lens: 24 }, look: mixLook(base.look, { lamps: [acidLamp([-9, 0, 3], 5, 0.7)], focus: { dist: 34, depth: 60, blur: 0 } }) };
  },
};

/** 交卷里建议的改动：先在核对里照着改，好看效果。镜头文件归主线，这里不动它 */
const advice: Record<string, (frame: ShotFrame, film: number) => ShotFrame> = {
  'S08-睁眼': (f) => ({ ...f, look: mixLook(f.look, { focus: { dist: 22, depth: 24, blur: 3 } }) }),
  'S09-血肉巨山': (f) => ({
    ...f,
    cam: { ...f.cam, tgt: onStage(stages.wide, [0, 200, 84]), lens: f.cam.lens * 0.94 },
    look: mixLook(f.look, { sky: { top: '#1c0716', horizon: '#cc3f5e', bottom: '#5a1028', spread: 0.42, strength: 1 }, sun: { color: '#ffc4b4', strength: 0.75 }, fog: { color: '#6a1838', max: 0.42 } }),
  }),
  'S12-血浪': (f) => ({ ...f, look: mixLook(f.look, { fog: { near: 60, far: 320, max: 0.5 }, lamps: [...(f.look.lamps ?? []), { pos: onStage(stages.standoff, [0, 38, 14]), radius: 46, color: '#ff2f8a', strength: 1.3, wrap: 0.3 }] }) }),
  'S18b-环冰': (f) => ({ ...f, look: mixLook(f.look, { storm: { clear: 200 }, lamps: [...(f.look.lamps ?? []), { pos: onStage(stages.battle, [64, -40, 26]), radius: 62, color: '#ff3a6a', strength: 2.4, wrap: 0.35 }] }) }),
  'S19a-扎满': (f) => {
    const [cx, , cz] = battleMountain.crown;
    return { ...f, cam: { ...f.cam, ...stageCam(stages.battle, { pos: [cx - 104, -84, cz * 0.45], tgt: [cx - 14, 0, cz * 0.8], lens: 28 }) }, look: mixLook(f.look, { storm: { clear: 210 } }) };
  },
  'S20a-对撞': (f) => ({ ...f, look: mixLook(f.look, { storm: { clear: 220 } }) }),
  'S22a-过载': (f, film) => ({ ...f, look: mixLook(f.look, { bloom: { strength: 0.7 + 0.35 * surge(film) }, grade: { exposure: 1.05 + 0.15 * surge(film) }, lamps: (f.look.lamps ?? []).map((lamp) => (lamp.color === '#ff8ad4' ? { ...lamp, strength: 0.8 + 0.7 * surge(film) } : lamp)) }) }),
  'S20b-光束': (f) => ({ ...f, look: mixLook(f.look, { storm: { clear: 150 } }) }),
};
const originals: readonly Shot[] = [turntable, s08, s09, s11, s12, s18b, s19a, s19b, s20a, s20b, s22a, s22b, s23b, bench];
const original = new Map(originals.map((shot) => [shot.key, shot]));
/** 核对段的镜内时钟 → 那一镜在全片里的时钟 */
export const realClock = (key: string, clock: ShotClock): ShotClock => {
  const shot = original.get(key)!;
  return clockIn(shot, shot.start + clock.sec);
};

export const checkShots: readonly Shot[] = (() => {
  let at = 0;
  return originals.map((shot): Shot => {
    const start = at;
    // 每镜从整帧起，帧号好算
    at = Math.ceil((at + shot.end - shot.start) * 60 - 1e-6) / 60;
    return { ...shot, start, end: at, frame: (clock) => {
      const real = realClock(shot.key, clock), base = shot.frame(real);
      return advice[shot.key]?.(base, real.film) ?? base;
    } };
  });
})();
export const checkEnd = checkShots.at(-1)!.end;
