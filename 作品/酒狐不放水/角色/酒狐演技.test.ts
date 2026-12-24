// 酒狐的表情和飘动的硬要求：单独算哪一帧都一样；动起来连续、不一帧甩过去；瞬移不甩飞；有风就往下风头飘；眨眼不打断绷着的表情。
// 手里的刀：指哪跟着身子转，侧翻、自转的时候和身子保持原样。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { demos } from '../核对/酒狐动作/示范.ts';
import { foxBladeAt, foxModelData, foxStance } from './酒狐.tsx';
import { faceTrack, foxFaces, gritTeeth, mouthOf, mouthShapes, type FoxMouth } from './酒狐表情.ts';
import { foxFlow, type FoxMoment } from './酒狐飘动.ts';
import { foxPoses, foxRun, type FoxPose } from './酒狐姿势.ts';

const spread = (a: ReturnType<typeof foxFlow>, b: ReturnType<typeof foxFlow>, bones = Object.keys(a).filter((n) => a[n]!.rot)) => Math.max(...bones.flatMap((n) => a[n]!.rot!.map((v, i) => Math.abs((((v - b[n]!.rot![i]! + 540) % 360) + 360) % 360 - 180))));
const hairAndTail = ['LongHair', 'LongHair2', 'Tail', 'Tail2', 'Tail3', 'Bangs'];
const standing = (loc: V3 = [0, 0, 0], yaw = 0): FoxMoment => ({ loc, yaw, pose: foxPoses.guard });

describe('酒狐飘动', () => {
  it('单独算哪一帧都一样，数都是有限的', () => {
    for (const d of demos) {
      const t = d.from + 0.4, once = foxFlow(d.at, t);
      foxFlow(d.at, t + 0.3);
      expect(foxFlow(d.at, t)).toEqual(once);
      for (const b of Object.values(once)) for (const v of [...(b.rot ?? []), ...(b.pos ?? [])]) expect(Number.isFinite(v)).toBe(true);
    }
  });
  it('跑、停、挨打都连得上：长发、尾巴一帧转不过 45 度', () => {
    for (const d of demos.filter((x) => !x.name.includes('瞬移'))) {
      let before = foxFlow(d.at, d.from);
      for (let i = 1; i <= d.every * d.cells; i++) {
        const now = foxFlow(d.at, d.from + i / 60);
        expect(spread(before, now, hairAndTail), `${d.name} 第 ${i} 帧`).toBeLessThan(45);
        before = now;
      }
    }
  });
  it('瞬移、换场人和头发一起过去，和没挪过一样', () => {
    const still = foxFlow(() => standing(), 2), jumped = foxFlow((t) => (t < 1.95 ? standing() : standing([14, 5, 0])), 2);
    expect(spread(still, jumped)).toBeLessThan(1);
  });
  it('袖子甩得再猛也不翻到手臂反面', () => {
    const across = new THREE.Vector3(1, 0, 0), turned = (rot: readonly number[]) => (across.angleTo(across.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(boneEuler(rot as number[])))) * 180) / Math.PI;
    for (const d of demos) for (let i = 0; i <= d.every * d.cells; i += 2) {
      const now = foxFlow(d.at, d.from + i / 60);
      for (const sleeve of ['RightSleeve', 'LeftSleeve']) expect(turned(now[sleeve]!.rot!), `${d.name} 第 ${i} 帧 ${sleeve}`).toBeLessThan(135);
    }
  });
  it('甩完停住，袖子落回同一个地方，不会顶在转不过去的那一头', () => {
    const flip = demos.find((d) => d.name.includes('空翻'))!, turnOf = (rot: readonly number[]) => new THREE.Quaternion().setFromEuler(boneEuler(rot as number[]));
    for (let i = 4; i <= flip.every * flip.cells; i += 8) {
      const stop = flip.from + i / 60, held = flip.at(stop), swung = foxFlow((t) => (t < stop ? flip.at(t) : held), stop + 1.6), calm = foxFlow(() => held, stop + 1.6);
      for (const sleeve of ['RightSleeve', 'LeftSleeve']) expect((turnOf(swung[sleeve]!.rot!).angleTo(turnOf(calm[sleeve]!.rot!)) * 180) / Math.PI, `停在第 ${i} 帧 ${sleeve}`).toBeLessThan(5);
    }
  });
  it('迎面的风把长发往后吹', () => {
    // 面朝北（+Y），风从北往南
    const back = (wind: V3) => foxFlow(() => standing(), 2, () => wind).LongHair!.rot![0]!;
    expect(Math.abs(back([0, -20, 0]) - back([0, 0, 0]))).toBeGreaterThan(25);
  });
});

describe('酒狐表情', () => {
  const faceAt = faceTrack([{ t: 0, face: 'calm' }, { t: 20, face: 'fierce' }, { t: 40, face: 'calm' }]);
  const lids = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) }, (_, i) => faceAt(from + i / 60).lidR);
  it('平时自己眨眼，间隔不齐', () => {
    const shut = lids(0.5, 19).flatMap((v, i, all) => (v > 0.99 && !(all[i - 1]! > 0.99) ? [i / 60] : []));
    expect(shut.length).toBeGreaterThan(5);
    const gaps = shut.slice(1).map((t, i) => t - shut[i]!);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.5);
  });
  it('瞪着的时候不眨', () => expect(new Set(lids(20.5, 39)).size).toBe(1));
  it('换表情照给的时刻换到位', () => expect(faceAt(20.13).frown).toBeCloseTo(foxFaces.fierce.frown, 5));
  it('别的嘴和咬牙的嘴互相换：每一片都不翻面、不打结，牙一点点长出来', () => {
    type Corner = readonly [number, number];
    /** 左上、右上、右下、左下：四个角都往同一边拐，才是没翻、没打结的一片 */
    const sound = (c: readonly Corner[]) => c.every((p, i) => { const [q, r] = [c[(i + 1) % 4]!, c[(i + 2) % 4]!]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) < 1e-6; });
    const area = (c: readonly Corner[]) => Math.abs(c.reduce((sum, p, i) => { const q = c[(i + 1) % 4]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const steps = 60;
    for (const other of (Object.keys(mouthShapes) as FoxMouth[]).filter((m) => m !== 'grit')) for (const [from, to] of [[other, 'grit'], ['grit', other]] as const) {
      const at = faceTrack([{ t: 0, face: { ...foxFaces.calm, mouth: from } }, { t: 1, face: { ...foxFaces.calm, mouth: to }, sec: 1 }]);
      let before: number | undefined;
      for (let i = 0; i <= steps; i++) {
        const shape = mouthOf(at(1 + i / steps).mouth), label = `${from}→${to} ${i}/${steps}`, teeth = gritTeeth(shape);
        for (let j = 1; j < 9; j++) expect(sound([shape.top[j - 1]!, shape.top[j]!, shape.low[j]!, shape.low[j - 1]!]), `${label} 嘴第 ${j} 格`).toBe(true);
        for (const { part, corners } of teeth) expect(sound(corners), `${label} ${part}`).toBe(true);
        const shown = teeth.filter((x) => x.part === 'upper' || x.part === 'lower').reduce((sum, x) => sum + area(x.corners), 0);
        if (before !== undefined) expect(Math.abs(shown - before), `${label} 牙露出多少`).toBeLessThan(0.08);
        before = shown;
      }
    }
  });
});

describe('手里的刀', () => {
  const [loc, yaw]: [V3, number] = [[3, -2, 0.5], 35];
  const poses: Record<string, FoxPose> = { ...foxPoses, run: foxRun(0.3, 24) };
  const upright = (p: FoxPose) => new THREE.Matrix4().makeRotationZ(rad(yaw)).multiply(new THREE.Matrix4().makeRotationX(rad(p.pitch)));
  const blade = (p: FoxPose, hand: 'R' | 'L') => { const { root, tip } = foxBladeAt(loc, yaw, p, hand); return [root, tip].map((v) => new THREE.Vector3(...v)) as [THREE.Vector3, THREE.Vector3]; };
  it('不侧翻、不自转：刀尖就指着姿势里写的方向', () => {
    for (const [name, p] of Object.entries(poses)) for (const hand of ['R', 'L'] as const) {
      const [root, tip] = blade(p, hand), [x, y, z] = hand === 'R' ? p.aimR : p.aimL;
      // 刀根那个锚点不在刀的轴线上，差着一点角度
      expect(tip.sub(root).normalize().dot(new THREE.Vector3(x, y, z).normalize().applyMatrix4(upright(p))), `${name} ${hand}`).toBeGreaterThan(0.99);
    }
  });
  it('侧翻、自转：刀跟着整个身子一起转，先绕身体长轴、再侧翻', () => {
    const [, up] = foxModelData.bones.find((b) => b.name === 'AllBody')!.pivot;
    for (const [name, p] of Object.entries(poses)) for (const [roll, drill] of [[70, 0], [0, 130], [-50, 200]] as const) {
      const pivot = new THREE.Vector3(0, 0, up * JIUHU.scale);
      // 模型 Y 朝上、正面 −Z；场景 Z 朝上、正面 +Y
      const modelToScene = new THREE.Matrix4().makeRotationX(Math.PI / 2), turn = modelToScene.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(boneEuler([0, drill, roll]))).multiply(modelToScene.clone().invert());
      // 踩着地的姿势侧过去以后，髋会抬到脚刚好着地，两边各用各的站位
      const rolled = { ...p, roll, drill }, place = (q: FoxPose) => new THREE.Matrix4().makeTranslation(...(foxStance(loc, yaw, q).loc as V3)).multiply(upright(q)), back = place(p).invert(), onto = place(rolled);
      for (const hand of ['R', 'L'] as const) {
        const still = blade(p, hand), turned = blade(rolled, hand);
        still.forEach((v, i) => expect(v.applyMatrix4(back).sub(pivot).applyMatrix4(turn).add(pivot).applyMatrix4(onto).distanceTo(turned[i]!), `${name} ${hand} 侧翻 ${roll} 自转 ${drill}`).toBeLessThan(1e-6));
      }
    }
  });
});
