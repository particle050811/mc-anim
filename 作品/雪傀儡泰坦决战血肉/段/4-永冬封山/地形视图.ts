// 第四幕（4-永冬封山，全局 48.955 – 65.400s，段内 0.000 – 16.445s）：
// 100% 纯正「少量关键帧 Live2D 燃剪 + 9f A/B 碎切 + 真空死寂定格 + WinterElegy 三段二值反相冲击帧 + 晴日雪山尾声」！
// - 0.000–2.595s（Bar 4）：零距反噬同框神图（18 条紫红巨触手+紫核星爆震碎泰坦右臂，零黑裂纹零血条！）+ 末尾 9f A/B 碎切；
// - 2.595–5.190s（Bar 5）：独臂泰坦残立白毛风 + 3.890s 零帧 1.35× 突进裂纹南瓜特写硬切；
// - 5.190–7.790s（Bar 6）：5f 径向白闪 → 燃尽拥抱神图（独臂死抱暴走紫核，极寒霜晶蔓延血肉）；
// - 7.790–9.735s（Bar 7前3拍）：1f 冰青闪 → 永冬天穹合围广角（极广角鱼眼加速汇聚）；
// - 9.735–10.385s（Bar 7第4拍，精确 0.65s 真空定格！）：音频抽真空 -30dB + 万千雪粒完全凝滞，焦橙裂纹南瓜独眼回光特写；
// - 10.385–13.295s（Bar 8终结小节）：WinterElegy 三段二值反相冲击帧(+1→-1→+1)+RGB撕裂 → 两波万丈雪山活埋神图（11.78s 5f 白闪切换）；
// - 13.295–16.445s（低音骤断·尾声）：晴空清雾宁静三峰雪山 + 山巅半埋歪斜裂纹南瓜头，柔推淡黑收尾！
import type { Cam } from '@engine/core/机位.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { ANCHORS } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import { bv4ABStutter, steadyPosterCam } from '../../画面/手书节奏.ts';
import seg from './段.ts';

export const A4 = {
  p4aMid: 1.3, // 50.255s -> 4A-2 半拍高潮重音切镜：紫触狂抽、断臂泰坦后仰护身近景
  p4aEnd: 2.595, // 51.550s -> 4B-1 独臂残立全景
  p4bMid: 3.89, // 52.845s -> 4B-2 半拍高潮切镜：零帧 1.35× 突进裂纹南瓜特写
  p4bEnd: 5.19, // 54.145s -> 4C-1 燃尽拥抱紫核（西北视角）
  p4cMid: 6.49, // 55.445s -> 4C-2 半拍高潮切镜：西南低仰极寒霜涌反切
  p4cEnd: 7.79, // 56.745s -> 4D-1 永冬天穹合围广角
  p4dMid: 9.09, // 58.045s -> 4D-2 半拍高潮切镜：雪崩巨浪压顶极限推近
  vacuumStart: 9.735, // 58.690s -> 4E 0.65s 真空暴雪骤停定格
  finalBar: 10.385, // 59.340s -> 4F-1 三段二值冲击帧 + 第一波封山雪浪
  burial2: 11.78, // 60.735s -> 4F-2 5f白闪 + 第二波峰顶雪山合拢
  outro: 13.295, // 62.250s -> 4G 晴日清雾宁静雪山孤南瓜尾声
  end: 16.445, // 65.400s -> 全片结束
} as const;

export type Act4PanelId =
  | 'p4aCounterClash'
  | 'p4aRecoilClose'
  | 'p4bBrokenWide'
  | 'p4bBrokenClose'
  | 'p4cEmbrace'
  | 'p4cFrostSurge'
  | 'p4dSkyConverge'
  | 'p4dAvalancheDrop'
  | 'p4eVacuumFreeze'
  | 'p4fBurialWave1'
  | 'p4fBurialWave2'
  | 'p4gSunnyOutro';

export const act4VisualAt = (sec: number): {
  panel: Act4PanelId;
  radialBlur: number;
  stutterZoom: number;
  stutterTilt: number;
} => {
  // 2.295–2.595s：4A-2 紫核反噬 ↔ 4B-1 独臂残立 9f A/B 碎切撞击！
  const st1 = bv4ABStutter(sec, A4.p4aEnd);
  if (st1.active) {
    return {
      panel: st1.useNext ? 'p4bBrokenWide' : 'p4aRecoilClose',
      radialBlur: st1.radialBlur,
      stutterZoom: st1.zoomMul,
      stutterTilt: st1.tiltDeg,
    };
  }

  let panel: Act4PanelId = 'p4gSunnyOutro';
  if (sec < A4.p4aMid) panel = 'p4aCounterClash';
  else if (sec < A4.p4aEnd) panel = 'p4aRecoilClose';
  else if (sec < A4.p4bMid) panel = 'p4bBrokenWide';
  else if (sec < A4.p4bEnd) panel = 'p4bBrokenClose';
  else if (sec < A4.p4cMid) panel = 'p4cEmbrace';
  else if (sec < A4.p4cEnd) panel = 'p4cFrostSurge';
  else if (sec < A4.p4dMid) panel = 'p4dSkyConverge';
  else if (sec < A4.vacuumStart) panel = 'p4dAvalancheDrop';
  else if (sec < A4.finalBar) panel = 'p4eVacuumFreeze';
  else if (sec < A4.burial2) panel = 'p4fBurialWave1';
  else if (sec < A4.outro) panel = 'p4fBurialWave2';

  return { panel, radialBlur: 0, stutterZoom: 1, stutterTilt: 0 };
};

const SUMMIT_X = ANCHORS.buriedSummit[0];
const SUMMIT_Y = ANCHORS.buriedSummit[1];
const SUMMIT_Z = ANCHORS.buriedSummit[2] + 3.0;

const camForPanel = (panel: Act4PanelId, sec: number, extraZoom: number, extraRoll: number): Cam => {
  switch (panel) {
    case 'p4aCounterClash':
      // 4A-1（48.96s）：零距紫核反噬同框神图——左中遭星爆震碎右臂的纯白泰坦 + 右侧暴走紫核与18条骨刃紫红巨触须
      return steadyPosterCam(
        sec,
        { pos: [776, -616, 94], tgt: [827, -571, 93], lens: 18.8, roll: 0 },
        { start: 0, end: A4.p4aMid, pushZoom: 0.12, entryZoomOut: 0.36, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4aRecoilClose':
      // 4A-2（50.25s 高潮切镜）：偏西开阔仰拍震飞瞬间——断臂泰坦后仰护颜零遮挡，紫红骨刃巨触须在右侧狂暴抽卷！
      return steadyPosterCam(
        sec,
        { pos: [772, -616, 97], tgt: [822, -573, 93], lens: 19.2, roll: 0 },
        { start: A4.p4aMid, end: A4.p4aEnd, pushZoom: 0.12, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4bBrokenWide':
      // 4B-1（51.55s）：完整留白呈现左三分线断臂战损纯白泰坦傲立白毛风雪坡、遥望右三分线再生咆哮的百格血肉巨山
      return steadyPosterCam(
        sec,
        { pos: [762, -606, 79], tgt: [818, -572, 79.5], lens: 18.2, roll: 0 },
        { start: A4.p4aEnd, end: A4.p4bMid, pushZoom: 0.12, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4bBrokenClose':
      // 4B-2（52.85s 零帧突进硬切）：完整框住焦橙裂纹南瓜头 + 熊熊冰蓝独眼 + 下方破损右肩雪块，零挡镜触须
      return steadyPosterCam(
        sec,
        { pos: [817.5, -593.5, 81.8], tgt: [803.6, -575.6, 79.4], lens: 21.6, roll: 0 },
        { start: A4.p4bMid, end: A4.p4bEnd, pushZoom: 0.14, entryZoomOut: 0.22, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4cEmbrace':
      // 4C-1（54.15s 5f 径向白闪切入）：西北偏高英雄机位，100% 清晰直视独臂泰坦左树枝臂横抱暴走紫核！
      return steadyPosterCam(
        sec,
        { pos: [803, -536, 105], tgt: [834.0, -570.5, 97.5], lens: 19.2, roll: 0 },
        { start: A4.p4bEnd, end: A4.p4cMid, pushZoom: 0.12, entryZoomOut: 0.28, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4cFrostSurge':
      // 4C-2（55.44s 高潮反切）：西北低仰仰拍——正面清晰直视泰坦冰蓝独眼与残存左臂紧抱暴走紫核，极寒霜脊从脚下爆冲血肉崖壁！
      return steadyPosterCam(
        sec,
        { pos: [812, -544, 87], tgt: [835.5, -569.5, 99.0], lens: 19.0, roll: 0 },
        { start: A4.p4cMid, end: A4.p4cEnd, pushZoom: 0.12, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4dSkyConverge': {
      // 4D-1（56.75s）：永冬天穹合围史诗对称广角（苍穹风暴云涡压顶 + 毁灭级雪崩巨浪合围）
      const u = clamp01((sec - A4.p4cEnd) / (A4.p4dMid - A4.p4cEnd));
      return steadyPosterCam(
        sec,
        { pos: [746, -596, 91], tgt: [848, -568, 114], lens: 16.4 + u * 1.6, roll: 0 },
        { start: A4.p4cEnd, end: A4.p4dMid, pushZoom: 0.1, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
    }

    case 'p4dAvalancheDrop': {
      // 4D-2（58.04s 真空前最后重音切镜）：低仰疾冲万丈雪崩巨浪压顶合拢，把张力拉到极点！
      const u = clamp01((sec - A4.p4dMid) / (A4.vacuumStart - A4.p4dMid));
      return steadyPosterCam(
        sec,
        { pos: [766, -600, 86], tgt: [844, -568, 110], lens: 18.6 + u * 2.8, roll: 0 },
        { start: A4.p4dMid, end: A4.vacuumStart, pushZoom: 0.12, entryZoomOut: 0.26, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
    }

    case 'p4eVacuumFreeze':
      // 4E（0.65s 真空死寂定格！）：架于南瓜正前方平视偏低处，完整呈现裂纹焦橙正面人脸 + 冰蓝独眼回光 + 满屏悬停雪粒！
      return {
        pos: [822.9, -589.9, 99.6],
        tgt: [835.0, -568.0, 101.2],
        lens: 20.8,
        roll: 0,
      };

    case 'p4fBurialWave1':
      // 4F-1（三段二值反相冲击帧后）：万丈体素白雪巨浪汹涌厚重吞没血肉巨山山腰，第一波封埋大高潮！
      return steadyPosterCam(
        sec,
        { pos: [750, -612, 97], tgt: [852, -568, 109], lens: 17.8, roll: 0 },
        { start: A4.finalBar, end: A4.burial2, pushZoom: 0.12, entryZoomOut: 0.34, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4fBurialWave2':
      // 4F-2（5f 白闪切入）：皑皑厚雪三峰彻底合拢封顶，轮廓雄浑立体，形成两步封埋大高潮！
      return steadyPosterCam(
        sec,
        { pos: [744, -618, 105], tgt: [858, -568, 117], lens: 18.6, roll: 0 },
        { start: A4.burial2, end: A4.outro, pushZoom: 0.12, entryZoomOut: 0.24, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );

    case 'p4gSunnyOutro':
      // 4G（62.25–65.40s 低音骤断·尾声）：晴空清雾宁静雪山，由巍峨清朗三峰全景柔美推进至山巅孤零歪斜裂纹南瓜头
      return steadyPosterCam(
        sec,
        { pos: [762, -618, 118], tgt: [SUMMIT_X, SUMMIT_Y, SUMMIT_Z - 2.2], lens: 19.6, roll: 0 },
        { start: A4.outro, end: A4.end, driftPos: [58, 25, 22], pushZoom: 0.38, extraZoomMul: extraZoom, extraRollDeg: extraRoll },
      );
  }
};

export const act4CamAt = (sec: number): Cam => {
  const v = act4VisualAt(sec);
  return camForPanel(v.panel, sec, v.stutterZoom, v.stutterTilt);
};

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act4CamAt(sec))],
});
