// 主箭穿冠与根部着地相隔约 26 毫秒。这里保留冠顶窄光和高处的飞火，根部白核、火星、反冲交给落地计划。
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { anchor, cloudArrowHeight, islandArrowHeight, type Realm } from './地形.ts';
import { scars } from './地壳.ts';

import { protoCrown } from './雏型蜂巢站位.ts';

const heat: Record<Realm, Rgb> = {
  nether: [1.81, .34, .052], end: [.72, .37, 1.25], sky: [.20, .82, 1.66], earth: [1.45, .75, .28],
};
const white: Rgb = [1.94, 2.05, 2.35], blue: Rgb = [.12, .87, 1.73];

const random = mulberry32(8399);
const fragments = Array.from({ length: 138 }, () => {
  const a = random() * 2 * Math.PI, scale = .3 + .7 * random();
  const r = scale * (20 + 78 * random());
  return { x: Math.cos(a) * r, y: (random() - .29) * 63, z: Math.sin(a) * r,
    width: .018 + .085 * random() ** 4, life: .094 + .316 * random(), delay: .038 * random() };
});

export function Fallout({ realm, sec }: { realm: Realm; sec: number }) {
  const top=realm==='sky'?protoCrown:8.91, flashAge=top/340;
  const lead = sec - scars(realm)[0].at + flashAge;
  if (lead < -.18 || lead > .45) return null;
  const hover = smoothstep(-.18, -.006, lead) * (1 - smoothstep(.012, .05, lead));
  const crack = smoothstep(-.018, .002, lead) * (1 - smoothstep(.002, .165, lead));
  const items: GlowItem[] = [
    { a: [0, top, 0], w: 3.6, color: blue, alpha: hover * .32 },
    { a: [0, top, 0], w: 1.12, color: white, alpha: crack * 2.61, hot: .9 },
    { a: [0, Math.max(0, (realm==='sky'?cloudArrowHeight:islandArrowHeight)(sec)), 0], b: [0, 12.4, 0], w: .225, color: blue, alpha: crack * 2.89, hot: .64 },
  ];
  for (const [i, f] of fragments.entries()) {
    const age = lead - f.delay;
    if (age < 0 || age >= f.life) continue;
    const travel = (u: number): V3 => {
      const d = (1 - Math.exp(-u * 3.4)) / 3.4;
      return [d * f.x, top - .85 + d * (f.y - 17) - 27 * u * u, d * f.z];
    };
    const a = travel(age), b = travel(Math.max(0, age - .013));
    if (a[1] < -.8) continue;
    items.push({ a, b, w: f.width, color: i % 5 === 0 ? white : i % 7 === 2 ? blue : heat[realm],
      alpha: 2.11 * (1 - age / f.life), hot: .37 });
  }
  return <GlowQuads items={items} nearFade={[.89, 2.97]} />;
}

const lightColor = { nether: '#ff772b', end: '#cfa2ff', sky: '#8ee2ff', earth: '#ffb77d' };
export function fallingLights(realm: Realm, sec: number): FxLight[] {
  const t = sec - scars(realm)[0].at;
  if (t < -.28 || t >= .42) return [];
  if (t < -1e-6) {
    return [{
      at: [0, Math.min(14, Math.max(1.7, (realm==='sky'?cloudArrowHeight:islandArrowHeight)(sec) + .27)), 0], distance: 24,
      color: '#a8e3ff', intensity: 98 * smoothstep(-.28, -.057, t),
    }];
  }
  // 着地后白核灯接手，三盏余光从中心稍远处向外追地层。主灯和余光共用五个灯位。
  const lights: FxLight[] = [];
  const intensity = 52 * smoothstep(.014, .084, t) * (1 - smoothstep(.11, .42, t));
  for (let i = 0; i < 3; i++) {
    const theta = i * Math.PI * 2 / 3 + .71, r = Math.max(0, Math.min(18, t * 63));
    lights.push({ at: [Math.cos(theta) * r, 1.7, Math.sin(theta) * r], color: lightColor[realm], intensity, distance: 13 });
  }
  return lights;
}

export function crownShock(realm: Realm): Shock {
  const top=realm==='sky'?protoCrown:8.91, flashAge=top/340;
  const [x, y, z] = anchor(realm);
  return {
    at: gameToScene([x, y + top, z]), sec: scars(realm)[0].at - flashAge,
    radius: 3.4, strength: .34, ringSec: .097, rim: .069, maxScreen: .28,
  };
}
