// 酒狐的腿和惯性的硬要求：跑步时踩着地的脚钉在原地、哪只脚都不进地；踩地的姿势两只脚都着地；惯性不拖着脚走、不动打中那一刻。
// 脚底的位置不信自己的反解，用模型骨骼的正解（画面用的那一份）重算。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { moveTrack } from '../场/1-教堂前/轨.ts';
import { cut, key, runner } from '../场/1-教堂前/戏/小工具.ts';
import type { FoxMoment } from './酒狐飘动.ts';
import { withInertia } from './酒狐惯性.ts';
import { foxPoses, foxTrack, type FoxPose } from './酒狐姿势.ts';
import { foxGait } from './酒狐步态.ts';
import { pixel } from './酒狐腿.ts';
import { foxBones, foxModelData, foxStance } from './酒狐.tsx';

type Sole = { toe: V3; heel: V3 };
const solesOf = ({ loc, yaw, pose }: FoxMoment): Record<'R' | 'L', Sole> => {
  const s = foxStance(loc, yaw, pose), bones = foxBones(pose), body = new THREE.Matrix4().makeTranslation(...(s.loc as V3)).multiply(new THREE.Matrix4().makeRotationZ(rad(yaw))).multiply(new THREE.Matrix4().makeRotationX(rad(s.pitch!)));
  const foot = (bone: string): Sole => { const m = body.clone().multiply(skeletonMatrix(foxModelData, bone, bones, JIUHU.scale)), at = (z: number) => new THREE.Vector3(0, 0.1 - 2.55, z + 0.86).applyMatrix4(m).toArray() as V3; return { toe: at(-4.2), heel: at(2.75) }; };
  return { R: foot('RightFoot'), L: foot('LeftFoot') };
};
const low = (s: Sole) => Math.min(s.toe[2], s.heel[2]);
const apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('酒狐的脚', () => {
  it('像素换格和九胡模型一样', () => expect(pixel).toBe(JIUHU.scale));
  it('踩地的姿势两只脚都着地', () => {
    for (const [name, pose] of Object.entries(foxPoses).filter(([, p]) => p.ground === 1)) {
      const s = solesOf({ loc: [0, 0, 0], yaw: 0, pose });
      for (const side of ['R', 'L'] as const) expect(Math.abs(low(s[side])), `${name} ${side}`).toBeLessThan(0.03);
    }
  });
  it('跑起来踩着地的脚不滑，腾空时两脚离地，哪只脚都不进地', () => {
    for (const speed of [8, 16, 26, 34]) {
      const at = moveTrack([{ t: 0, p: [0, 0, 0] }, { t: 3, p: [0, speed * 3, 0], ease: 'linear' }]), run = runner(at, 0, 3);
      let held: { foot: 'R' | 'L'; toe: V3 } | undefined, most = 0;
      for (let i = 0; i < 240; i++) {
        const t = 1 + i / 240, pose = run(t), s = solesOf({ loc: at(t), yaw: 0, pose }), foot = low(s.R) < 0.004 ? 'R' : low(s.L) < 0.004 ? 'L' : undefined;
        expect(Math.min(low(s.R), low(s.L)), `${speed} 格每秒 ${t.toFixed(3)}`).toBeGreaterThan(-0.01);
        if (foot && held?.foot === foot) expect(apart(s[foot].toe, held.toe), `${speed} 格每秒 ${t.toFixed(3)} ${foot}`).toBeLessThan(0.04);
        held = foot && (held?.foot === foot ? held : { foot, toe: s[foot].toe });
        most = Math.max(most, Math.min(low(s.R), low(s.L)));
      }
      expect(most, `${speed} 格每秒腾空`).toBeGreaterThan(speed > 12 ? 0.12 : 0.04);
    }
  });
  it('腾空时一前一后劈得开', () => { const g = foxGait(0.3, 26); expect(Math.abs(g.R.thigh - g.L.thigh)).toBeGreaterThan(95); });
});

describe('惯性', () => {
  const at = moveTrack([{ t: 0, p: [0, 0, 0] }, { t: 1, p: [0, 0, 0] }, { t: 1.5, p: [0, 9, 0], ease: 'linear' }, { t: 3, p: [0, 9, 0] }]);
  const raw = foxTrack([key(0, 'guard'), key(1.45, 'guard'), key(1.52, 'brake', 'out'), ...cut(2.2, 'sweepWind', 'sweepEnd'), key(3, 'guard')]);
  const plain = (t: number): FoxMoment => ({ loc: at(t), yaw: 0, pose: raw(t) }), moved = withInertia(at, () => 0, raw, { exact: [2.2] });
  it('起步前压低，急停往后仰，两只脚还在编排放的地方', () => {
    const [before, stop] = [moved(0.92), moved(1.54)];
    expect(foxStance(before.loc, 0, before.pose).loc[2]).toBeLessThan(foxStance(plain(0.92).loc, 0, plain(0.92).pose).loc[2]! - 0.03);
    expect(stop.pose.pitch).toBeGreaterThan(plain(1.54).pose.pitch + 5);
    for (const t of [0.92, 1.02, 1.54, 1.6, 1.75]) {
      const a = solesOf(plain(t)), b = solesOf(moved(t));
      for (const side of ['R', 'L'] as const) expect(apart(a[side].toe, b[side].toe), `${t} ${side}`).toBeLessThan(0.06);
    }
  });
  it('打中那一刻和编排一模一样，单独算哪一刻都一样', () => {
    expect(moved(2.2)).toEqual(plain(2.2));
    const again = withInertia(at, () => 0, raw, { exact: [2.2] });
    for (const t of [1.7, 0.95, 2.31]) expect(again(t)).toEqual(moved(t));
  });
  it('关掉就是编排原样', () => { const off = withInertia(at, () => 0, raw, { amount: () => 0 }); for (const t of [0.95, 1.54, 2.3]) expect(off(t)).toEqual(plain(t)); });
  it('落地屈膝再弹回来', () => {
    const drop = moveTrack([{ t: 0, p: [0, 0, 6] }, { t: 0.6, p: [0, 0, 0], ease: 'drop' }, { t: 3, p: [0, 0, 0] }]), land = withInertia(drop, () => 0, () => foxPoses.guard as FoxPose);
    const hip = (t: number) => { const m = land(t); return foxStance(m.loc, 0, m.pose).loc[2]! + Math.cos(rad(m.pose.pitch)) * 0.829; };
    expect(hip(0.68)).toBeLessThan(hip(2.5) - 0.12);
    expect(Math.abs(hip(1.1) - hip(2.5))).toBeLessThan(0.04);
  });
});
