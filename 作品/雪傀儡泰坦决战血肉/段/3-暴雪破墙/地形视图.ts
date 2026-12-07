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
  p3aMid: 1.3, // 32.720s -> 3A-2 蓄力高潮切镜：泰坦举臂迎战低仰特写
  p3aEnd: 2.6, // 34.020s -> 3B-1 血肉山咆哮全景
  p3bMid: 3.9, // 35.320s -> 3B-2 蓄力高潮切镜：骨齿巨口与紫核突进特写
  p3bEnd: 5.2, // 36.620s -> 3C-1 16根巨型冰锥环绕
  p3cMid: 6.5, // 37.920s -> 3C-2 蓄力高潮切镜：泰坦挥臂锁敌万锥齐指
  p3cEnd: 7.79, // 39.210s -> 3C-Eye 燃瞳蓄力 + 黑闪断奏
  drop2: 9.75, // 41.170s -> 3D-1 Drop 2 核爆：Boss 扎满 24 根巨型冰锥！
  drop2Mid: 11.05, // 42.470s -> 3D-2 半拍高潮重音切镜：泰坦重砸压阵贯岳震爆
  splash2: 12.34, // 43.760s -> 3E-1 同框对轰 1：胃酸+血肉墙 vs 雪龙卷+雪崩巨浪
  splash2Mid: 13.64, // 45.060s -> 3E-2 半拍高潮重音切镜：泰坦前扑双臂震碎血肉墙并冰封酸液
  splash3: 14.935, // 46.355s -> 3F-1 同框对轰 2：纯白凝雪巨拳砸穿紫光
  splash3Mid: 16.24, // 47.660s -> 3F-2 高潮重音切镜：巨拳深贯崩裂骨齿笼与霜脊爆破
  splash3Peak: 16.89, // 48.310s -> 3F-3 双击高潮切镜：紫核极限过载反扑预警
  end: 17.535, // 48.955s -> Act 4
} as const;

export type Act3PanelId =
  | 'p3aTitanStill'
  | 'p3aTitanReady'
  | 'p3bBossRoar'
  | 'p3bBossMaw'
  | 'p3cSpearHalo'
  | 'p3cSpearAim'
  | 'p3cEyeStrobe'
  | 'p3dImpaledBoss'
  | 'p3dFollowSlam'
  | 'p3eClashTornadoWall'
  | 'p3eClashShatter'
  | 'p3fClashFistCore'
  | 'p3fFistBreak'
  | 'p3fCoreOverload';

/** 返回当前帧真正要显示的画格（每个音乐高潮音都硬切镜头与动作，Drop 2 节末保留 9f A/B 碎切撞击！） */
export const act3VisualAt = (sec: number): {
  panel: Act3PanelId;
  radialBlur: number;
  stutterZoom: number;
  stutterTilt: number;
} => {
  // 12.04–12.34s：3D-2 ↔ 3E-1 9f A/B 碎切
  const st1 = bv4ABStutter(sec, A3.splash2);
  if (st1.active) {
    return {
      panel: st1.useNext ? 'p3eClashTornadoWall' : 'p3dFollowSlam',
      radialBlur: st1.radialBlur,
      stutterZoom: st1.zoomMul,
      stutterTilt: st1.tiltDeg,
    };
  }
  // 14.635–14.935s：3E-2 ↔ 3F-1 9f A/B 碎切
  const st2 = bv4ABStutter(sec, A3.splash3);
  if (st2.active) {
    return {
      panel: st2.useNext ? 'p3fClashFistCore' : 'p3eClashShatter',
      radialBlur: st2.radialBlur,
      stutterZoom: st2.zoomMul,
      stutterTilt: st2.tiltDeg,
    };
  }
  // 17.235–17.535s：3F-3 末尾猛冲径向模糊撞入幕 4 紫核反噬
  const st3 = bv4ABStutter(sec, A3.end);
  if (st3.active) {
    return {
      panel: 'p3fCoreOverload',
      radialBlur: Math.max(st3.radialBlur, 0.55),
      stutterZoom: st3.zoomMul,
      stutterTilt: st3.tiltDeg,
    };
  }

  let panel: Act3PanelId = 'p3fCoreOverload';
  if (sec < A3.p3aMid) panel = 'p3aTitanStill';
  else if (sec < A3.p3aEnd) panel = 'p3aTitanReady';
  else if (sec < A3.p3bMid) panel = 'p3bBossRoar';
  else if (sec < A3.p3bEnd) panel = 'p3bBossMaw';
  else if (sec < A3.p3cMid) panel = 'p3cSpearHalo';
  else if (sec < A3.p3cEnd) panel = 'p3cSpearAim';
  else if (sec < A3.drop2) panel = 'p3cEyeStrobe';
  else if (sec < A3.drop2Mid) panel = 'p3dImpaledBoss';
  else if (sec < A3.splash2) panel = 'p3dFollowSlam';
  else if (sec < A3.splash2Mid) panel = 'p3eClashTornadoWall';
  else if (sec < A3.splash3) panel = 'p3eClashShatter';
  else if (sec < A3.splash3Mid) panel = 'p3fClashFistCore';
  else if (sec < A3.splash3Peak) panel = 'p3fFistBreak';

  return { panel, radialBlur: 0, stutterZoom: 1, stutterTilt: 0 };
};

const camForPanel = (panel: Act3PanelId, sec: number, extraZoom: number, extraRoll: number): Cam => {
  switch (panel) {
    case 'p3aTitanStill':
      // 3A-1：三分法宿命对峙——完整展现纯白泰坦（含 3 颗炭黑纽扣与木棍臂）直面远山紫核
      return steadyPosterCam(
        sec,
        { pos: onGround(776, -616, 25), tgt: [822, -571, 74], lens: 15.6, roll: 0 },
        { start: 0, end: A3.p3aMid, pushZoom: 0.1, entryZoomOut: 0.22, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3aTitanReady':
      // 3A-2（32.72s 高潮切镜）：完整英雄半身仰拍纯白雪傀儡泰坦双臂高举迎战起势（无强光眩斑、完整见 3 颗纽扣）！
      return steadyPosterCam(
        sec,
        { pos: [824, -616, 78], tgt: [798, -574, 74], lens: 16.5, roll: 0 },
        { start: A3.p3aMid, end: A3.p3aEnd, pushZoom: 0.11, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3bBossRoar':
      // 3B-1：广角仰拍三峰 Biomancy 血肉巨山咆哮，触臂狂舞不裁顶且三峰轮廓清晰震撼
      return steadyPosterCam(
        sec,
        { pos: [770, -616, 75], tgt: [845, -566, 105], lens: 16.0, roll: 0 },
        { start: A3.p3aEnd, end: A3.p3bMid, pushZoom: 0.11, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3bBossMaw':
      // 3B-2（35.32s 高潮切镜）：贴近仰冲山腹骨齿巨口与暴走紫核，巨颚踩拍猛张！
      return steadyPosterCam(
        sec,
        { pos: [795, -592, 92], tgt: [842, -568, 102], lens: 20.4, roll: 0 },
        { start: A3.p3bMid, end: A3.p3bEnd, pushZoom: 0.12, entryZoomOut: 0.28, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3cSpearHalo':
      // 3C-1（名场面 A · 万锥环绕）：16.2mm 留足顶部与四周呼吸空间，16 根悬浮冰锥+六芒环与纯白泰坦正面 100% 完整舒展
      return steadyPosterCam(
        sec,
        { pos: [811, -615, 76], tgt: [798, -574, 76], lens: 16.2, roll: 0 },
        { start: A3.p3bEnd, end: A3.p3cMid, pushZoom: 0.1, entryZoomOut: 0.22, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3cSpearAim':
      // 3C-2（37.92s 高潮切镜）：前南偏高英雄斜拍——泰坦正面双臂齐指东方，背后 16 根巨型冰锥扇形列阵全无遮挡！
      return steadyPosterCam(
        sec,
        { pos: [818, -606, 86], tgt: [800, -574, 78], lens: 15.8, roll: 0 },
        { start: A3.p3cMid, end: A3.p3cEnd, pushZoom: 0.11, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3cEyeStrobe': {
      // 3C-Eye（Drop 2 前燃瞳蓄力）：保留南瓜顶缘与雪肩呼吸感，锁定冰蓝霜焰双眼与四周冰锥尖锋
      const u = clamp01((sec - A3.p3cEnd) / (A3.drop2 - A3.p3cEnd));
      return steadyPosterCam(
        sec,
        { pos: [815, -584.5, 72.2], tgt: [798.5, -574.2, 73.4], lens: 19.8 + u * 6.0, roll: 0 },
        { start: A3.p3cEnd, end: A3.drop2, pushZoom: 0.08, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
    }

    case 'p3dImpaledBoss':
      // 3D-1（41.17s Drop 2 核爆 · 冰锥贯岳）：英雄仰角定格暗红三峰血肉巨山扎满 24 根巨型冰锥
      return steadyPosterCam(
        sec,
        { pos: [778, -606, 81], tgt: [846, -568, 108], lens: 16.8, roll: 0 },
        { start: A3.drop2, end: A3.drop2Mid, pushZoom: 0.11, entryZoomOut: 0.34, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3dFollowSlam':
      // 3D-2（42.47s 高潮切镜）：大横幅同框切镜，左泰坦双拳下压补震、右满身冰锥的血肉山剧烈痉挛！
      return steadyPosterCam(
        sec,
        { pos: [782, -626, 84], tgt: [824, -570, 92], lens: 16.5, roll: 0 },
        { start: A3.drop2Mid, end: A3.splash2, pushZoom: 0.11, entryZoomOut: 0.3, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3eClashTornadoWall':
      // 3E-1（43.76s 同框对轰①）：高视野横幅跨页构图——左泰坦高举施法、中雪龙卷雪崩撞向血肉墙胃酸、右三峰巨山对峙
      return steadyPosterCam(
        sec,
        { pos: [794, -638, 86], tgt: [823, -571, 86], lens: 15.8, roll: 0 },
        { start: A3.splash2, end: A3.splash2Mid, pushZoom: 0.09, entryZoomOut: 0.3, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3eClashShatter':
      // 3E-2（45.06s 高潮切镜）：高位斜冲全景对撞——左泰坦前扑怒张双臂、中血肉墙在交锋线炸裂、右冰封酸液与巨山层次分明！
      return steadyPosterCam(
        sec,
        { pos: [798, -634, 92], tgt: [823, -571, 88], lens: 16.4, roll: 0 },
        { start: A3.splash2Mid, end: A3.splash3, pushZoom: 0.1, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3fClashFistCore':
      // 3F-1（46.36s 同框对轰②）：开阔横侧英雄视角——左泰坦凌空俯冲挥出纯白凝雪巨拳砸偏吞星紫光
      return steadyPosterCam(
        sec,
        { pos: [806, -634, 93], tgt: [828, -568, 96], lens: 16.4, roll: 0 },
        { start: A3.splash3, end: A3.splash3Mid, pushZoom: 0.09, entryZoomOut: 0.32, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3fFistBreak':
      // 3F-2（47.66s 高潮切镜）：偏高无遮挡英雄切镜直击纯白凝雪巨拳轰穿骨齿笼与紫核，零红触须遮脸！
      return steadyPosterCam(
        sec,
        { pos: [794, -624, 102], tgt: [830, -569, 98], lens: 17.6, roll: 0 },
        { start: A3.splash3Mid, end: A3.splash3Peak, pushZoom: 0.12, entryZoomOut: 0.28, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p3fCoreOverload':
      // 3F-3（48.31s 双击高潮切镜）：高俯冲压切镜——紫核彻底过载爆亮反扑，直撞第四幕紫核反噬！
      return steadyPosterCam(
        sec,
        { pos: [792, -622, 114], tgt: [834, -568, 97], lens: 17.6, roll: 0 },
        { start: A3.splash3Peak, end: A3.end, pushZoom: 0.12, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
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
