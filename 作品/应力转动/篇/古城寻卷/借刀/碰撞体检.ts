// 古城借刀 14 段的碰撞、机位体检表（anim verify collide 读；渲染代码不 import，改它不动段指纹）：按 1/60 秒把每段的人、怪摆成方盒，配上这一刻的方块，
// 交给 engine/anim/碰撞体检.ts 查穿模、悬空陷地、镜头入墙贴墙、主体被挡太小出画、前景挡屏，和李樱的刀（刀穿身、砍中够不着、碎早了、火花离刀，用户 12-05 要一键排查）。
// 时钟同 画面.tsx：人、镜头、刀按动作秒，碎方块、羊毛按故事秒（画面秒）。
// 身子怎么算（用户要原版碰撞箱 0.6×1.8、0.9×2.9、0.4×0.8，姿势压低、腾空时收一点）：
// - 人：不用一个固定的箱子，照 库/角色/骨架.tsx 的骨架把头、身子、两腿（李樱分大腿小腿）的方盒按这一刻的姿势摆到世界里，蹲、前倾、腾空收腿时自然变矮变短、跟着前倾走；
//   手臂查方块时不算（原版碰撞箱也不含手臂，挥刀时手臂常扫过墙边），只给刀查。身子宽 8 像素 ≈ 0.47 格，比 0.6 的碰撞箱窄，贴着墙站不报。
// - 监守者：照原版模型（asset:模型/角色/监守者）和这一刻的动画（wardenPose：音爆弯腰、嗅、攻击）、前栽、头仰，摆头、身子、两臂、两腿；钻出、挖地时身子本来就在地下，不查穿模和脚。
// - 恼鬼：原版碰撞箱 0.4×0.8（原版恼鬼本来穿墙，报出来由编排定改不改）；死了在倒下的不查穿模。
// 站着：人是姿势的 ground 不为 0、前后 0.15 秒里上下速度都不到 1.5 格/秒、上下加速度不到 8 格/秒²（跳到顶那一下速度是 0）；监守者是不在钻出挖地、速度限 1 格/秒。
// 镜头不算震屏（震屏的平移只有几厘米）。
// 撞了没碎另按事件查：戏里记了撞墙打中（kind wall，冒火星、出声），打中点 2 格以内（格心）还有没碎的实心、前后又没有方块碎的，也记一条（谁取离打中点最近的人、怪）。
// 撞了没碎：人、监守者的速度按动作秒前后各 1/60 秒的脚底（监守者的位置）差算；碰到的格自己或挨着的六格在整部戏那份崩碎计划（碎的格、坑沿压斜的格）和炸开的羊毛里前后 0.25 秒以内碎了算碎了。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { FULL_CELL, aabbBox, boxCenter, type Cell, type CellShapes, type SolidBox } from '@engine/core/体素碰撞.ts';
import { inFrame, linePointDistance, pointBoxDistance, pointSegmentDistance, projectPoint, viewOf, type AuditActor, type AuditFrame, type BladeLine, type BladeStrike, type BodyPart, type CollisionFinding, type CollisionProfile, type ImpactWorld, type StrikeMark, type StrikeSolid } from '@engine/anim/碰撞体检.ts';
import { MODEL_TO_ENTITY, type EntityModelData, type EntityPart } from '@engine/model/实体模型.tsx';
import { bladeInHand, handMatrix, hipMatrix, type FigurePose } from '@库/角色/骨架.tsx';
import { pointAt } from '@库/角色/着地.ts';
import { WARDEN, wardenPose } from '@库/生物/监守者.tsx';
import { PART_Z, bladeCenterY } from '@库/物品/拔刀剑刀身.ts';
import { SHEATH_MOUNT, sheathConstraint } from '@库/物品/拔刀剑收刀.ts';
import { crescentPoint, slashArcFrame } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { SHIELD_PLATES, shieldBasis, shieldToLocal, shieldToWorld, type ShieldFrame } from '@库/特效/护盾术状态.ts';
import { halfStateAt, homingStateAt, type CutShell, type HomingPath } from '@库/特效/追踪弹道.ts';
import wardenRaw from 'asset:模型/角色/监守者';
import { liuHeight, liuHoldStaff } from '../../../角色/追兵姿势.ts';
import { blockAt, cityCellToGame, cityCovered, cityGrid, cityShapes } from '../古城戏台/古城碰撞.ts';
import { storyBreakPlan, woolBreakPlans } from './崩碎.ts';
import { allShieldFx } from './护盾.ts';
import { segmentPlan, segmentSpans, storyAt, type SegKey } from './时钟.ts';
import { allHits, beats, storyOf, woolAt } from './戏/全场.ts';
import { liuStaffHead } from './戏/杖头.ts';
import { actionTime, cameraTime, screenTime, type Beat, type HitEvent, type VexState, type WardenState } from './戏/类型.ts';

const FPS = 60;
const deg = Math.PI / 180;
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const euler = (x: number, y: number, z: number, order: THREE.EulerOrder) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, order));
const at = (m: THREE.Matrix4, p: readonly number[]): V3 => {
  const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m);
  return [v.x, v.y, v.z];
};
/** 局部坐标里的轴对齐盒（像素）经 m 摆到世界里：可能被拉歪（身子竖着压扁时），所以按一个角加三条棱给 */
const placed = (m: THREE.Matrix4, [x0, y0, z0, x1, y1, z1]: readonly number[]): SolidBox => {
  const o = at(m, [x0!, y0!, z0!]);
  const edge = (p: V3): V3 => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  return { origin: o, edges: [edge(at(m, [x1!, y0!, z0!])), edge(at(m, [x0!, y1!, z0!])), edge(at(m, [x0!, y0!, z1!]))] };
};

// ---------- 人：骨架.tsx 的 Figure 怎么摆，这里就怎么摆（头 8 宽、身子 8×12、腿 4×4×12，像素） ----------
// 李樱：库/角色/李樱.tsx（身高 1.875，有小腿）；黄叛、刘心忠：作品/应力转动/角色/追兵.tsx（黄叛 1.875，刘心忠 1.95、村民头 10 高、长袍 6 厚；两人的腿是整根）
type FigureSpec = { height: number; headH: number; torsoD: number; shins: boolean };
const figures = { '李樱': { height: 1.875, headH: 8, torsoD: 4, shins: true }, '黄叛': { height: 1.875, headH: 8, torsoD: 4, shins: false }, '刘心忠': { height: liuHeight, headH: 10, torsoD: 6, shins: false } } satisfies Record<string, FigureSpec>;
// shins：两人画成弯膝（追兵.tsx 的 jointed）时给 true，腿按大腿小腿两节算
export const figureActor = (who: keyof typeof figures, pose: FigurePose, standing: boolean, o: { shins?: boolean } = {}): AuditActor => {
  const spec: FigureSpec = { ...figures[who], ...(o.shins !== undefined ? { shins: o.shins } : {}) };
  const hip = hipMatrix(pose, spec.height);
  const chest = hip.clone().multiply(euler(0, 0, (pose.twist ?? 0) * deg, 'XYZ'));
  const head = chest.clone().multiply(T(0, 0, 24)).multiply(euler(pose.headPitch * deg, 0, pose.headYaw * deg, 'ZXY'));
  const leg = (side: 'R' | 'L'): BodyPart[] => {
    const [x, angle, roll, yaw, knee] = side === 'R' ? [2, pose.legR, pose.legRRoll ?? 0, -(pose.legRYaw ?? 0), pose.kneeR ?? 0] : [-2, pose.legL, -(pose.legLRoll ?? 0), pose.legLYaw ?? 0, pose.kneeL ?? 0];
    const thigh = hip.clone().multiply(T(x, 0, 12));
    if (yaw) thigh.multiply(euler(0, 0, yaw * deg, 'XYZ'));
    thigh.multiply(euler(angle * deg, roll * deg, 0, 'YXZ'));
    const sideName = side === 'R' ? '右' : '左';
    if (!spec.shins) return [{ name: `${sideName}腿`, box: placed(thigh, [-2, -2, -12, 2, 2, 0]) }];
    const shin = thigh.clone().multiply(T(0, 0, -6)).multiply(euler(-knee * deg, 0, 0, 'XYZ'));
    return [{ name: `${sideName}大腿`, box: placed(thigh, [-2, -2, -6, 2, 2, 0]) }, { name: `${sideName}小腿`, box: placed(shin, [-2, -2, -6, 2, 2, 0]) }];
  };
  // 手臂只给刀查：同 骨架.tsx 的 Figure（肩关节在胸扭转后的 (±6, 0, 22)，上臂从肩上 2 像素到肘、前臂从肘往下 6；刘心忠拿杖那只手照 追兵.tsx 先过 liuHoldStaff）
  const armPose = who === '刘心忠' ? { ...liuHoldStaff(pose), elbowR: pose.elbowR } : pose;
  const arm = (side: 'R' | 'L'): BodyPart[] => {
    const [x, angle, roll, yaw, elbow] = side === 'R' ? [6, armPose.armR, armPose.armRRoll, armPose.armRYaw ?? 0, armPose.elbowR ?? 0] : [-6, armPose.armL, -armPose.armLRoll, armPose.armLYaw ?? 0, armPose.elbowL ?? 0];
    const shoulder = chest.clone().multiply(T(x, 0, 22));
    if (yaw) shoulder.multiply(euler(0, 0, yaw * deg, 'XYZ'));
    shoulder.multiply(euler(angle * deg, roll * deg, 0, 'YXZ'));
    const fore = shoulder.clone().multiply(T(0, 0, -4)).multiply(euler(elbow * deg, 0, 0, 'XYZ'));
    const sideName = side === 'R' ? '右' : '左';
    return [{ name: `${sideName}上臂`, box: placed(shoulder, [-2, -2, -4, 2, 2, 2]) }, { name: `${sideName}前臂`, box: placed(fore, [-2, -2, -6, 2, 2, 0]) }];
  };
  return {
    who,
    parts: [{ name: '头', box: placed(head, [-4, -4, 0, 4, 4, spec.headH]) }, { name: '身子', box: placed(chest, [-4, -spec.torsoD / 2, 12, 4, spec.torsoD / 2, 24]) }, ...leg('R'), ...leg('L')],
    arms: [...arm('R'), ...arm('L')],
    ...(standing ? { standing: { feet: [pose.loc[0]!, pose.loc[1]!, pose.loc[2]!] as V3, halfWidth: 0.3 } } : {}),
    chest: at(chest, [0, 0, 18]),
    head: at(head, [0, 0, spec.headH / 2]),
  };
};

// ---------- 监守者：照 库/生物/监守者.tsx 的 bodyMatrix、engine/model/实体模型.tsx 的 Part 一层层乘（脚底 → 朝向 → 前栽 → 模型原点 1.501 格 → 模型坐标 1/16） ----------
const WARDEN_MODEL = (wardenRaw as unknown as { models: { 监守者: EntityModelData } }).models.监守者;
const wardenPartNames: Record<string, string> = { head: '头', body: '身子', right_arm: '右臂', left_arm: '左臂', right_leg: '右腿', left_leg: '左腿' };
const wardenActor = (w: WardenState, standing: boolean, noClip: boolean): AuditActor => {
  // 新动作（疾冲前压、横扫、拉拳这些）的姿势层、原版动画放大倍数一起算进去，同画面的 <Warden>
  const pose = wardenPose({ sec: w.sec, ...w.anims, walkCycle: w.walkCycle, headYaw: w.headYaw, headPitch: w.headPitch, tendril: w.tendril, hurt: w.hurt, heartbeatTicks: w.heartbeatTicks, layer: w.layer, animGain: w.animGain });
  const root = T(w.p[0], w.p[1], w.p[2])
    .multiply(euler(0, 0, w.yaw * deg, 'XYZ'))
    .multiply(euler((w.lean ?? 0) * deg, 0, 0, 'XYZ'))
    .multiply(T(0, 0, 1.501))
    .multiply(MODEL_TO_ENTITY)
    .multiply(new THREE.Matrix4().makeScale(1 / 16, 1 / 16, 1 / 16));
  const parts: BodyPart[] = [];
  const walk = (part: EntityPart, parent: THREE.Matrix4) => {
    const pp = pose[part.name];
    const off = pp?.offset ?? part.pose.offset, rot = pp?.rot ?? part.pose.rot;
    const m = parent.clone().multiply(T(off[0]!, off[1]!, off[2]!)).multiply(euler(rot[0]!, rot[1]!, rot[2]!, 'ZYX'));
    if (pp && pp.scale.some((s) => s !== 1)) m.multiply(new THREE.Matrix4().makeScale(pp.scale[0]!, pp.scale[1]!, pp.scale[2]!));
    // 触角、肋骨是没有厚度的薄片，不算
    const name = wardenPartNames[part.name];
    if (name) for (const c of part.cubes) parts.push({ name, box: placed(m, [...c.from.map((v, i) => v - c.grow[i]!), ...c.from.map((v, i) => v + c.size[i]! + c.grow[i]!)]) });
    for (const child of part.children) walk(child, m);
  };
  walk(WARDEN_MODEL.root, root);
  const center = (n: string) => boxCenter(parts.find((p) => p.name === n)!.box);
  // 脚底：带姿势层的新动作（蹲、嗅、跳）根会跟着上下挪，不一定在脚底，取两腿方盒最低那一角
  const corners = (b: SolidBox) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => b.origin[2] + (i & 1 ? b.edges[0][2] : 0) + (i & 2 ? b.edges[1][2] : 0) + (i & 4 ? b.edges[2][2] : 0));
  const sole = Math.min(...parts.filter((q) => q.name === '右腿' || q.name === '左腿').flatMap((q) => corners(q.box)));
  return { who: '监守者', parts, noClip, ...(standing ? { standing: { feet: [w.p[0], w.p[1], w.layer ? sole : w.p[2]] as V3, halfWidth: WARDEN.box[0] / 2 } } : {}), chest: center('身子'), head: center('头') };
};

// ---------- 恼鬼：原版碰撞箱 0.4×0.8，脚底在实体位置上 ----------
const vexActor = (i: number, v: VexState): AuditActor => ({
  who: `恼鬼${i + 1}`,
  parts: [{ name: '碰撞箱', box: aabbBox([v.p[0] - 0.2, v.p[1] - 0.2, v.p[2]], [v.p[0] + 0.2, v.p[1] + 0.2, v.p[2] + 0.8]) }],
  noClip: v.secSinceDeath !== undefined,
  chest: [v.p[0], v.p[1], v.p[2] + 0.4],
  head: [v.p[0], v.p[1], v.p[2] + 0.6],
});

// ---------- 这一刻的方块：崩碎计划碎了的格去掉（按故事秒，碎块按格各自的时刻），放下还没拆的羊毛加上 ----------
const grid = cityGrid();
const breakSec = new Float64Array(grid.cells.length).fill(Infinity);
for (const [index, sec] of storyBreakPlan.breakSecOf) breakSec[index] = sec;
const cellKey = (x: number, y: number, z: number) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096);
/** 挡人的、挡视线的（栅栏这些看得穿的当空）两份；姿势体检.ts 拿挡人的那份找地面 */
export const worldAt = (story: number): { world: CellShapes; sight: CellShapes } => {
  const { placed: down, growing } = woolAt(story);
  const wool = new Set([...down, ...growing.map((g) => g.w)].map(([x, y, z]) => cellKey(x, y, z)));
  const o = { removed: (i: number) => breakSec[i]! <= story, ...(wool.size ? { placed: (x: number, y: number, z: number) => (wool.has(cellKey(x, y, z)) ? FULL_CELL : undefined) } : {}) };
  return { world: cityShapes(o), sight: cityShapes({ ...o, sight: true }) };
};

// ---------- 撞了没碎：这一刻附近碎没碎（游戏格 → 碎的故事秒） ----------
const brokeSecs = new Map<number, number[]>();
const addBroke = ([x, y, z]: readonly number[], sec: number) => {
  const k = cellKey(x!, y!, z!);
  (brokeSecs.get(k) ?? brokeSecs.set(k, []).get(k)!).push(sec);
};
for (const plan of [storyBreakPlan, ...woolBreakPlans]) {
  for (const c of plan.cells) addBroke(c.game, c.sec);
  for (const c of plan.tiltedCells ?? []) addBroke(c.game, c.sec);
}
const IMPACT_WINDOW = 0.25;
// 碰到的格自己或挨着它的六格（洞沿）前后 IMPACT_WINDOW 秒里碎了算碎了；更早碎的是旧洞沿
const NEIGHBORS = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
const impactWorld = (story: number): ImpactWorld => ({
  brokeNear: (cells) => {
    let earlier = false;
    for (const c of cells) {
      const [x, y, z] = cityCellToGame(c);
      for (const [dx, dy, dz] of NEIGHBORS)
        for (const sec of brokeSecs.get(cellKey(x + dx, y + dy, z + dz)) ?? []) {
          if (Math.abs(sec - story) <= IMPACT_WINDOW) return 'recent';
          if (sec < story) earlier = true;
        }
    }
    return earlier ? 'earlier' : null;
  },
  blockName: (c) => blockAt(cityCellToGame(c)),
});
const velocityOf = (at: (x: number) => readonly number[] | null, a: number): V3 | undefined => {
  const h = 1 / 60;
  const p0 = at(a - h), p1 = at(a + h);
  return p0 && p1 ? [(p1[0]! - p0[0]!) / (2 * h), (p1[1]! - p0[1]!) / (2 * h), (p1[2]! - p0[2]!) / (2 * h)] : undefined;
};

/** 同 画面.tsx 的 shotAt：这一段、动作秒 a 用哪一镜 */
export const shotAt = (beat: Beat, a: number) => beat.shots.find((s) => a >= s.t0 && a < s.t1) ?? beat.shots[beat.shots.length - 1]!;
// 同一段里重名的镜头加序号，免得报告里并成一条
export const shotLabels = (beat: Beat) => beat.shots.map((s, i) => (beat.shots.findIndex((x) => x.name === s.name) === i ? s.name : `${s.name}#${i + 1}`));

// ---------- 刀：同 画面.tsx 的 resolveLiYing（收刀那段手臂按约束重解、刀进鞘时跟着鞘走）、bladeAtFor（握持点 → 出鞘的刀身） ----------
/** 刀身中心线上取的几点（拔刀剑出鞘坐标的 z，像素）：护手 → 刀尖，刀身往刀背弯，分四段 */
const BLADE_Z = [PART_Z.tsuba, 7, 12, 17, PART_Z.tip];
type HeldBlade = { name: '刀' | '刀鞘'; line: BladeLine };
const bladeCache = new WeakMap<Beat, Map<number, HeldBlade | null>>();
/** 李樱这一刻手里的刀（没出鞘、藏着给 null）；连鞘横抽（saya）照刀的方向摆，鞘按刀身那么长算 */
const heldBlade = (beat: Beat, a: number): HeldBlade | null => {
  const cache = bladeCache.get(beat) ?? bladeCache.set(beat, new Map()).get(beat)!;
  if (cache.has(a)) return cache.get(a)!;
  const raw = beat.liYing(a);
  let out: HeldBlade | null = null;
  if (!raw.hidden) {
    let pose = raw.pose, drawn = raw.blade.drawn, m: THREE.Matrix4 | null = null;
    if (raw.sheathing) {
      pose = { ...raw.pose };
      const c = sheathConstraint(pose, a, raw.sheathing, (sec) => {
        const r = beat.liYing(sec);
        return [r.pose, r.blade.angle, r.blade.side];
      }, 1);
      drawn = c.bladeOut ?? drawn;
      if (c.blade) m = hipMatrix(pose, 1.875).multiply(T(SHEATH_MOUNT[0], SHEATH_MOUNT[1], SHEATH_MOUNT[2])).multiply(c.sheath).multiply(c.blade);
    }
    if (drawn || raw.saya) {
      const hand = m ?? handMatrix(pose, 1.875, 'R').multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(pose, raw.blade.angle, raw.blade.side)));
      out = { name: raw.saya ? '刀鞘' : '刀', line: BLADE_Z.map((z) => at(hand, [0, bladeCenterY(z), z])) };
    }
  }
  cache.set(a, out);
  return out;
};

// 刀要碰的人、怪：身上各块连手臂；黄叛左手的弓按手边半径 0.45 的球（弓身 0.9 格高、拿法随手臂），刘心忠的杖按握点下 13 像素到杖头晶体（同 戏/杖头.ts 的挂法）
type Body = { who: string; solids: StrikeSolid[] };
const solidsOf = (act: AuditActor): StrikeSolid[] => [...act.parts, ...(act.arms ?? [])].map((p) => ({ name: p.name, box: p.box }));
const bodiesAt = (beat: Beat, a: number): Body[] => {
  const out: Body[] = [];
  const hp = beat.huangPan(a);
  if (!hp.hidden) {
    const hand = pointAt(hp.pose, 'handL') as unknown as V3;
    out.push({ who: '黄叛', solids: [...solidsOf(figureActor('黄叛', hp.pose, false, { shins: true })), { name: '弓', seg: [hand, hand], radius: 0.45 }] });
  }
  const liu = beat.liuXinzhong(a);
  if (!liu.hidden) {
    const head = liuStaffHead(liu);
    const grip = pointAt({ ...liuHoldStaff(liu.pose), elbowR: liu.pose.elbowR }, 'handR', liuHeight) as unknown as V3;
    const tail: V3 = [0, 1, 2].map((i) => grip[i]! + ((grip[i]! - head[i]!) * 13) / 22.5) as V3;
    out.push({ who: '刘心忠', solids: [...solidsOf(figureActor('刘心忠', liu.pose, false, { shins: true })), { name: '杖', seg: [tail, head], radius: 0.08 }] });
  }
  const w = beat.warden?.(a);
  if (w && !w.hidden) out.push({ who: '监守者', solids: solidsOf(wardenActor(w, false, false)) });
  (beat.vexes?.(a) ?? []).forEach((v, i) => {
    if (v.secSinceDeath === undefined || v.secSinceDeath < 1) out.push({ who: `恼鬼${i + 1}`, solids: solidsOf(vexActor(i, v)) });
  });
  return out;
};
/** 箭：箭尖在实体位置前 0.225、箭尾在后 0.675（库/物品/箭.tsx），十字宽 0.225 */
const arrowSolids = (beat: Beat, a: number): StrikeSolid[] =>
  (beat.arrows?.(a) ?? []).map((ar) => {
    const n = Math.hypot(...ar.dir) || 1;
    const d = ar.dir.map((x) => x / n);
    return { name: '箭', seg: [[0, 1, 2].map((i) => ar.p[i]! - 0.675 * d[i]!) as V3, [0, 1, 2].map((i) => ar.p[i]! + 0.225 * d[i]!) as V3], radius: 0.05 };
  });
/** 炮（苦力怕头，8 像素见方 = 0.5 格，按半径 0.3 的球）：飞着的按弹道，劈开以后按两半（各 0.2） */
const shellSolids = (beat: Beat, a: number): StrikeSolid[] => {
  const ball = (p: readonly number[], r: number): StrikeSolid => ({ name: '炮', seg: [p as V3, p as V3], radius: r });
  const out: StrikeSolid[] = (beat.mortars?.(a) ?? []).map((m) => ball(m.at, 0.3));
  for (const v of beat.homingMortars ?? [])
    v.paths.forEach((path: HomingPath, i) => {
      const cut: CutShell | undefined = v.cuts?.[i];
      if (cut && a >= cut.sec) {
        for (const half of cut.halves) {
          const s = halfStateAt(cut, half, a);
          if (s) out.push(ball(s.p, 0.2));
        }
        return;
      }
      const s = homingStateAt(path, a);
      if (s) out.push(ball(s.p, 0.3));
    });
  return out;
};
/** 护盾：铁魔法护盾术那 7 块薄板（0.1 像素厚，护盾术状态.ts 的 SHIELD_PLATES），各当一个薄方盒 */
const shieldSolids = (f: ShieldFrame): StrikeSolid[] => {
  const { ex, ey, ez } = shieldBasis(f);
  return SHIELD_PLATES.map(({ rect: [x0, y0, x1, y1] }) => ({
    name: '护盾',
    box: { origin: [0, 1, 2].map((i) => f.at[i]! + ex[i]! * x0 + ey[i]! * y0 - ez[i]! * 0.05) as V3, edges: [ex.map((v) => v * (x1 - x0)) as V3, ey.map((v) => v * (y1 - y0)) as V3, ez.map((v) => v * 0.1) as V3] },
  }));
};
/** 这些东西里离 p 最近的（不超过 1.5 格）：认这一下打的是谁 */
const nearest = <T,>(items: readonly T[], solids: (x: T) => readonly StrikeSolid[], p: V3, within = 1.5): T | null => {
  let best: { x: T; d: number } | null = null;
  for (const x of items) {
    const d = Math.min(...solids(x).map((s) => ('box' in s ? pointBoxDistance(p, s.box) : Math.max(0, pointSegmentDistance(p, s.seg[0], s.seg[1]) - s.radius))));
    if (d <= within && (!best || d < best.d)) best = { x, d };
  }
  return best?.x ?? null;
};

const HIT_NAMES: Partial<Record<HitEvent['kind'], string>> = { slash: '砍中', parry: '磕箭', clash: '交锋', cleave: '劈开' };
/** 连鞘横抽记成拳脚（kick、punch）的那几下：这一刻手里是刀鞘、打中点离鞘不到这么远才算鞘打的 */
const SAYA_REACH = 1;
/** 刀的一下前后这么久（动作秒）刀进目标的身子不算刀穿身：砍进去前一两帧、砍过去以后跟着走一截 */
const STRIKE_WINDOW = [-0.1, 0.25] as const;
/** 斩击弧：扫完那一刻刀身每一点离弧头那条半径（环心 → 弧头外沿）不超过这么远（格）；李樱的刀身（护手到刀尖）1.09 格，0.55 ≈ 刀和半径夹 30° */
const ARC_TOL = 0.55;
/** 劈开的炮在刀上炸：炸点离劈开的那一点（这一刻炮在哪）不超过这么远（格），劈开后 0.3 秒以内炸的才看（用户 12-05：劈中那一刻就在刀上炸开） */
const BLAST_TOL = 0.6;

type StrikePlan = { strikes: BladeStrike[]; windows: { who: string; a0: number; a1: number }[] };
const strikePlans = new Map<SegKey, StrikePlan>();
const strikePlan = (key: SegKey): StrikePlan => {
  const hit = strikePlans.get(key);
  if (hit) return hit;
  const beat = beats[key];
  const frameOf = (a: number) => Math.round(screenTime(a, beat.stops) * FPS);
  const shotOf = (a: number) => shotLabels(beat)[beat.shots.indexOf(shotAt(beat, a))]!;
  // 这一帧的镜头（同 sampleFrame：用哪一镜按动作秒，机位按 cameraTime）：打中点在不在画里、画面上差多少像素
  const onCam = (frame: number, p: V3) => {
    const view = viewOf(shotAt(beat, actionTime(frame / FPS, beat.stops)).cam(cameraTime(frame / FPS, beat.stops)), 16 / 9);
    return { view, seen: inFrame(projectPoint(view, p)) };
  };
  const aroundOf = (frame: number, solidsAt: (a: number) => StrikeSolid[]) => (k: number) => {
    const a = actionTime((frame + k) / FPS, beat.stops);
    return { blade: heldBlade(beat, a)?.line ?? null, solids: solidsAt(a) };
  };
  const strikes: BladeStrike[] = [];
  const windows: StrikePlan['windows'] = [];
  const hold = (who: string, t: number) => windows.push({ who, a0: t + STRIKE_WINDOW[0], a1: t + STRIKE_WINDOW[1] });
  // 打中：刀砍、磕、交锋、劈，和拿刀鞘抽的拳脚
  for (const h of beat.hits ?? []) {
    const blade = heldBlade(beat, h.t);
    const saya = blade?.name === '刀鞘' && (h.kind === 'kick' || h.kind === 'punch' || h.kind === 'slash' || h.kind === 'clash') && linePointDistance(blade.line, h.at) < SAYA_REACH;
    if (!HIT_NAMES[h.kind] && !saya) continue;
    const frame = frameOf(h.t);
    // 认这一下打的是谁：磕的是箭、劈的是炮、砍和交锋的是人怪（连手里的弓、杖）
    let target: BladeStrike['target'];
    let solidsAt: ((a: number) => StrikeSolid[]) | null = null;
    if (h.kind === 'parry') {
      // 戏里的箭画到碰上那一刻为止（之后由画面按 arrowVel 画弹飞）：取碰上前一点的箭定方向，摆到打中点上；往后找时箭就停在打中点等刀
      const ar = nearest(arrowSolids(beat, h.t - 1 / 240), (s) => [s], h.at, 3) ?? nearest(arrowSolids(beat, h.t), (s) => [s], h.at);
      if (ar && 'seg' in ar) {
        const d = ar.seg[1].map((v, i) => (v - ar.seg[0][i]!) / 0.9);
        const placed: StrikeSolid = { name: '箭', seg: [h.at.map((v, i) => v - 0.675 * d[i]!) as V3, h.at.map((v, i) => v + 0.225 * d[i]!) as V3], radius: ar.radius };
        [target, solidsAt] = [{ who: '箭', solids: [placed] }, (a) => (a >= h.t ? [placed] : [nearest(arrowSolids(beat, a), (s) => [s], h.at, 3)].filter((s): s is StrikeSolid => !!s))];
      }
    } else if (h.kind === 'cleave') {
      const sh = nearest(shellSolids(beat, h.t), (s) => [s], h.at);
      if (sh) [target, solidsAt] = [{ who: '炮', solids: [sh] }, (a) => [nearest(shellSolids(beat, a), (s) => [s], h.at, 3)].filter((s): s is StrikeSolid => !!s)];
    } else {
      const body = nearest(bodiesAt(beat, h.t), (b) => b.solids, h.at);
      if (body) {
        const vex = body.who.startsWith('恼鬼');
        // 恼鬼按位置认（数组里死满 1 秒的会拿掉，序号会挪）；人、监守者按名字
        const ref = (beat.vexes?.(h.t) ?? [])[Number(body.who.slice(2)) - 1]?.p;
        target = { who: body.who, solids: body.solids };
        solidsAt = (a) => (vex && ref ? (nearest(bodiesAt(beat, a).filter((b) => b.who.startsWith('恼鬼')), (b) => b.solids, ref as V3, 3)?.solids ?? []) : (bodiesAt(beat, a).find((b) => b.who === body.who)?.solids ?? []));
      }
    }
    if (target) hold(target.who, h.t);
    const kill = !!target && target.who.startsWith('恼鬼') && (beat.deaths ?? []).some((d) => Math.abs(d.t - h.t) < 0.02);
    const marks: StrikeMark[] = [{ what: '火花', points: [h.at] }];
    if (h.blade) marks.push({ what: '刀刃火花', points: [h.blade.root, h.blade.tip], fit: 'along' });
    if (h.kind === 'cleave')
      for (const v of beat.homingMortars ?? [])
        for (const cut of v.cuts ?? [])
          if (cut && Math.abs(cut.sec - h.t) < 1e-3) cut.blasts.filter((b) => b.sec - cut.sec < 0.3).forEach((b, i) => marks.push({ what: `炸点${i + 1}（劈开后 ${Math.round((b.sec - cut.sec) * FPS)} 帧）`, points: [b.at], tol: BLAST_TOL, from: [cut.at] }));
    strikes.push({
      frame, shot: shotOf(h.t), what: saya ? '连鞘抽中' : kill ? '砍死' : HIT_NAMES[h.kind]!, at: h.at, ...onCam(frame, h.at), who: '李樱', blade: blade?.line ?? null,
      ...(target ? { target, around: aroundOf(frame, solidsAt!) } : {}), ...(h.kind === 'cleave' || kill ? { breaks: true } : {}), marks,
    });
  }
  // 砍盾、碎盾：护盾那一份裂纹计划里碎的那一下（同 护盾.ts，按故事秒认）
  const shatterSec = allShieldFx.find((f) => f.seg === key)?.plan.shatterSec ?? null;
  for (const h of beat.shieldHits ?? []) {
    if (h.kind !== 'blade') continue;
    const f = beat.shield?.(h.t);
    if (!f) continue;
    const frame = frameOf(h.t);
    const [x, y] = shieldToLocal(f, h.at);
    const shatter = shatterSec !== null && Math.abs(storyOf(key, h.t) - shatterSec) < 1e-6;
    hold('护盾', h.t);
    strikes.push({
      frame, shot: shotOf(h.t), what: shatter ? '碎盾' : '砍盾', at: h.at, ...onCam(frame, h.at), who: '李樱', blade: heldBlade(beat, h.t)?.line ?? null,
      target: { who: '护盾', solids: shieldSolids(f) }, around: aroundOf(frame, (a) => { const g = beat.shield?.(a); return g ? shieldSolids(g) : []; }),
      ...(shatter ? { breaks: true } : {}), marks: [{ what: '裂纹起点', points: [shieldToWorld(f, x, y, 0)] }],
    });
  }
  // 斩击弧：扫完那一刻弧头那条半径该顺着刀身（7-交手 硬架那一刀：刀尖三点的外接圆放大 1.3 倍，弧被推到刀下面一截，用户 12-05）
  for (const art of beat.swordArts ?? []) {
    if (art.kind !== 'arc') continue;
    const arc = art.arc;
    const end = arc.sec + (arc.sweepSec ?? 5 / 60);
    const blade = heldBlade(beat, end);
    const f = slashArcFrame(arc, end - 1e-6);
    if (!blade || !f) continue;
    const head = crescentPoint(f, f.a1, f.rOut);
    strikes.push({ frame: frameOf(end), shot: shotOf(end), what: '斩击弧', at: head, ...onCam(frameOf(end), head), who: '李樱', blade: blade.line, marks: [{ what: '弧头', points: [f.center, head], fit: 'cover', tol: ARC_TOL }] });
  }
  strikes.sort((x, y) => x.frame - y.frame);
  const plan = { strikes, windows };
  strikePlans.set(key, plan);
  return plan;
};

const sampleFrame = (key: SegKey, frame: number): AuditFrame => {
  const beat = beats[key];
  const local = frame / FPS;
  const a = actionTime(local, beat.stops);
  const shot = shotAt(beat, a);
  const actors: AuditActor[] = [];
  // 在空中：前后 0.15 秒里上下速度超过 limit，或者上下加速度超过 8 格/秒²（跳到最高点那几帧速度是 0，加速度还是重力）；藏着的那几刻给 NaN，比大小都不成立、不算
  const h = 1 / 60;
  const airborne = (z: (x: number) => number, limit: number) =>
    [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].some((d) => Math.abs((z(a + d + h / 2) - z(a + d - h / 2)) / h) > limit) || Math.abs((z(a + h) - 2 * z(a) + z(a - h)) / (h * h)) > 8;
  const people = [
    ['李樱', beat.liYing],
    ['黄叛', beat.huangPan],
    ['刘心忠', beat.liuXinzhong],
  ] as const;
  for (const [who, of] of people) {
    const st = of(a);
    if (st.hidden) continue;
    const standing = st.pose.ground !== 0 && !airborne((x) => (of(x).hidden ? NaN : of(x).pose.loc[2]!), 1.5);
    // 借刀里两个追兵都画成弯膝（画面.tsx 给 jointed），腿按两节算
    const velocity = velocityOf((x) => (of(x).hidden ? null : of(x).pose.loc), a);
    actors.push({ ...figureActor(who, st.pose, standing, { shins: true }), ...(velocity ? { velocity } : {}) });
  }
  const w = beat.warden?.(a);
  if (w && !w.hidden) {
    const buried = (w.anims.钻出 !== undefined && w.anims.钻出 < WARDEN.emergeSec) || (w.anims.挖地 !== undefined && w.anims.挖地 < WARDEN.digSec);
    const velocity = velocityOf((x) => (beat.warden!(x).hidden ? null : beat.warden!(x).p), a);
    actors.push({ ...wardenActor(w, !buried && !airborne((x) => (beat.warden!(x).hidden ? NaN : beat.warden!(x).p[2]), 1), buried), ...(velocity ? { velocity } : {}) });
  }
  (beat.vexes?.(a) ?? []).forEach((v, i) => {
    if (v.secSinceDeath === undefined || v.secSinceDeath < 1) actors.push(vexActor(i, v));
  });
  const story = storyAt(key, local);
  const held = heldBlade(beat, a);
  const striking = [...new Set(strikePlan(key).windows.filter((w) => a >= w.a0 && a <= w.a1).map((w) => w.who))];
  const blades = held ? [{ who: '李樱', name: held.name, line: held.line, striking }] : [];
  return { frame, shot: shotLabels(beat)[beat.shots.indexOf(shot)]!, cam: shot.cam(cameraTime(local, beat.stops)), ...worldAt(story), actors, covered: cityCovered, impact: impactWorld(story), blades };
};

/** 撞墙打中了、贴着的方块却没碎（按事件查，逐帧的身子不一定碰得到：手臂、护盾、刀撞上的那一下） */
const wallHitFindings = (key: SegKey): CollisionFinding[] => {
  const beat = beats[key];
  return allHits
    .filter((h) => h.seg === key && h.kind === 'wall')
    .flatMap((h): CollisionFinding[] => {
      const { world } = worldAt(h.story);
      const cells: Cell[] = [];
      const base = h.at.map(Math.floor);
      // 打中点 2 格以内（格心）的实心：火星照在上面的那几格
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++)
          for (let dz = -2; dz <= 2; dz++) {
            const c: Cell = [base[0]! + dx, base[1]! + dy, base[2]! + dz];
            if (!world(...c)?.length) continue;
            if (Math.hypot(c[0] + 0.5 - h.at[0], c[1] + 0.5 - h.at[1], c[2] + 0.5 - h.at[2]) <= 2) cells.push(c);
          }
      // 2 格内没有实心：火星冒在半空（7-碎盾 4962：刘心忠被一拳轰飞，火星照在身后那面幽匿墙前面，墙没碎），报最近的实心（4 格内）
      let airDist = 0;
      if (!cells.length) {
        const around: { c: Cell; d: number }[] = [];
        for (let dx = -4; dx <= 4; dx++)
          for (let dy = -4; dy <= 4; dy++)
            for (let dz = -4; dz <= 4; dz++) {
              const c: Cell = [base[0]! + dx, base[1]! + dy, base[2]! + dz];
              if (world(...c)?.length) around.push({ c, d: Math.hypot(c[0] + 0.5 - h.at[0], c[1] + 0.5 - h.at[1], c[2] + 0.5 - h.at[2]) });
            }
        around.sort((x, y) => x.d - y.d);
        if (!around.length) return [];
        airDist = around[0]!.d;
        cells.push(...around.filter((x) => x.d <= airDist + 0.8).slice(0, 4).map((x) => x.c));
      }
      // 一格一格看：自己或挨着的格这一下碎了的不算（洞、洞沿），剩下没碎的才报
      const iw = impactWorld(h.story);
      const left = cells.map((c) => ({ c, near: iw.brokeNear([c]) })).filter((x) => x.near !== 'recent');
      if (!left.length) return [];
      const near = left.every((x) => x.near === 'earlier') ? 'earlier' : null;
      cells.splice(0, cells.length, ...left.map((x) => x.c));
      // 谁：打中那一刻离打中点最近的人、怪，速度取打中前一帧
      const a = h.t - 1 / 60;
      const bodies: { who: string; p: (x: number) => readonly number[] | null; lift: number }[] = [
        { who: '李樱', p: (x) => (beat.liYing(x).hidden ? null : beat.liYing(x).pose.loc), lift: 1 },
        { who: '黄叛', p: (x) => (beat.huangPan(x).hidden ? null : beat.huangPan(x).pose.loc), lift: 1 },
        { who: '刘心忠', p: (x) => (beat.liuXinzhong(x).hidden ? null : beat.liuXinzhong(x).pose.loc), lift: 1 },
        ...(beat.warden ? [{ who: '监守者', p: (x: number) => (beat.warden!(x).hidden ? null : beat.warden!(x).p), lift: 1.5 }] : []),
      ];
      let best: { who: string; d: number; v?: V3 } | null = null;
      for (const b of bodies) {
        const p = b.p(h.t);
        if (!p) continue;
        const d = Math.hypot(p[0]! - h.at[0], p[1]! - h.at[1], p[2]! + b.lift - h.at[2]);
        if (!best || d < best.d) best = { who: b.who, d, v: velocityOf(b.p, a) };
      }
      const speed = best?.v ? Math.hypot(...best.v) : 0;
      const frame = Math.round((h.story - segmentSpans[key].start) * FPS);
      const names = [...new Set(cells.map((c) => (blockAt(cityCellToGame(c)) ?? '?').replace(/^minecraft:/, '').replace(/\[.*$/, '')))].slice(0, 3).join('、');
      const fix = airDist
        ? `撞墙打中冒在半空（离最近的实心格心 ${airDist.toFixed(1)} 格）：让他真撞上这面墙并撞碎（撞穿或撞出坑），或把打中挪到墙上`
        : near === 'earlier'
          ? '打在先前碎出的洞沿上：洞再开大一圈，或这一下再崩一圈'
          : '撞墙打中冒火星、方块没碎：墙薄撞穿、墙厚撞出坑，碰到的几格崩飞';
      return [{ kind: '撞了没碎', level: '问题', who: best && best.d < 4 ? best.who : '（打中事件）', shot: shotLabels(beat)[beat.shots.indexOf(shotAt(beat, h.t))]!, part: `撞墙打中 强度 ${h.strength}`, first: frame, last: frame, worstFrame: frame, worst: speed, unit: '格/秒', frames: 1, cells: cells.slice(0, 6), hint: `${names}；${fix}` }];
    });
};

const profile: CollisionProfile = {
  name: '古城借刀',
  fps: FPS,
  aspect: 16 / 9,
  segments: segmentPlan.map((s) => ({ key: s.key, sec: s.sec, frames: Math.round(s.sec * FPS), sample: (n: number) => sampleFrame(s.key, n) })),
  cellToGame: cityCellToGame,
  extraFindings: (key) => wallHitFindings(key as SegKey),
  strikes: (key) => strikePlan(key as SegKey).strikes,
  notes: [
    '方块：动作区方块格（片场存档 片场-古城4x幽匿，游戏 x −1110～−690、y −58～−25、z 170～270），去掉 6-3-6 砸地挖走的坑、崩碎计划这一刻已碎的格，加上这一刻放着的羊毛；砸地落在坑外的散块没算',
    '人：头、身子、两腿（李樱分大腿小腿）照骨架按这一刻的姿势摆，手臂查方块时不算、只给刀查；监守者：原版模型按这一刻的动画、前栽摆头、身子、两臂、两腿；恼鬼：原版碰撞箱 0.4×0.8',
    '站着才查脚：人是姿势 ground 不为 0、前后 0.15 秒上下速度都不到 1.5 格/秒、上下加速度不到 8 格/秒²；监守者是不在钻出、挖地，速度限 1 格/秒',
    '镜头：不算震屏；主体是这一镜里离看点最近的次数最多的人或怪（离看点超过 max(4 米, 镜头到看点的一半) 就当这一镜没有主体）；挡视线时栅栏、玻璃板、铁栏杆、梯子看得穿，镜头所在的那片实心也看得穿',
    '撞了没碎：人、监守者快过 6 格/秒、身子贴上（0.15 格以内）没碎的实心，碰到的格自己和挨着的六格前后 0.25 秒都没碎（崩碎计划的碎格、坑沿压斜格、炸开的羊毛）；腿（监守者连臂）踩在脚底那一层的不算，正往外离开的那一面不算',
    '刀：刀身取护手到刀尖的中心线（照画面的握法、收刀约束，连鞘横抽那几帧按鞘算），人加上手臂；黄叛的弓按左手边半径 0.45 的球、刘心忠的杖按握点下 13 像素到杖头、箭按模型 0.9 长、炮按半径 0.3 的球（劈开后两半各 0.2）、护盾按 7 块薄板',
    '刀的每一下：戏里记的 slash、parry、clash、cleave 打中，连鞘那几帧的拳脚（打中点离鞘不到 1 格），刀砍的护盾挨打，斩击弧；打的是谁按打中点认（磕的是箭、劈的是炮、别的是人怪，1.5 格以内最近的那个）；恼鬼同一刻死了的算砍死、劈炮算劈开、护盾裂纹计划里碎的那一下算碎盾，这几样记碎早了',
    `阈值：刀穿身插进 0.08 格以上（前 0.1 秒到后 0.25 秒在砍他的不算），够不着、碎早了离目标表面 0.2 格以上（碎早了刀刚走 3 帧以内的不算），火花、刀刃火花、裂纹起点离刀 0.25 格以上，劈开后 0.3 秒内的炸点离劈开处 ${BLAST_TOL} 格以上，斩击弧扫完那一刻刀身离弧头那条半径 ${ARC_TOL} 格以上（≈ 刀和半径夹 30°）`,
    '没查：箭、迫击炮、护盾、残影穿不穿墙；身子和身子之间（监守者的拳打进人头这类）；刀插进方块；别的剑技（迅冲斩、次元斩）的落点',
  ],
};
export default profile;
