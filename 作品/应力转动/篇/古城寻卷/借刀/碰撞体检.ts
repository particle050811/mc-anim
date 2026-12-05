// 古城借刀 14 段的碰撞、机位体检表（anim verify collide 读；渲染代码不 import，改它不动段指纹）：按 1/60 秒把每段的人、怪摆成方盒，配上这一刻的方块，
// 交给 engine/anim/碰撞体检.ts 查穿模、悬空陷地、镜头入墙贴墙、主体被挡太小出画、前景挡屏。时钟同 画面.tsx：人、镜头按动作秒，碎方块、羊毛按故事秒（画面秒）。
// 身子怎么算（用户要原版碰撞箱 0.6×1.8、0.9×2.9、0.4×0.8，姿势压低、腾空时收一点）：
// - 人：不用一个固定的箱子，照 库/角色/骨架.tsx 的骨架把头、身子、两腿（李樱分大腿小腿）的方盒按这一刻的姿势摆到世界里，蹲、前倾、腾空收腿时自然变矮变短、跟着前倾走；
//   手臂不算（原版碰撞箱也不含手臂，挥刀时手臂常扫过墙边）。身子宽 8 像素 ≈ 0.47 格，比 0.6 的碰撞箱窄，贴着墙站不报。
// - 监守者：照原版模型（asset:模型/角色/监守者）和这一刻的动画（wardenPose：音爆弯腰、嗅、攻击）、前栽、头仰，摆头、身子、两臂、两腿；钻出、挖地时身子本来就在地下，不查穿模和脚。
// - 恼鬼：原版碰撞箱 0.4×0.8（原版恼鬼本来穿墙，报出来由编排定改不改）；死了在倒下的不查穿模。
// 站着：人是姿势的 ground 不为 0、前后 0.15 秒里上下速度都不到 1.5 格/秒、上下加速度不到 8 格/秒²（跳到顶那一下速度是 0）；监守者是不在钻出挖地、速度限 1 格/秒。
// 镜头不算震屏（震屏的平移只有几厘米）。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { FULL_CELL, aabbBox, boxCenter, type CellShapes, type SolidBox } from '@engine/core/体素碰撞.ts';
import type { AuditActor, AuditFrame, BodyPart, CollisionProfile } from '@engine/anim/碰撞体检.ts';
import { MODEL_TO_ENTITY, type EntityModelData, type EntityPart } from '@engine/model/实体模型.tsx';
import { hipMatrix, type FigurePose } from '@库/角色/骨架.tsx';
import { WARDEN, wardenPose } from '@库/生物/监守者.tsx';
import wardenRaw from 'asset:模型/角色/监守者';
import { liuHeight } from '../../../角色/追兵姿势.ts';
import { cityCellToGame, cityCovered, cityGrid, cityShapes } from '../古城戏台/古城碰撞.ts';
import { storyBreakPlan } from './崩碎.ts';
import { segmentPlan, storyAt, type SegKey } from './时钟.ts';
import { beats, woolAt } from './戏/全场.ts';
import { actionTime, cameraTime, type Beat, type VexState, type WardenState } from './戏/类型.ts';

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
  return {
    who,
    parts: [{ name: '头', box: placed(head, [-4, -4, 0, 4, 4, spec.headH]) }, { name: '身子', box: placed(chest, [-4, -spec.torsoD / 2, 12, 4, spec.torsoD / 2, 24]) }, ...leg('R'), ...leg('L')],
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
/** 挡人的、挡视线的（栅栏这些看得穿的当空）两份 */
const worldAt = (story: number): { world: CellShapes; sight: CellShapes } => {
  const { placed: down, growing } = woolAt(story);
  const wool = new Set([...down, ...growing.map((g) => g.w)].map(([x, y, z]) => cellKey(x, y, z)));
  const o = { removed: (i: number) => breakSec[i]! <= story, ...(wool.size ? { placed: (x: number, y: number, z: number) => (wool.has(cellKey(x, y, z)) ? FULL_CELL : undefined) } : {}) };
  return { world: cityShapes(o), sight: cityShapes({ ...o, sight: true }) };
};

/** 同 画面.tsx 的 shotAt：这一段、动作秒 a 用哪一镜 */
const shotAt = (beat: Beat, a: number) => beat.shots.find((s) => a >= s.t0 && a < s.t1) ?? beat.shots[beat.shots.length - 1]!;
// 同一段里重名的镜头加序号，免得报告里并成一条
const shotLabels = (beat: Beat) => beat.shots.map((s, i) => (beat.shots.findIndex((x) => x.name === s.name) === i ? s.name : `${s.name}#${i + 1}`));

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
    actors.push(figureActor(who, st.pose, standing, { shins: true }));
  }
  const w = beat.warden?.(a);
  if (w && !w.hidden) {
    const buried = (w.anims.钻出 !== undefined && w.anims.钻出 < WARDEN.emergeSec) || (w.anims.挖地 !== undefined && w.anims.挖地 < WARDEN.digSec);
    actors.push(wardenActor(w, !buried && !airborne((x) => (beat.warden!(x).hidden ? NaN : beat.warden!(x).p[2]), 1), buried));
  }
  (beat.vexes?.(a) ?? []).forEach((v, i) => {
    if (v.secSinceDeath === undefined || v.secSinceDeath < 1) actors.push(vexActor(i, v));
  });
  return { frame, shot: shotLabels(beat)[beat.shots.indexOf(shot)]!, cam: shot.cam(cameraTime(local, beat.stops)), ...worldAt(storyAt(key, local)), actors, covered: cityCovered };
};

const profile: CollisionProfile = {
  name: '古城借刀',
  fps: FPS,
  aspect: 16 / 9,
  segments: segmentPlan.map((s) => ({ key: s.key, sec: s.sec, frames: Math.round(s.sec * FPS), sample: (n: number) => sampleFrame(s.key, n) })),
  cellToGame: cityCellToGame,
  notes: [
    '方块：动作区方块格（片场存档 片场-古城4x幽匿，游戏 x −1110～−690、y −58～−25、z 170～270），去掉 6-3-6 砸地挖走的坑、崩碎计划这一刻已碎的格，加上这一刻放着的羊毛；砸地落在坑外的散块没算',
    '人：头、身子、两腿（李樱分大腿小腿）照骨架按这一刻的姿势摆，手臂不算；监守者：原版模型按这一刻的动画、前栽摆头、身子、两臂、两腿；恼鬼：原版碰撞箱 0.4×0.8',
    '站着才查脚：人是姿势 ground 不为 0、前后 0.15 秒上下速度都不到 1.5 格/秒、上下加速度不到 8 格/秒²；监守者是不在钻出、挖地，速度限 1 格/秒',
    '镜头：不算震屏；主体是这一镜里离看点最近的次数最多的人或怪（离看点超过 max(4 米, 镜头到看点的一半) 就当这一镜没有主体）；挡视线时栅栏、玻璃板、铁栏杆、梯子看得穿，镜头所在的那片实心也看得穿',
    '没查：箭、迫击炮、护盾、残影穿不穿墙；身子和身子之间；手臂、刀',
  ],
};
export default profile;
