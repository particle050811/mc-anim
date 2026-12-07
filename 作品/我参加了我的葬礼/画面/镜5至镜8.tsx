// 镜 5 至 镜 8（后半段：穿窗暖阳史蒂炮夫展翼 → 同机位时光叠化冷雨墓园史蒂炮夫 → 穿云升镜纯头颅仰望消散 → 路线 03 樱花悬崖星辉眼终章）
// 外加全片跨镜无缝光影/云雾转场层，保证 8 镜一气呵成。
import { clamp01, easeInCubic, easeInOutSine, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { GodRaysLayer, RainLayer, SakuraRainLayer, StarDustLayer } from './特效层.tsx';
import { Layer25D, live2dFloat, PaintedImage, Stage25D, type Camera25DState } from './镜头25D.tsx';
import { art } from './素材.ts';

/**
 * 镜 5 + 镜 6 联合同构图时光叠化（8.835–13.235s）：
 * - 镜 5「窗外有孩童在嬉戏」：暖白光晕散开后直接展开开阔无遮挡的暖阳樱花悬崖，展现曾被天穹救下的史蒂炮夫展翼欢笑
 * - 镜 6「他多年后也会在这里」：机位完全锁定连续缓推，1.38s 单段正弦斜向云影时光幕布扫过，暖阳樱花与欢笑原地蜕变为冷雨枯樱墓园与战痕沉默史蒂炮夫！
 */
export const Shot5And6TimeLapse: React.FC<{
  sec: number;
  start5Sec: number;
  start6Sec: number;
  end6Sec: number;
}> = ({ sec, start5Sec, start6Sec, end6Sec }) => {
  if (sec < start5Sec - 0.08 || sec > end6Sec + 0.36) return null;
  const totalDur = end6Sec - start5Sec;
  const pAll = clamp01((sec - start5Sec) / totalDur);
  const local6 = sec - start6Sec;

  // 镜 6 尾声 0.42s 顺势向上升镜（Crane-Up），将向上动量无缝接给镜 7 的穿云升空
  const exitCrane = easeInCubic(clamp01((sec - (end6Sec - 0.42)) / 0.65));

  const cam: Camera25DState = {
    x: lerp(-18, 16, easeInOutSine(pAll)),
    y: lerp(8, -10, easeInOutSine(pAll)) - exitCrane * 95,
    zoom: lerp(1.01, 1.15, easeInOutSine(pAll)) + exitCrane * 0.04,
    rotateZ: lerp(-0.5, 0.4, pAll),
    tiltX: lerp(1.2, -1.4, pAll) - exitCrane * 3.5,
    vignette: lerp(0.24, 0.44, smoothstep(0, 1.2, local6)),
  };

  // 镜 5 已按用户要求彻底移除窗框：暖白光晕散开后直接展开开阔无遮挡的暖阳樱花悬崖与欢笑史蒂炮夫

  // 镜 5 → 镜 6 同机位斜向时光扫描遮罩（单段正弦缓动铺满 1.38s，彻底消除中段骤变闪烁，让暖阳与微笑缓慢化作冷雨墓园）
  const sweepP = easeInOutSine(clamp01((local6 + 0.05) / 1.38));
  const sweepPct = lerp(-24, 124, sweepP);
  const maskGrad = `linear-gradient(116deg, rgba(0,0,0,1) ${(sweepPct - 20).toFixed(1)}%, rgba(0,0,0,0) ${(sweepPct + 20).toFixed(1)}%)`;

  const sweepWaveAlpha = Math.sin(sweepP * Math.PI) * 0.36;
  const warmAlpha = 1 - sweepP;
  const coldAlpha = sweepP;

  const fadeIn = smoothstep(start5Sec - 0.06, start5Sec + 0.22, sec);
  const fadeOut = 1 - smoothstep(end6Sec - 0.06, end6Sec + 0.30, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * fadeOut}>
      {/* 底层（镜 5）：路线 03 暖阳晴空、樱花悬崖与展翼欢笑的史蒂炮夫 */}
      <Layer25D camera={cam} depth={0.60}>
        <PaintedImage src={art.s5Bg} overscan={1.15} />
      </Layer25D>

      {/* 上层（镜 6，像素级同构图对齐）：路线 03 阴雨枯樱墓园、安山岩石碑蓝兰花与低头战痕史蒂炮夫 */}
      {sweepP > 0.002 && (
        <Layer25D
          camera={cam}
          depth={0.60}
          style={{
            WebkitMaskImage: sweepP >= 0.999 ? undefined : maskGrad,
            maskImage: sweepP >= 0.999 ? undefined : maskGrad,
          }}
        >
          <PaintedImage src={art.s6Bg} overscan={1.15} />
        </Layer25D>
      )}

      {/* 时光扫描过渡云影带 */}
      {sweepWaveAlpha > 0.01 && (
        <div
          style={{
            position: 'absolute',
            inset: -80,
            pointerEvents: 'none',
            background: `linear-gradient(116deg, transparent ${(sweepPct - 20).toFixed(1)}%, rgba(196, 224, 245, ${sweepWaveAlpha.toFixed(3)}) ${sweepPct.toFixed(1)}%, transparent ${(sweepPct + 20).toFixed(1)}%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* 氛围切换：暖阳丁达尔光柱 & 轻盈樱瓣 → 冷雨细丝 & 淡淡星尘 */}
      <Layer25D camera={cam} depth={1.35}>
        <GodRaysLayer sec={sec} opacity={warmAlpha * 0.52} tint="rgba(255, 232, 165, 0.26)" />
        <SakuraRainLayer sec={sec} opacity={warmAlpha * 0.78} intensity={0.55} />
        <RainLayer sec={sec} opacity={coldAlpha * 0.50} />
        <StarDustLayer sec={sec} opacity={coldAlpha * 0.42} />
      </Layer25D>
    </Stage25D>
  );
};

/** 镜 7（13.235–15.435s）：「会不会有人能记得」—— 承接升镜穿破云海 + 仰望星空的无盔纯头颅旁观者天穹化作像素星尘消散 */
export const Shot7AscendDissolve: React.FC<{ sec: number; startSec: number; endSec: number }> = ({
  sec,
  startSec,
  endSec,
}) => {
  if (sec < startSec - 0.14 || sec > endSec + 0.34) return null;
  const local = sec - startSec;
  const dur = endSec - startSec;
  const p = clamp01(local / dur);

  // 承接镜 6 向上升镜动量：从下方云海缝隙一路抬升至暮色银河，带轻微侧移绕拍感
  const cam: Camera25DState = {
    x: lerp(-20, 22, easeInOutSine(p)),
    y: lerp(62, -42, easeOutCubic(p)),
    zoom: lerp(1.06, 1.15, p),
    rotateZ: lerp(-0.9, 0.7, p),
    tiltX: lerp(2.8, -2.2, easeOutCubic(p)),
    vignette: 0.38,
  };

  const headFloat = live2dFloat(sec, { ampY: 10, ampX: 4.5, ampRot: 1.8, speed: 1.35, phase: 2.0, breathAmp: 0.016 });
  // 随歌词推进，半透明纯头颅略微变透并轻盈上浮，化作漫天星尘迎接破晓霞光
  const dissolveOpacity = lerp(0.95, 0.74, smoothstep(0.35, dur, local));
  const fadeIn = smoothstep(startSec - 0.10, startSec + 0.28, sec);
  const fadeOut = 1 - smoothstep(endSec - 0.06, endSec + 0.26, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * fadeOut}>
      {/* L0/L1：路线 03 高空暮色云海、下方云隙远去的天空陵园剪影、璀璨银河与右侧初露的破晓金霞 */}
      <Layer25D camera={cam} depth={0.44}>
        <PaintedImage src={art.s7Bg} overscan={1.22} />
      </Layer25D>

      {/* L2：复用全片统一的清晰星辉眼无盔旁观者纯头颅（微仰迎向右侧破晓金光，冷青与暖金双色轮廓辉光，彻底消除旧版发灰割裂） */}
      <Layer25D
        camera={cam}
        depth={1.12}
        offsetX={headFloat.offsetX + lerp(-8, 16, p)}
        offsetY={headFloat.offsetY + lerp(28, -24, easeOutCubic(p))}
        scale={headFloat.scale * lerp(0.96, 1.04, p)}
        rotateDeg={headFloat.rotateDeg + lerp(-4, -9, easeInOutSine(p))}
        opacity={dissolveOpacity}
        filter="drop-shadow(10px -2px 26px rgba(255, 198, 132, 0.72)) drop-shadow(-8px 4px 24px rgba(126, 212, 255, 0.68))"
      >
        <img
          src={art.spectatorHead}
          alt=""
          style={{
            position: 'absolute',
            left: '40%',
            top: '15%',
            width: 266,
            height: 266,
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />
      </Layer25D>

      {/* L3：从头颅边缘剥离向上升腾的 95 颗青紫像素星屑 */}
      <Layer25D camera={cam} depth={1.4}>
        <StarDustLayer sec={sec} mode="dissolve" focusX={645} focusY={315} opacity={0.95} />
      </Layer25D>
    </Stage25D>
  );
};

/** 镜 8 + 静默樱雨尾韵（15.435–18.60s）：「终点前风景多么靓丽」—— 金色逆光破云慢拉全景 + 路线 03 原版 Alex 星辉眼女性天穹回眸 + 95 瓣 60fps 樱花雨 */
export const Shot8SakuraFinale: React.FC<{ sec: number; startSec: number; totalSec: number }> = ({
  sec,
  startSec,
  totalSec,
}) => {
  if (sec < startSec - 0.14) return null;
  const local = Math.max(0, sec - startSec);
  const dur = totalSec - startSec;
  const p = clamp01(local / dur);

  // 宏大温柔的慢拉全景（Golden Pull-Back），越拉越开阔壮美，尾段静定在夕阳樱雨中
  const pullBack = easeOutCubic(p);
  const cam: Camera25DState = {
    x: lerp(14, -4, pullBack),
    y: lerp(-16, 4, pullBack),
    zoom: lerp(1.18, 1.01, pullBack),
    rotateZ: lerp(0.85, 0, pullBack),
    tiltX: lerp(-1.8, 0, pullBack),
    vignette: lerp(0.30, 0.20, pullBack),
  };

  // 原版 Alex 女性天穹温柔呼吸与极轻微迎风晃动
  const heroFloat = live2dFloat(sec, { ampY: 4.5, ampX: 2.0, ampRot: 0.65, speed: 1.2, phase: 0.6, breathAmp: 0.013 });
  const fadeIn = smoothstep(startSec - 0.10, startSec + 0.24, sec);
  // 结尾 0.54s 柔和淡出至暖暗
  const finalFadeOut = 1 - smoothstep(totalSec - 0.54, totalSec, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * finalFadeOut} background="#140c14">
      {/* L0/L1：用户钦定的 06 黄金樱花悬崖、炽烈丁达尔斜阳、晚霞彩虹与浮空空军基地纯净背景 */}
      <Layer25D camera={cam} depth={0.48}>
        <PaintedImage src={art.s8Bg} overscan={1.16} />
      </Layer25D>

      {/* L2：暖阳丁达尔光柱穿过背景与人物之间，产生真实体积逆光包裹感 */}
      <Layer25D camera={cam} depth={0.82}>
        <GodRaysLayer sec={sec} opacity={0.56} tint="rgba(255, 212, 148, 0.28)" />
      </Layer25D>

      {/* L3：原版 Alex 细臂女性天穹（戴黄金逆光钻石头盔、璀璨 06 星辉眼、折叠灰鞘翅与附魔下界合金甲），精准落位画面右侧黄金三分线 */}
      <Layer25D
        camera={cam}
        depth={1.08}
        offsetX={heroFloat.offsetX + lerp(-10, 10, pullBack)}
        offsetY={heroFloat.offsetY + lerp(6, 20, pullBack)}
        scale={heroFloat.scale * lerp(1.06, 0.97, pullBack)}
        rotateDeg={heroFloat.rotateDeg}
        filter="drop-shadow(0 0 28px rgba(255, 198, 128, 0.56))"
      >
        <img
          src={art.s8Fg}
          alt=""
          style={{
            position: 'absolute',
            left: '56%',
            bottom: '-5%',
            width: 565,
            height: 565,
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />
      </Layer25D>

      {/* L4：95 瓣三层景深 60fps 粉色樱花雨满屏飞舞 */}
      <Layer25D camera={cam} depth={1.68}>
        <SakuraRainLayer sec={sec} opacity={0.96} intensity={1.0} />
      </Layer25D>
    </Stage25D>
  );
};

/** 跨镜光学氛围转场叠加层（雨雾下摇 / 蓝雾横移 / 云雾擦除 / 升空穿云薄雾 / 终章金色逆光绽放），确保每次换镜丝滑无断层 */
export const SeamlessTransitionVeil: React.FC<{
  sec: number;
  t12: number;
  t23: number;
  t45: number;
  t67: number;
  t78: number;
}> = ({ sec, t12, t23, t45, t67, t78 }) => {
  // 镜 1 → 镜 2（2.235s）：细雨薄雾自下而上掠过镜头，呼应下摇俯冲并消除双头颅叠影
  const mist12 = Math.max(0, 1 - Math.abs(sec - t12) / 0.24);
  const mist12Alpha = easeInOutSine(mist12) * 0.56;
  const mist12ShiftY = lerp(180, -180, clamp01((sec - (t12 - 0.24)) / 0.48));

  // 镜 2 → 镜 3（4.435s）：极克制的冷青薄雾随镜头横向流过，柔化俯拍到贴地微距的视角切换
  const mist23 = Math.max(0, 1 - Math.abs(sec - t23) / 0.22);
  const mist23Alpha = easeInOutSine(mist23) * 0.36;
  const mist23ShiftX = lerp(220, -220, clamp01((sec - (t23 - 0.22)) / 0.44));

  // 镜 4 → 镜 5（8.835s）：纯净暖白光云雾柔和吞没战场红闪
  const cloud45 = Math.max(0, 1 - Math.abs(sec - t45) / 0.34);
  const cloud45Alpha = easeInOutSine(cloud45) * 0.92;

  // 镜 6 → 镜 7（13.235s）：穿云升空瞬间的柔和银蓝云雾遮罩（自上而下掠过镜头）
  const cloud67 = Math.max(0, 1 - Math.abs(sec - t67) / 0.36);
  const cloud67Alpha = easeInOutSine(cloud67) * 0.78;
  const cloud67ShiftY = lerp(-240, 240, clamp01((sec - (t67 - 0.36)) / 0.72));

  // 镜 7 → 镜 8（15.435s）：金色夕阳玫瑰逆光绽放，连接暮色星空与三年前樱花悬崖
  const bloom78 = Math.max(0, 1 - Math.abs(sec - t78) / 0.38);
  const bloom78Alpha = easeInOutSine(bloom78) * 0.94;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {mist12Alpha > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: -120,
            opacity: mist12Alpha,
            transform: `translateY(${mist12ShiftY.toFixed(1)}px)`,
            background:
              'linear-gradient(180deg, rgba(168,196,222,0) 0%, rgba(168,196,222,0.88) 48%, rgba(140,174,206,0.92) 58%, rgba(140,174,206,0) 100%)',
            filter: 'blur(26px)',
          }}
        />
      )}

      {mist23Alpha > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: -120,
            opacity: mist23Alpha,
            transform: `translateX(${mist23ShiftX.toFixed(1)}px)`,
            background:
              'linear-gradient(90deg, rgba(154,190,214,0) 0%, rgba(154,190,214,0.82) 50%, rgba(154,190,214,0) 100%)',
            filter: 'blur(28px)',
          }}
        />
      )}

      {cloud45Alpha > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: cloud45Alpha,
            background:
              'radial-gradient(circle at 38% 36%, rgba(255,252,240,0.98) 0%, rgba(242,248,255,0.88) 55%, rgba(220,234,248,0.65) 100%)',
          }}
        />
      )}

      {cloud67Alpha > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: -140,
            opacity: cloud67Alpha,
            transform: `translateY(${cloud67ShiftY.toFixed(1)}px)`,
            background:
              'linear-gradient(180deg, rgba(200,220,240,0) 0%, rgba(215,230,246,0.92) 45%, rgba(190,210,235,0.95) 60%, rgba(190,210,235,0) 100%)',
            filter: 'blur(24px)',
          }}
        />
      )}

      {bloom78Alpha > 0.005 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: bloom78Alpha,
            mixBlendMode: 'screen',
            background:
              'radial-gradient(circle at 68% 42%, rgba(255,248,225,1) 0%, rgba(255,204,158,0.88) 42%, rgba(255,152,188,0.45) 78%, rgba(255,152,188,0) 100%)',
          }}
        />
      )}
    </div>
  );
};
