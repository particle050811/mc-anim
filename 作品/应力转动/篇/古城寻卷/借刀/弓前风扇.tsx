// 黄叛弓前的鼓风机和风矢（库/特效/风矢.tsx 的 WindArrowFx，计划见 库/特效/风矢计划.ts）：起转、吸气、压缩光环、放箭的气流锥和冲击。
// 每支箭一个：位置、朝向、显隐由各拍的 bowFans 给（戏/类型.ts 的 BowFanSpec 直接能传）；各拍都把 windStop 排在放箭后 0.25 秒，放箭按它倒推。
// 箭由各拍的 arrows 画，这里不画箭。飞行那一截（螺旋风痕、尾迹、风套、贴地火花）给了 hitAt 才画：箭半路会被刀弹开，按直线画会穿过去。
// visibility 只管鼓风机本体（外壳、轮廓、蓄力和放箭那两盏灯）：风扇收掉以后箭还在飞，尾迹、风痕、箭身的光照画（第三版看片甲 12-03：
//   6-风矢借道 放箭 0.3 秒后整条返回空，飞出去那 1.2 秒什么都没画）。
// 扭曲 bowFanShocks、动态光 bowFanLights 挂到画布上的 ShockDistortion、FxLightPool；打中事件 bowFanImpacts（给了 hitAt 的）交给打击反馈。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import { WindArrowFx, type WindFanLook } from '@库/特效/风矢.tsx';
import { windArrowImpact, windArrowLights, windArrowPlan, windArrowShocks, windArrowTubes, type WindArrowPlan } from '@库/特效/风矢计划.ts';
import type { ImpactEvent } from '@库/特效/追踪弹道.ts';

export type BowWindFan = {
  tip: V3;
  dir: V3;
  spinStart: number;
  windStop: number;
  seed: number;
  visibility: number;
  /** 箭打到哪（场景坐标）：给了才画飞行那一截 */
  hitAt?: V3;
  /** 箭速（格/秒），默认 300（同 戏/风矢.ts 的 firstShot.speed） */
  arrowSpeed?: number;
  /** 地面高度（场景 z）：给了时箭贴地飞一路溅火花扬尘 */
  groundZ?: number;
  /** 贴地火花、扬尘、贴地那盏灯只算这一截（离放箭点的距离，格）：groundZ 是一整片平面，箭只在某一截贴着地（掠过柱顶）时给 */
  sparkSpan?: readonly [number, number];
  /** 沿路撒尘土、幽匿粒子的那一截（离放箭点的距离，格），箭过的那一刻被风推开；不给不撒 */
  dustSpan?: readonly [number, number];
  /** 鼓风机外观，默认 hybrid（实体 + 细发光轮廓 + 叶尖光环） */
  look?: WindFanLook;
};

const WIND_AFTER_RELEASE = 0.25;
// 同一帧里画、灯、扭曲三处拿的是同一批对象（画面.tsx 每帧取一次 bowFans），按对象记住，一帧只算一次计划
const planCache = new WeakMap<BowWindFan, WindArrowPlan>();
export const bowFanPlan = (f: BowWindFan): WindArrowPlan => {
  let plan = planCache.get(f);
  if (!plan) {
    plan = windArrowPlan({ tip: f.tip, dir: f.dir, hitAt: f.hitAt, spinStart: f.spinStart, release: f.windStop - WIND_AFTER_RELEASE, arrowSpeed: f.arrowSpeed, groundZ: f.groundZ, sparkSpan: f.sparkSpan, dustSpan: f.dustSpan, flight: f.hitAt !== undefined, seed: f.seed });
    planCache.set(f, plan);
  }
  return plan;
};

export const BowFans: React.FC<{ t: number; fans: readonly BowWindFan[] }> = ({ t, fans }) => (
  <>
    {fans.map((f) => (
      <WindArrowFx key={f.seed} plan={bowFanPlan(f)} sec={t} look={f.look} arrow={false} visibility={f.visibility} />
    ))}
  </>
);

export const bowFanLights = (fans: readonly BowWindFan[], t: number): FxLight[] => fans.flatMap((f) => windArrowLights(bowFanPlan(f), t, f.visibility));
export const bowFanShocks = (fans: readonly BowWindFan[]): { shocks: Shock[]; tubes: ShockTube[] } => ({
  shocks: fans.flatMap((f) => windArrowShocks(bowFanPlan(f))),
  tubes: fans.flatMap((f) => windArrowTubes(bowFanPlan(f))),
});
export const bowFanImpacts = (fans: readonly BowWindFan[]): ImpactEvent[] => fans.filter((f) => f.hitAt).map((f) => windArrowImpact(bowFanPlan(f)));
