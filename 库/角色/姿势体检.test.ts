import { describe, expect, it } from 'vitest';
import type { Cam } from '../../engine/core/机位.ts';
import { pointAt } from './着地.ts';
import { standPose, type FigurePose } from './骨架姿势.ts';
import { auditPoses, obbPenetration, outsideHull, worldPoint, type PoseActor, type PoseFrame } from './姿势体检.ts';

const body = { height: 1.875, headH: 8, torsoD: 4 };
const cam: Cam = { pos: [0, -6, 1.2], tgt: [0, 0, 1], lens: 24 };
const pose = (extra: Partial<FigurePose>): FigurePose => ({ ...standPose([0, 0, 0]), ...extra });
const flat = () => 0;
const actor = (p: FigurePose, o: Partial<PoseActor> = {}): PoseActor => ({ who: '甲', pose: p, body, groundAt: flat, ...o });
const frames = (list: readonly PoseActor[]): PoseFrame[] => list.map((a, i) => ({ frame: i, shot: '镜', cam, actors: [a] }));
const opts = { fps: 60, aspect: 16 / 9 };
const kinds = (fs: ReturnType<typeof auditPoses>) => fs.map((f) => `${f.kind}·${f.joint}`);

describe('姿势体检', () => {
  it('骨架和 着地.ts 的 pointAt（照 骨架.tsx 那串变换）算出来的手、脚底一样', () => {
    const p = pose({ loc: [3, -2, 1], yaw: 37, pitch: -24, twist: 31, legR: 52, kneeR: 88, legRRoll: -12, legRYaw: 15, legL: -20, kneeL: 40, legLRoll: 8, armR: 70, armRRoll: 22, armRYaw: -30, elbowR: 64, armL: -35, armLRoll: -14, armLYaw: 18, elbowL: 20, ground: 1 });
    const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));
    near(worldPoint(p, body, '右前臂', [0, 0, -5]), pointAt(p, 'handR'));
    near(worldPoint(p, body, '左前臂', [0, 0, -5]), pointAt(p, 'handL'));
    near(worldPoint(p, body, '右小腿', [0, 0, -6]), pointAt(p, 'footR'));
    near(worldPoint(p, body, '左小腿', [0, 0, -6]), pointAt(p, 'footL'));
  });

  it('活动度：肩前屈过头、肩后伸、肘膝反关节、膝屈过头、脊柱扭转、颈转', () => {
    const f = auditPoses(frames([actor(pose({ armR: 205, armL: -80, elbowR: -15, kneeL: 160, legL: 80, twist: 64, headYaw: 90, ground: 0 }), { contact: 'air' })]), opts);
    const ks = kinds(f);
    expect(ks).toEqual(expect.arrayContaining(['超出活动度·右肩前屈过头', '超出活动度·左肩后伸', '反关节·右肘过伸', '超出活动度·左膝屈', '超出活动度·脊柱扭转', '超出活动度·颈转']));
    expect(f.find((x) => x.joint === '右肩前屈过头')).toMatchObject({ level: '问题', worst: expect.closeTo(205, 0) });
    // 站直什么都不报
    expect(auditPoses(frames([actor(pose({}))]), opts)).toEqual([]);
  });

  it('横斩扫过头：右臂平举横到左边 168°，记肩水平内收和大臂插进胸口', () => {
    const f = auditPoses(frames([actor(pose({ armR: 88, armRYaw: 78, elbowR: 4 }))]), opts);
    expect(f.find((x) => x.joint === '右肩水平内收')).toMatchObject({ level: '问题', worst: expect.closeTo(168, -1) });
    expect(kinds(f)).toContain('肢体穿身·右上臂插进身子');
  });

  it('空中坐姿（6-拆恼鬼 旋斩那一下的腿）、团身没收腹', () => {
    const sit = pose({ pitch: -6, legR: 70, kneeR: 100, legL: 40, kneeL: 90, ground: 0 });
    expect(kinds(auditPoses(frames([actor(sit, { contact: 'air' })]), opts))).toContain('空中坐姿·两腿');
    const tuckBack = pose({ pitch: 6, legR: 110, kneeR: 140, legL: 104, kneeL: 145, ground: 0 });
    expect(auditPoses(frames([actor(tuckBack, { contact: 'air' })]), opts).find((x) => x.kind === '团身没收腹')).toMatchObject({ level: '问题' });
    // 往前卷、膝贴胸的团身不报
    const tuck = pose({ pitch: -30, headPitch: -10, legR: 120, kneeR: 135, legL: 112, kneeL: 140, ground: 0 });
    expect(kinds(auditPoses(frames([actor(tuck, { contact: 'air' })]), opts)).filter((k) => k.startsWith('空中坐姿') || k.startsWith('团身'))).toEqual([]);
  });

  it('关节突跳、一闪而过', () => {
    const seq = [0, 0, 70, 70, 70].map((k) => actor(pose({ kneeR: k, legR: k / 2 })));
    expect(auditPoses(frames(seq), opts).find((f) => f.kind === '关节突跳' && f.joint === '右膝')).toMatchObject({ level: '问题' });
    // 一连几帧都快（疾跑摆腿）只记提示
    const fast = [0, 45, 90, 135, 150].map((k) => actor(pose({ kneeR: k })));
    expect(auditPoses(frames(fast), opts).find((f) => f.kind === '关节突跳' && f.joint === '右膝')).toMatchObject({ level: '提示' });
    const flash = [10, 10, 50, 52, 12, 10].map((e) => actor(pose({ elbowR: e })));
    expect(kinds(auditPoses(frames(flash), opts))).toContain('一闪而过·右肘');
  });

  it('脚滑：脚底贴地、腿一帧一帧换角度，脚在地上蹭；整个人贴地滑的只记提示', () => {
    const skate = Array.from({ length: 20 }, (_, i) => actor(pose({ legR: 30 - 2 * i, legL: -10 + i, kneeR: 10, kneeL: 10 })));
    expect(kinds(auditPoses(frames(skate), opts))).toContain('脚滑·右脚');
    const slide = Array.from({ length: 20 }, (_, i) => actor(pose({ loc: [0, 0.1 * i, 0] })));
    const slid = auditPoses(frames(slide), opts).filter((f) => f.kind === '脚滑');
    expect(slid.length).toBeGreaterThan(0);
    expect(slid.every((f) => f.level === '提示')).toBe(true);
  });

  it('重心出脚：站定时身子往前栽 40°、腿还竖着', () => {
    const lean = Array.from({ length: 12 }, () => actor(pose({ pitch: -40, legR: 40, legL: 40 })));
    expect(auditPoses(frames(lean), opts).find((x) => x.kind === '重心出脚')).toMatchObject({ who: '甲' });
    const stand = Array.from({ length: 12 }, () => actor(pose({})));
    expect(auditPoses(frames(stand), opts).filter((x) => x.kind === '重心出脚')).toEqual([]);
  });

  it('分离轴：两个方盒插进去多深；点到凸包多远', () => {
    const box = (c: [number, number, number]) => ({ c, ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [[number, number, number], [number, number, number], [number, number, number]], h: [1, 1, 1] as [number, number, number] });
    expect(obbPenetration(box([0, 0, 0]), box([1.5, 0, 0]))).toBeCloseTo(0.5);
    expect(obbPenetration(box([0, 0, 0]), box([2.5, 0, 0]))).toBe(0);
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
    expect(outsideHull([0.5, 0.5], sq)).toBe(0);
    expect(outsideHull([2, 0.5], sq)).toBeCloseTo(1);
  });
});
