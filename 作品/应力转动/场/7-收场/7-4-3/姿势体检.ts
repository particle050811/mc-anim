// 7-回城报告 的姿势体检表（anim verify pose 读；渲染代码不 import，改它不动段指纹）：照 画面.tsx 摆的人交给 库/角色/姿势体检.ts 查（用户 12-05 要方块人的动作接近真人）。
// 镜 1、2 坑口：刘心忠、黄叛（坑口.ts 的 leaperPose；坑北沿是平的石面，地面取竖井格心那一层）；镜 3～5 室内：刘心忠坐在书桌前写、黄叛靠柱喘息（编排.ts，地面是地板）。
// 刘心忠坐着、黄叛靠着柱子，重心有椅子、柱子撑着，按身子贴着（不查重心）。卫兵是原版 HumanoidModel 那套参数、不是 FigurePose，不查；说话时的点头（sentenceNod）只动头几度，不算。
import type { PoseActor, PoseFrame, PoseProfile } from '@库/角色/姿势体检.ts';
import { liuHeight, liuHoldStaff } from '../../../角色/追兵姿势.ts';
import { shaftCellCenter } from '../../../篇/古城寻卷/边城下坠/编排/坑口.ts';
import { camAt, END, huangPanIndoorPose, liuXinzhongState, roomToWorld, shot2End } from './编排.ts';
import { leaperPose } from './坑口.ts';

const FPS = 60;
const huang = { height: 1.875, headH: 8, torsoD: 4 };
const liu = { height: liuHeight, headH: 10, torsoD: 6 };

const sampleFrame = (frame: number): PoseFrame => {
  const sec = frame / FPS;
  const actors: PoseActor[] = [];
  if (sec < shot2End) {
    const ground = shaftCellCenter()[2];
    const groundAt = () => ground;
    const l = leaperPose('刘', sec), h = leaperPose('黄', sec);
    // 坑口两人画的是 jointed：刘心忠拿杖的右臂先过 liuHoldStaff、肘照编排弯
    if (l) actors.push({ who: '刘心忠', pose: { ...liuHoldStaff(l), elbowR: l.elbowR }, body: liu, groundAt });
    if (h) actors.push({ who: '黄叛', pose: h, body: huang, groundAt });
    return { frame, shot: sec < 2.4 ? '炸出竖井' : '惊魂定调', cam: camAt(sec), actors };
  }
  const floor = roomToWorld([0, 0, 0])[2];
  const groundAt = () => floor;
  const l = liuXinzhongState(sec).pose, h = huangPanIndoorPose(sec);
  actors.push({ who: '刘心忠', pose: { ...l, loc: roomToWorld(l.loc) }, body: liu, groundAt, contact: 'body' });
  actors.push({ who: '黄叛', pose: { ...h, loc: roomToWorld(h.loc) }, body: huang, groundAt, contact: 'body' });
  return { frame, shot: sec < 12.35 ? '疾书' : sec < 15.35 ? '书页' : '急递', cam: camAt(sec), actors };
};

const profile: PoseProfile = {
  name: '7-回城报告',
  fps: FPS,
  aspect: 16 / 9,
  segments: [{ key: '7-回城报告', sec: END, frames: Math.round(END * FPS), sample: sampleFrame }],
  notes: ['镜 1、2 坑口地面按竖井格心那一层（北沿平石面）；室内刘心忠坐着、黄叛靠柱，按身子贴着算（椅子、柱子撑着，不查重心）；卫兵不是 FigurePose，不查'],
};
export default profile;
