// 亚波伦的招式：亚波伦骨架.ts 里照抄的轴心、转角和正片模型对得上，杖、手、蛛腿的位置算得准，对准场景里一点的蛛腿、杖尖、左手真落在那一点上，杖不穿过身体、帽子、脸和裙子。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mulMat3Vec, type Mat3 } from '@engine/anim/BVH.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { GirlYaBoLunCreature, holdWandPose, raisedPose, stand } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { boneMatrix, fingers, limbBones, limbTips, slideOf, toPixel, toScene, torsoOf, wandLine, type Bones, type Finger, type Side } from './亚波伦骨架.ts';
import { gestureSec, herGesture, herPin, type HerGestureName } from './亚波伦小动作.ts';
import { faceCell, mouthArt, mouthCenter, toonEye } from './亚波伦脸型.ts';
import { grabAt, herPoses, herTrack, plantAt, stabAt, stabPoint, touchAt, type HerKey, type HerPoseName } from './亚波伦招式.ts';

const model = GirlYaBoLunCreature.getModel({}), scale = GirlYaBoLunCreature.definition.scale!, names = Object.keys(herPoses) as HerPoseName[];
const place = { loc: [3, -5, 2], yaw: 37 } as const, base: Bones = { ...raisedPose.站, MAllBody: { rot: [9, 0, -6] } };
const posed = (pose: Parameters<typeof herTrack>[0][number]['pose']) => herTrack([{ t: 0, pose }])(0, base, place);
/** 真模型里一根骨骼（像素坐标）摆在场景里哪儿 */
const boneAt = (bones: Bones, name: string) => new THREE.Matrix4().makeTranslation(...place.loc).multiply(new THREE.Matrix4().makeRotationZ((place.yaw * Math.PI) / 180)).multiply(skeletonMatrix(model, name, bones as Record<string, BonePose>, scale));
const onBone = (bones: Bones, name: string, p: V3): V3 => new THREE.Vector3(...p).applyMatrix4(boneAt(bones, name)).toArray();
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));

// 头、帽子、上身、裙子各用一块简单的形状代替，看杖扎进去多深（像素，一像素 0.044 格）
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const undo = (m: Mat3, p: V3, pivot: V3): V3 => plus(pivot, mulMat3Vec([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], minus(p, pivot)));
const waist: V3 = [0, 20.65, 0], neck: V3 = [0, 33.05, 0];
const depthAt = (p: V3, bones: Bones, r: number) => {
  const t = undo(torsoOf(bones), p, waist), h = undo(boneMatrix(bones.Head?.rot), t, neck), d = undo(boneMatrix(bones.DownBody?.rot), p, waist);
  const head = 1 - Math.hypot(h[0] / (4.4 + r), (h[1] - 36.6) / (4.2 + r), (h[2] + 0.6) / (4 + r)), rim = Math.hypot(h[0], h[2] + 0.2);
  const k = (23 - d[1]) / 16.7, skirt = k > 0 && k < 1 ? 1 - Math.hypot(d[0] / (2.9 + 3.2 * k + r), d[2] / (1.5 + 3.2 * k + r)) : 0;
  return Math.max(0, head * 4, Math.abs(h[1] - 40.6) < 0.35 + r ? 7 - rim : 0, h[1] > 40.6 && h[1] < 44.6 ? 4.4 + r - rim : 0, t[1] > 21 && t[1] < 31.5 ? Math.min(3.2 + r - Math.abs(t[0]), 1.9 + r - Math.abs(t[2] + 0.2)) : 0, skirt * (1.5 + 3.2 * k));
};
const wandDepth = (bones: Bones) => { const w = wandLine(bones); return Math.max(...Array.from({ length: 31 }, (_, i) => { const k = i / 30; return depthAt(toPixel([0, 1, 2].map((j) => w.tail[j]! + (w.tip[j]! - w.tail[j]!) * k) as V3), bones, k > 0.86 ? 2.2 : 0.5); })); };
const deepest = (keys: readonly HerKey[], from: number, to: number) => { const at = herTrack(keys); return Math.max(...Array.from({ length: 25 }, (_, i) => wandDepth(at(from + ((to - from) * i) / 24, raisedPose.站)))); };

describe('亚波伦的招式', () => {
  it('杖尖、杖尾、左手：和真模型的骨骼正解对得上', () => {
    for (const name of names) {
      const bones = posed(name), real = holdWandPose({ pose: { loc: [...place.loc], yaw: place.yaw }, sec: 0, act: stand, bonePose: bones as Record<string, BonePose>, gripOffset: slideOf(bones) }), mine = wandLine(bones);
      // 杖头比杖身的中轴偏半个像素，差这一点不算；杖在蛛腿手里的不归这里管
      if (!bones.carry) {
        expect(apart(toScene(mine.tip, bones, place), real.tip), `${name} 杖尖`).toBeLessThan(0.03);
        expect(apart(toScene(mine.tail, bones, place), real.tail), `${name} 杖尾`).toBeLessThan(0.03);
      }
      expect(apart(toScene(mine.left, bones, place), onBone(bones, 'LeftForeArm', [0.08, -5.78, 0.5])), `${name} 左手`).toBeLessThan(0.01);
    }
  });

  it('蛛腿：没人动时和模型原样一样；摆开以后三根爪的尖和真模型的方盒末端对得上', () => {
    for (const [name, p] of Object.entries(limbBones(undefined))) for (const v of [...p.rot!, ...(p.pos ?? []), ...((p.scale as number[] | undefined) ?? [1]).map((s) => s - 1)]) expect(Math.abs(v), name).toBeLessThan(1e-6);
    const last: Record<Side, Record<Finger, string>> = { L: { outer: 'bone39', middle: 'bone36', inner: 'bone34' }, R: { outer: 'bone49', middle: 'bone46', inner: 'bone44' } };
    for (const name of ['legCoil', 'legStab', 'legShield'] as const) {
      const bones = posed(name), tips = limbTips(bones);
      for (const side of ['L', 'R'] as const) for (const finger of fingers) {
        const bone = model.bones.find((b) => b.name === last[side][finger]) as BedrockBone, { origin: [x, y, z], size: [w, h, d] } = bone.cubes![0]!, end = side === 'L' ? x + w : x;
        expect(apart(toScene(tips[side][finger], bones, place), onBone(bones, bone.name, [bone.pivot[0] - end, y + h / 2 - bone.pivot[1], z + d / 2 - bone.pivot[2]])), `${name} ${side} ${finger}`).toBeLessThan(0.05);
      }
    }
  });

  it('蛛腿刺向场景里的一点：不管身子怎么斜、离多远，爪尖都围着那一点', () => {
    for (const target of [[2.2, -3.1, 3.4], [1.4, -2.4, 2.6], [3.6, -3.4, 4.4]] as V3[]) {
      const bones = posed(stabAt(target)), tips = limbTips(bones), center = fingers.flatMap((f) => [tips.L[f], tips.R[f]]).map((p) => toScene(p, bones, place)), stretch = apart(target, place.loc) / stabPoint[1];
      expect(Math.min(...center.map((p) => apart(p, target)))).toBeLessThan(0.16 * Math.max(1, stretch));
      expect(Math.max(...center.map((p) => apart(p, target)))).toBeLessThan(0.7 * Math.max(1, stretch));
    }
  });

  it('只用一边刺：那一边的爪尖落在那一点上，另一边不动', () => {
    const target: V3 = [2.2, -3.1, 3.4], bones = posed(stabAt(target, herPoses.legStab, 'R')), one = limbTips(bones), still = limbTips(posed('legStab'));
    // 闲着的那边只剩自己慢慢地动
    expect(Math.max(...fingers.map((f) => apart(one.L[f], still.L[f])))).toBeLessThan(0.06);
    expect(Math.min(...fingers.map((f) => apart(toScene(one.R[f], bones, place), target)))).toBeLessThan(0.2);
  });

  it('蛛腿扎到地上：离地多高爪尖都落在地面，前后左右不动', () => {
    const free = posed('skid'), floor = place.loc[2] - 0.7, bones = posed(plantAt(floor)), tips = (b: Bones) => { const t = limbTips(b); return fingers.flatMap((f) => [t.L[f], t.R[f]]).map((p) => toScene(p, b, place)); };
    for (const [i, p] of tips(bones).entries()) { expect(p[2]).toBeCloseTo(floor); expect(apart(p.slice(0, 2), tips(free)[i]!.slice(0, 2))).toBeLessThan(0.01); }
  });

  it('杖交给蛛腿：接的前后杖不跳，右边三根爪的尖都贴着杖身', () => {
    const [before, after, held] = (['handOver', 'handedOver', 'cheeks'] as const).map(posed), [a, b] = [wandLine(before!), wandLine(after!)];
    expect(apart(a.tip, b.tip)).toBeLessThan(0.01);
    expect(apart(a.tail, b.tail)).toBeLessThan(0.01);
    for (const bones of [before!, held!]) {
      const { grip, axis } = wandLine(bones), tips = limbTips(bones).R;
      for (const f of fingers) { const d = minus(tips[f], grip), along = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]; expect(Math.sqrt(Math.max(0, apart(tips[f], grip) ** 2 - along ** 2)), f).toBeLessThan(0.09); }
    }
  });

  it('呲牙：两只方块手各拿一条棱对着嘴角，不盖住嘴和 Q 版的眼，也不扎进脸里', () => {
    const bones = posed('cheeks'), head = boneAt(bones, 'Head').invert(), { grin } = mouthArt, corner = (grin.wide / 2) * faceCell, [eyeX, eyeY] = toonEye.center;
    for (const [bone, out] of [['RightForeArm', 1], ['LeftForeArm', -1]] as const) {
      const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [-6.67, -4.6].map((y) => new THREE.Vector3(...onBone(bones, bone, [-0.08 + 1.25 * x, y, 0.5 + 1.25 * z])).applyMatrix4(head))));
      const off = corners.map((p) => (p.x - mouthCenter[0]) * out), tip = Math.min(...off);
      expect(tip - corner, `${bone} 离嘴角`).toBeGreaterThan(0.3);
      expect(tip - corner, `${bone} 离嘴角`).toBeLessThan(1.1);
      expect(Math.max(...corners.map((p) => p.z)), `${bone} 扎进脸里`).toBeLessThan(-2.8);
      for (const a of corners) for (const c of corners) for (let i = 0; i <= 8; i++) { const p = a.clone().lerp(c, i / 8); expect(Math.hypot(((p.x - mouthCenter[0]) * out - eyeX) / 0.84, (p.y - eyeY) / 0.95), `${bone} 盖住眼睛`).toBeGreaterThan(0.95); }
    }
  });

  it('杖尖点到、左手够到场景里的一点：不管身子怎么斜', () => {
    const inFront = (x: number, y: number, z: number) => toScene([x, y, z], base, place);
    for (const target of [inFront(0.1, 1.3, 0.8), inFront(-0.3, 1.1, 1.5), inFront(0.5, 1.2, 1.1)]) { const bones = posed(touchAt(target)); expect(apart(toScene(wandLine(bones).tip, bones, place), target)).toBeLessThan(0.01); }
    for (const target of [inFront(-0.3, 0.4, 1.4), inFront(-0.1, 0.4, 1.2)]) { const bones = posed(grabAt(target)); expect(apart(toScene(wandLine(bones).left, bones, place), target)).toBeLessThan(0.01); }
  });

  it('杖不穿过头、帽子、身子、裙子：定住的姿势不碰，过去和出招的路上最多擦着', () => {
    for (const name of names) {
      expect(deepest([{ t: 0, pose: name }], 1, 1.1), name).toBeLessThan(1);
      expect(deepest([{ t: 0, pose: 'free' }, { t: 1, pose: name }], 0, 1), `平时 → ${name}`).toBeLessThan(2.2);
      const end = name.replace('Wind', 'End') as HerPoseName;
      if (name.endsWith('Wind') && end in herPoses) expect(deepest([{ t: 0, pose: name }, { t: 1, pose: end }], 0, 1), `${name} → ${end}`).toBeLessThan(2.2);
    }
  });

  it('小动作：关键点照时间排好，起止都交还给演出系统，给了总长就整套匀着变；杖不穿身', () => {
    for (const name of ['dust', 'yawnDust', 'brim', 'nails', 'yawn', 'hairFlip', 'doze', 'shrug', 'grin'] as const satisfies readonly HerGestureName[]) {
      const g = herGesture(name, 10), quick = herGesture(name, 10, gestureSec(name) / 2), last = g.moves.length - 1;
      expect([g.moves[0]!.pose, g.moves[last]!.pose, g.moves[0]!.t, g.moves[last]!.t], name).toEqual(['free', 'free', 10, g.until]);
      expect(quick.moves[last]!.t).toBeCloseTo(10 + gestureSec(name) / 2);
      for (let i = 1; i < g.faces.length; i++) expect(g.faces[i]!.t, name).toBeGreaterThanOrEqual(g.faces[i - 1]!.t);
      expect(deepest(g.moves, 10, g.until), name).toBeLessThan(1.6);
    }
    expect(deepest(herPin([0.1, 1.3, 0.8], 1, 1.6).moves, 0.7, 2.2)).toBeLessThan(2.2);
  });
});
