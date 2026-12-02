// 7-监守者钻出（转 1）：第四声叫完 90 刻（4.5 秒，原版 SculkShriekerBlockEntity.tryRespond），尖啸体 5 格里叫出监守者：它从黄叛、刘心忠两人中间的地里钻出来
//   （钻出动画 6.68 秒，前 4.5 秒脚下每刻冒 30 个幽匿块碎屑）。三个人都不敢动（动一下就是振动）。钻出来以后它弯下腰嗅，嗅到黄叛脸前（嗅 4.16 秒，接 7-借刀）。
//   监守者是瞎的，认人靠振动和气味：它先对着离得最近的人。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, lerpV, nearAngle, norm3, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b6 from './06-迫击炮.ts';
import * as b7 from './07-第四声.ts';
import type { Beat, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-监守者钻出';
const SEC = 8;
const { liu: liuFeet, hp: hpFeet } = b6.standoff;
const liFeet = b7.liYingAt(b7.endA).pose.loc as V3;
/** 钻出点：两人中间（离第四声那只尖啸体 4.5 格，原版召唤在 5 格内） */
export const wardenSpawn = G4(-864.3, -51, 217.6);
/** 钻出开始（本段动作秒，在段首前一点：第四声 + 4.5 秒） */
export const emergeA = b7.shriek4Story + 4.5 - storyAt(key, 0);
const EMERGE = 6.68;
const sniffA = emergeA + EMERGE + 0.12;
// 钻出来就对着离得最近、刚射过箭的黄叛（它是瞎的，认振动和气味），钻完了弯腰嗅他
const faceHp = yawFromTo(wardenSpawn, hpFeet);
export const wardenYawAt = (_a: number) => faceHp;
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  if (a < emergeA + EMERGE) anims.钻出 = Math.max(0, a - emergeA);
  else anims.嗅 = a - sniffA;
  const lean = smoothstep01(win(a, sniffA + 0.3, sniffA + 1.1));
  return {
    p: wardenSpawn,
    yaw: wardenYawAt(a) + 180,
    sec: storyAt(key, a),
    anims,
    lean: 22 * lean,
    headPitch: -24 * lean,
    heartbeatTicks: 40,
  };
};

// ---------- 三个人：定住，只有头跟着它转（脚一动就是振动） ----------
const hpEnd = b7.huangPanAt(b7.endA).pose;
const liuEnd = b7.liuAt(b7.endA).pose;
const liEnd = b7.liYingAt(b7.endA);
const headToward = (from: V3, bodyYaw: number, to: V3, k: number) => k * Math.max(-60, Math.min(60, nearAngle(0, yawFromTo(from, to) - bodyYaw)));
/** 头高（脚底往上）为 eye 的人看监守者头顶下 h 那一点的俯仰 */
const pitchTo = (from: V3, eye: number, h: number) => (Math.atan2(h - eye, Math.hypot(wardenSpawn[0] - from[0], wardenSpawn[1] - from[1])) * 180) / Math.PI;
// 它的头随钻出往上冒（emergeProgress：头顶 0.8 秒露地面、3.22 秒整个头出来、6.64 秒站直 3.1 格）
const wardenHeadH = (a: number) => {
  const e = a - emergeA;
  return e < 0.8 ? 0 : e < 3.22 ? lerp(0.2, 1.6, (e - 0.8) / 2.42) : e < 6.64 ? lerp(1.6, 3.0, smoothstep01((e - 3.22) / 3.42)) : 3.0 - 0.6 * smoothstep01(win(a, sniffA + 0.3, sniffA + 1.1));
};
export const huangPanAt = (a: number): HuangPanState => {
  const look = smoothstep01(win(a, 0.25, 0.9));
  const lean = smoothstep01(win(a, sniffA + 0.4, sniffA + 1.2));
  return {
    pose: {
      ...hpEnd,
      headYaw: headToward(hpFeet, hpEnd.yaw ?? 0, wardenSpawn, look),
      headPitch: lerp(hpEnd.headPitch ?? 0, Math.min(38, pitchTo(hpFeet, 1.6, wardenHeadH(a))), look) + 8 * lean,
      pitch: (hpEnd.pitch ?? 0) + 12 * lean,
    },
    bowPull: 0,
  };
};
export const liuAt = (a: number): LiuState => {
  const look = smoothstep01(win(a, 0.15, 0.7));
  return {
    pose: {
      ...liuEnd,
      headYaw: headToward(liuFeet, liuEnd.yaw ?? 0, wardenSpawn, look) + 0.8 * Math.sin(a * 37) * look,
      headPitch: lerp(liuEnd.headPitch ?? 0, Math.min(38, pitchTo(liuFeet, 1.6, wardenHeadH(a))), look),
      // 手慢慢往护盾那边收（手动不出振动）
      armL: (liuEnd.armL ?? 0) + 16 * smoothstep01(win(a, 2.0, 4.0)),
    },
  };
};
export const liYingAt = (a: number): LiYingState => ({
  ...liEnd,
  pose: { ...liEnd.pose, headYaw: headToward(liFeet, liEnd.pose.yaw ?? 0, wardenSpawn, smoothstep01(win(a, 0.3, 1.0))), headPitch: lerp(liEnd.pose.headPitch ?? 0, pitchTo(liFeet, 1.6, wardenHeadH(a)), smoothstep01(win(a, 0.3, 1.0))) },
  trail: undefined,
});

export const times = { emergeA, sniffA, endA: SEC };
const wHead = (h: number) => add3(wardenSpawn, [0, 0, h]);
const toHer = norm3([liFeet[0] - wardenSpawn[0], liFeet[1] - wardenSpawn[1], 0]);
const side: V3 = [toHer[1], -toHer[0], 0];
const toHp = norm3([hpFeet[0] - wardenSpawn[0], hpFeet[1] - wardenSpawn[1], 0]);
const hpSide: V3 = [toHp[1], -toHp[0], 0];
// 两颗头中间：它弯腰后头往黄叛那边探出约 1.1 格
const sniffMid = add3(wardenSpawn, scale3(toHp, 1.6));
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: () => [b7.stuckArrow],
  shield: (a) => b7.shieldAt(b7.endA + a),
  crumbs: [{ t: emergeA, at: wardenSpawn, durationSec: 4.5 }],
  shots: [
    // 裂：西边贴地，前景是刚叫完第四声的尖啸体，后面两人脚中间的地面冒碎屑、两只手扒出来
    { name: '裂', t0: 0, t1: 1.6, cam: dollyShot(0, 1.6, { pos: add3(add3(wardenSpawn, scale3(toHer, 5.2)), [0, 0, 0.6]), tgt: add3(wardenSpawn, [0, 0, 0.5]), lens: 24 }, { pos: add3(add3(wardenSpawn, scale3(toHer, 4.9)), [0, 0, 0.55]), tgt: add3(wardenSpawn, [0, 0, 0.7]), lens: 25 }) },
    // 定：刘心忠侧脸近景，眼睛往下盯着它从地里冒出来的头，一动不敢动
    { name: '定', t0: 1.6, t1: 2.5, cam: (a) => {
      const k = win(a, 1.6, 2.5);
      const toW = norm3([wardenSpawn[0] - liuFeet[0], wardenSpawn[1] - liuFeet[1], 0]);
      const perp: V3 = [-toW[1], toW[0], 0];
      const head = add3(liuFeet, [0, 0, 1.5]);
      // 看点水平往它那边偏三成（它在画面一侧），高度对着他的脸
      const across = lerpV(head, wardenSpawn, 0.3) as V3;
      return { pos: add3(head, add3(scale3(perp, lerp(2.0, 1.85, k)), [0, 0, -0.05])), tgt: [across[0], across[1], head[2] - 0.12], lens: 32 };
    } },
    // 她：她脸前近景，站在羊毛上，手搭着刀柄，眼睛跟着它的头往上抬
    { name: '她', t0: 2.5, t1: 3.3, cam: dollyShot(2.5, 3.3, { pos: add3(liFeet, add3(scale3(toHer, -2.2), add3(scale3(side, -0.7), [0, 0, 1.45]))), tgt: add3(liFeet, [0, 0, 1.5]), lens: 36 }, { pos: add3(liFeet, add3(scale3(toHer, -2.0), add3(scale3(side, -0.7), [0, 0, 1.45]))), tgt: add3(liFeet, [0, 0, 1.55]), lens: 40 }) },
    // 升：东边贴地仰拍，头、肩膀、半个身子从地里升起来；三个人都在画里
    { name: '升', t0: 3.3, t1: 5.4, cam: (a) => {
      const k = smoothstep01(win(a, 3.3, 5.4));
      return { pos: lerpV(G4(-860.2, -50.65, 219.8), G4(-860.6, -50.7, 220.2), k) as V3, tgt: wHead(lerp(1.3, 2.0, k)), lens: 22 };
    } },
    // 立：北边墙脚贴地仰拍它正面，站直了比两个人高出一截；黄叛在画面一边，刘心忠躲在盾后
    { name: '立', t0: 5.4, t1: sniffA + 0.15, cam: dollyShot(5.4, sniffA + 0.15, { pos: G4(-864.0, -50.55, 214.4), tgt: wHead(1.8), lens: 19 }, { pos: G4(-864.2, -50.6, 214.6), tgt: wHead(2.2), lens: 19 }) },
    // 嗅：两颗头的侧面，它弯下腰把脸压到他头顶上嗅，他憋着气往后仰
    { name: '嗅', t0: sniffA + 0.15, t1: 99, cam: dollyShot(sniffA + 0.15, SEC, { pos: add3(sniffMid, add3(scale3(hpSide, 3.1), [0, 0, 2.05])), tgt: add3(sniffMid, [0, 0, 2.15]), lens: 27 }, { pos: add3(sniffMid, add3(scale3(hpSide, 2.8), [0, 0, 2.05])), tgt: add3(sniffMid, [0, 0, 2.15]), lens: 29 }) },
  ],
};
