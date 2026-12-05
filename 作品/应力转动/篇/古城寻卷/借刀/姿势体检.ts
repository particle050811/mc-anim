// 古城借刀 14 段的姿势体检表（anim verify pose 读；渲染代码不 import，改它不动段指纹）：按 1/60 秒把李樱、黄叛、刘心忠这一刻画出来的姿势交给 库/角色/姿势体检.ts 查
// （关节活动度、看着怪的组合、四肢穿身、突跳、脚滑、重心，用户 12-05 要方块人的动作接近真人）。
// 时钟、镜头同 碰撞体检.ts（人按动作秒、镜头按 cameraTime、方块按故事秒）；姿势照 画面.tsx 画出来的：李樱收刀那几帧手臂按收刀约束重解，刘心忠拿杖的右臂先过 liuHoldStaff（追兵.tsx 的 jointed）。
// 地面取这一刻的方块（碎了的去掉、放的羊毛加上），按它判着地、脚滑、重心。监守者、恼鬼不是人形，不查。
import { columnGround } from '@engine/core/体素碰撞.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { PoseActor, PoseFrame, PoseProfile } from '@库/角色/姿势体检.ts';
import { sheathConstraint } from '@库/物品/拔刀剑收刀.ts';
import { liuHeight, liuHoldStaff } from '../../../角色/追兵姿势.ts';
import { shotAt, shotLabels, worldAt } from './碰撞体检.ts';
import { segmentPlan, storyAt, type SegKey } from './时钟.ts';
import { beats } from './戏/全场.ts';
import { actionTime, cameraTime, type Beat } from './戏/类型.ts';

const FPS = 60;
const body = { '李樱': { height: 1.875, headH: 8, torsoD: 4 }, '黄叛': { height: 1.875, headH: 8, torsoD: 4 }, '刘心忠': { height: liuHeight, headH: 10, torsoD: 6 } } as const;

/** 李樱这一刻画出来的姿势：收刀那几帧右臂照 画面.tsx 的 resolveLiYing 按约束重解（sheathConstraint 改 pose 的手臂） */
const liYingPose = (beat: Beat, a: number): FigurePose | null => {
  const raw = beat.liYing(a);
  if (raw.hidden) return null;
  if (!raw.sheathing) return raw.pose;
  const pose = { ...raw.pose };
  sheathConstraint(pose, a, raw.sheathing, (sec) => {
    const r = beat.liYing(sec);
    return [r.pose, r.blade.angle, r.blade.side];
  }, 1);
  return pose;
};

const sampleFrame = (key: SegKey, frame: number): PoseFrame => {
  const beat = beats[key];
  const local = frame / FPS;
  const a = actionTime(local, beat.stops);
  const shot = shotAt(beat, a);
  const { world } = worldAt(storyAt(key, local));
  const groundAt = (x: number, y: number, fromZ: number) => columnGround(world, x, y, fromZ);
  const actors: PoseActor[] = [];
  const li = liYingPose(beat, a);
  if (li) actors.push({ who: '李樱', pose: li, body: body['李樱'], groundAt });
  const hp = beat.huangPan(a);
  if (!hp.hidden) actors.push({ who: '黄叛', pose: hp.pose, body: body['黄叛'], groundAt });
  const liu = beat.liuXinzhong(a);
  if (!liu.hidden) actors.push({ who: '刘心忠', pose: { ...liuHoldStaff(liu.pose), elbowR: liu.pose.elbowR }, body: body['刘心忠'], groundAt });
  return { frame, shot: shotLabels(beat)[beat.shots.indexOf(shot)]!, cam: shot.cam(cameraTime(local, beat.stops)), actors };
};

const profile: PoseProfile = {
  name: '古城借刀',
  fps: FPS,
  aspect: 16 / 9,
  segments: segmentPlan.map((s) => ({ key: s.key, sec: s.sec, frames: Math.round(s.sec * FPS), sample: (n: number) => sampleFrame(s.key, n) })),
  notes: [
    '人：李樱、黄叛、刘心忠照画出来的姿势（李樱收刀那几帧手臂按约束重解、刘心忠拿杖的右臂先过 liuHoldStaff）；监守者、恼鬼不查',
    '地面：动作区方块格（同碰撞体检），这一刻已碎的格去掉、放着的羊毛加上；着地按身上最低那一角离它底下的地面多高（0.18 格以内算着地，最低的是小腿那一节算脚撑地）',
    '刘心忠的长袍下摆是一整块硬的（追兵.tsx 的 skirt，跟着身子不跟腿），抬腿时大腿从下摆里捅出来不算在穿身里',
  ],
};
export default profile;
