// 四界主击按《借刀》区分接触、爆发和余烬。以增生丘上沿为接触点，地层切除、黑白帧和相机反冲共用格顶时刻。
// 火星与碎块按实秒飞。镜头只在最初几帧放慢，随后追上原轨迹，不改变任何地形、音频或剪辑时标。
import { gameToScene, sceneToGame, type V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { hexRgb } from '@库/特效/命中火花状态.ts';
import {
  hitBurstEnd, hitBurstImpacts, hitBurstLights, hitBurstShocks, invertFrameAt, planHitBurst, type HitBurstPlan,
} from '@库/特效/打中计划.ts';
import { shakeCam } from '@库/特效/震屏.ts';
import { scars } from './地壳.ts';
import type { Realm } from './地形包.ts';

const look = {
  earth: { seed: 227, strength: 2.85, flash: 1.19, radius: 6.9, light: '#ffdfac', glow: '#ff883d', range: 18, peak: 146,
    chips: ['#51241e', '#94715c', '#544035', '#c69161'] },
  nether: { seed: 389, strength: 2.22, flash: 1.92, radius: 8.4, light: '#ffc179', glow: '#ff5921', range: 19, peak: 124,
    chips: ['#302529', '#632d2c', '#98412c', '#e9832e'] },
  end: { seed: 743, strength: 2.32, flash: 1.87, radius: 8.8, light: '#e6ccff', glow: '#a46aff', range: 19, peak: 138,
    chips: ['#77677f', '#a39c87', '#e1d7ac', '#453651'] },
  sky: { seed: 473, strength: 3, flash: 3.36, radius: 17.5, light: '#a9eaff', glow: '#4eafff', range: 32, peak: 262,
    chips: ['#637990', '#a7b9c6', '#f5ead2', '#b69c68'] },
} as const;

function plan(realm: Realm): HitBurstPlan {
  const site = scars(realm)[0];
  const style = look[realm];
  const sky = realm === 'sky';
  const summit = 1.8;
  const accent = sky || realm === 'earth';
  // 借用有真实受光方块的档位，再按地层改色、改抛射方向。被打穿的地面不留一层隐形碰撞板。
  const p = planHitBurst({
    kind: 'blade', sec: site.at - summit / 340,
    at: gameToScene([site.x, site.y + summit, site.z]),
    strength: style.strength, seed: style.seed, dir: [0, 0, -1], normal: [0, 0, 1],
    invert: accent, invertFrames: ['invert', 'threshold'],
    flash: style.flash, sparkScale: sky ? 1.04 : accent ? .84 : 1.08,
    debris: true, cracks: true, cracksSec: sky ? .35 : .27,
    light: { distance: style.range, decaySec: sky ? .11 : .078 },
  });
  if (p.invert) p.invert.sec = site.at;
  // 裂纹跟着受击面走，地形材质从这段时间取强度，炸穿的列在取样前已剔除。
  if (p.cracks) p.cracks.sec = site.at;
  p.halo = hexRgb(style.light);
  p.flash.maxScreen = sky ? .22 : .20;
  p.flash.haloSec = sky ? .235 : .182;
  p.light = { ...p.light, color: style.light, peak: style.peak, afterglow: style.glow, afterglowSec: .42 };

  // 一束向上翻涌，一束贴近地平面向四周迸开。错开出生时间，避免同一帧数百枚亮片全挤在白核上。
  p.sparks = p.sparks.map((source, i) => {
    const dust = i >= 2;
    const fan = i === 1;
    const speed = (sky ? 2.32 : realm === 'earth' ? 1.13 : 1.36) * (fan ? 1.64 : 1);
    return {
      ...source,
      palette: sky || realm === 'end' ? 'electric' : realm === 'earth' ? 'gold' : 'steel',
      emitSec: dust ? .122 : fan ? .032 : .061,
      width: (source.width ?? .016) * (sky ? 2.8 : 1.12),
      speed: [source.speed[0] * speed, source.speed[1] * speed],
      intensity: dust ? .75 : sky ? 1.56 : 1.18,
      spread: fan ? 180 : dust ? 116 : 76,
      ...(fan ? { dir: [1, 0, 0] as V3, fanNormal: [0, 0, 1] as V3, fanThickness: 13, focus: 0 } : {}),
      // 消失时地层已贯穿，余烬随重力下落，不在半空贴地滑行。
      life: dust ? [.61, 1.4] : source.life, ember: [0, 0],
    };
  });
  if (p.debris) {
    p.debris = {
      colors: style.chips, size: sky ? [.08, .26] : [.04, .135],
      emitter: {
        ...p.debris.emitter, count: sky ? 208 : accent ? 146 : 112, emitSec: .065,
        dir: [0, 0, 1], spread: 82, focus: .14, speed: sky ? [9, 44] : [5, 23],
        gravity: sky ? 56 : 34, drag: .93, life: [.54, 1.21], ember: [0, 0],
      },
    };
  }
  // 接触折射先起，约三帧后再追一道更宽的环。两道和冠顶的薄波共用一次画面采样。
  p.shocks = p.shocks.map((shock, i) => ({
    ...shock, radius: style.radius * (i ? 1.57 : 1), sphereSec: i ? .018 : .047,
    sphereFrac: i ? .26 : .34, ringSec: i ? .344 : .24, ringFrac: i ? .10 : .16,
    strength: i ? .62 : 1.27, chroma: i ? .085 : .153, blur: i ? 0 : .043,
    rim: i ? .15 : accent ? .40 : .33, rimColor: p.halo, maxScreen: i ? .76 : .54,
  }));
  // 《借刀》同一击只留一份反冲，限制频率、尾长与滚转，避免和原机位的手写震动叠加。
  p.impacts = p.impacts.map((impact) => ({
    ...impact, sec: site.at, seed: style.seed, freq: 10.5, durationSec: .24,
    strength: .011 * Math.tanh(impact.strength / .016), rollDeg: .35,
  }));
  p.end = hitBurstEnd(p);
  return p;
}

export const landings = { earth: plan('earth'), nether: plan('nether'), end: plan('end'), sky: plan('sky') };

export type LandingInk = boolean | 1 | 2;

export function landingInk(realm: Realm, sec: number, enabled: LandingInk = true) {
  const state = enabled ? invertFrameAt([landings[realm]], sec) : null;
  if (!state || (enabled === 1 && state.mode !== 'invert')) return null;
  const negative = state.mode === 'invert';
  return { ...state, threshold: realm === 'sky' ? (negative ? .58 : .54) : (negative ? .32 : .65) };
}

// 透镜由后处理在世界空间投影，不继承舞台组的平移。组内点光则只需将局部 Z 朝上换回 Y 朝上。
export function landingShocks(realm: Realm, anchor: V3) {
  return hitBurstShocks([landings[realm]]).map(s => ({ ...s, at: gameToScene(sceneToGame(s.at, anchor)) }));
}

export function landingLights(realm: Realm, sec: number): FxLight[] {
  const lights = hitBurstLights(landings[realm], sec).map(l => ({ ...l, at: sceneToGame(l.at) }));
  // 群箭只照自己所在的几格。主世界的副落点在星图期间已经命中，不能到林地近景再补一次。
  for (const s of scars(realm).slice(1)) {
    const age = sec - s.at;
    if (age < -1e-6 || age >= .29) continue;
    const heat = (1 - smoothstep(.015, .29, age)) ** 2;
    lights.push({
      at: [s.x, s.y + 3.6, s.z], color: look[realm].glow, distance: 21,
      intensity: 162 * heat, decay: 2,
    });
  }
  return lights;
}

export function landingCameraTime(realm: Realm, sec: number) {
  const age = sec - scars(realm)[0].at;
  if (age <= 0 || age >= .20) return sec;
  const hold = Math.min(landings[realm].hitStopSec, (realm === 'sky' || realm === 'earth' ? 4 : 3) / 60);
  return sec - .49 * hold * smoothstep(0, hold, age) * (1 - smoothstep(hold, .20, age));
}

export function landingRig(realm: Realm, sec: number, rig: Cam) {
  const age = sec - scars(realm)[0].at;
  if (age < -1e-6 || age >= .24) return rig;
  return shakeCam(rig, sec, hitBurstImpacts([landings[realm]]));
}
