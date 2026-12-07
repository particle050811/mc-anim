// 第三幕（3-暴雪破墙，全局 31.420 – 48.955s，段内 0.000 – 17.535s）：
// 100% 纯正「少量关键帧 Live2D 燃剪 + 同框对轰神图 + 9f A/B 碎切 + WinterElegy 三段二值反相冲击帧」，彻底告别回合制！
// - 0.000–9.750s（静谧蓄力 4 小节，零低音压迫铺垫）：
//   3A(0.00–2.60) 纯白泰坦孤立白毛风 → 3B(2.60–5.20) 血肉巨山暴雪咆哮定格 → 3C(5.20–7.79) 16根巨型冰锥环绕 → 3C-Eye(7.79–9.75) 燃瞳推近 + 1-3-3-2-1 黑闪断奏；
// - 9.750–17.535s（Drop 2 前 3 小节，全同框对轰神图！）：
//   3D(9.75–12.34) 二值反相冲击帧 + Boss 扎满 24 根巨型冰锥结果定格 + 9f A/B 碎切；
//   3E(12.34–14.935) 同框对轰①：胃酸洪流&血肉墙 vs 百格雪龙卷&雪崩巨浪同框绞杀定格 + 9f A/B 碎切；
//   3F(14.935–17.535) 同框对轰②：二值反相冲击帧 + 纯白凝雪巨拳砸穿紫光与骨齿笼 + 12 道 360° 霜脊钉岳爆发 + 9f A/B 碎切！
import type { Cam } from '@engine/core/机位.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import { bv4ABStutter, steadyPosterCam } from '../../画面/手书节奏.ts';
import seg from './段.ts';

export const A3 = {
  p3aEnd: 2.6, // 34.020s -> 3B 血肉山咆哮
  p3bEnd: 5.2, // 36.620s -> 3C 16根巨型冰锥环绕
  p3cEnd: 7.79, // 39.210s -> 3C-Eye 燃瞳蓄力 + 黑闪断奏
  drop2: 9.75, // 41.170s -> 3D Drop 2 核爆：Boss 扎满 24 根巨型冰锥！
  splash2: 12.34, // 43.760s -> 3E 同框对轰 1：胃酸+血肉墙 vs 雪龙卷+雪崩巨浪
  splash3: 14.935, // 46.355s -> 3F 同框对轰 2：纯白凝雪巨拳砸穿紫光与骨齿笼
  end: 17.535, // 48.955s -> Act 4
} as const;

export type Act3PanelId =
  | 'p3aTitanStill'
  | 'p3bBossRoar'
  | 'p3cSpearHalo'
  | 'p3cEyeStrobe'
  | 'p3dImpaledBoss'
  | 'p3eClashTornadoWall'
  | 'p3fClashFistCore';

/** 返回当前帧真正要显示的画格（Drop 2 末尾 0.30s 自动切入 BV1gjaU6qELg 9f@30fps A/B 碎切撞击！） */
export const act3VisualAt = (sec: number): {
  panel: Act3PanelId;
  radialBlur: number;
  stutterZoom: number;
  stutterTilt: number;
} => {
  // 12.04–12.34s：3D ↔ 3E 9f A/B 碎切
  const st1 = bv4ABStutter(sec, A3.splash2);
  if (st1.active) {
    return {
      panel: st1.useNext ? 'p3eClashTornadoWall' : 'p3dImpaledBoss',
      radialBlur: st1.radialBlur,
      stutterZoom: st1.zoomMul,
      stutterTilt: st1.tiltDeg,
    };
  }
  // 14.635–14.935s：3E ↔ 3F 9f A/B 碎切
  const st2 = bv4ABStutter(sec, A3.splash3);
  if (st2.active) {
    return {
      panel: st2.useNext ? 'p3fClashFistCore' : 'p3eClashTornadoWall',
      radialBlur: st2.radialBlur,
      stutterZoom: st2.zoomMul,
      stutterTilt: st2.tiltDeg,
    };
  }
  // 17.235–17.535s：3F 末尾猛冲径向模糊撞入幕 4 紫核反噬
  const st3 = bv4ABStutter(sec, A3.end);
  if (st3.active) {
    return {
      panel: 'p3fClashFistCore',
      radialBlur: Math.max(st3.radialBlur, 0.55),
      stutterZoom: st3.zoomMul,
      stutterTilt: st3.tiltDeg,
    };
  }

  let panel: Act3PanelId = 'p3fClashFistCore';
  if (sec < A3.p3aEnd) panel = 'p3aTitanStill';
  else if (sec < A3.p3bEnd) panel = 'p3bBossRoar';
  else if (sec < A3.p3cEnd) panel = 'p3cSpearHalo';
  else if (sec < A3.drop2) panel = 'p3cEyeStrobe';
  else if (sec < A3.splash2) panel = 'p3dImpaledBoss';
  else if (sec < A3.splash3) panel = 'p3eClashTornadoWall';

  return { panel, radialBlur: 0, stutterZoom: 1, stutterTilt: 0 };
};

const camForPanel = (panel: Act3PanelId, sec: number, extraZoom: number, extraRoll: number): Cam => {
  switch (panel) {
    case 'p3aTitanStill':
      // 3A：纯白雪傀儡泰坦孤立白毛风，水平线死稳、极慢推进 12%
      return steadyPosterCam(
        sec,
        { pos: onGround(764, -592, 20), tgt: [812, -572, 72], lens: 19.8, roll: 0 },
        { start: 0, end: A3.p3aEnd, pushZoom: 0.12, entryZoomOut: 0.22, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3bBossRoar':
      // 3B：反打三峰 Biomancy 血肉巨山在白毛风中张口咆哮定格
      return steadyPosterCam(
        sec,
        { pos: [772, -610, 70], tgt: [850, -568, 102], lens: 18.2, roll: 0 },
        { start: A3.p3aEnd, end: A3.p3bEnd, pushZoom: 0.14, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3cSpearHalo':
      // 3C（用户点名名场面 A · 万锥环绕！）：纯白泰坦周身悬浮 16 根巨型冰锥直指血肉巨山！
      return steadyPosterCam(
        sec,
        { pos: [822, -606, 76], tgt: [796, -574, 75], lens: 19.2, roll: 0 },
        { start: A3.p3bEnd, end: A3.p3cEnd, pushZoom: 0.14, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3cEyeStrobe': {
      // 3C-Eye（Drop 2 前蓄力推近）：锁紧泰坦燃烧冰蓝双眸 + 极广角压迫
      const u = clamp01((sec - A3.p3cEnd) / (A3.drop2 - A3.p3cEnd));
      return steadyPosterCam(
        sec,
        { pos: [810, -586, 82], tgt: [797, -574, 80.5], lens: 27 + u * 8, roll: 0 },
        { start: A3.p3cEnd, end: A3.drop2, pushZoom: 0.08, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
    }

    case 'p3dImpaledBoss':
      // 3D（Drop 2 核爆 · 用户点名名场面 B · 冰锥贯岳！）：省略飞行，血肉巨山已扎满 24 根巨型冰锥！
      return steadyPosterCam(
        sec,
        { pos: [778, -610, 88], tgt: [846, -568, 106], lens: 18.8, roll: 0 },
        { start: A3.drop2, end: A3.splash2, pushZoom: 0.12, entryZoomOut: 0.36, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3eClashTornadoWall':
      // 3E（同框对轰①）：全幅跨页构图——百格雪龙卷 + 覆世雪崩巨浪同时撞碎血肉墙与强酸胃液！
      return steadyPosterCam(
        sec,
        { pos: [786, -634, 98], tgt: [826, -571, 86], lens: 17.6, roll: 0 },
        { start: A3.splash2, end: A3.splash3, pushZoom: 0.12, entryZoomOut: 0.34, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3fClashFistCore':
      // 3F（同框对轰②）：纯白泰坦顶破吞星紫光、凝雪巨拳深砸护核骨齿笼 + 12 道 360° 霜脊钉岳爆发！
      return steadyPosterCam(
        sec,
        { pos: [796, -616, 98], tgt: [836, -568, 96], lens: 19.6, roll: 0 },
        { start: A3.splash3, end: A3.end, pushZoom: 0.12, entryZoomOut: 0.36, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
  }
};

export const act3CamAt = (sec: number): Cam => {
  const v = act3VisualAt(sec);
  return camForPanel(v.panel, sec, v.stutterZoom, v.stutterTilt);
};

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act3CamAt(sec))],
});
