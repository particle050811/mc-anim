// 2.5D 虚拟镜头与类 Live2D 局部微动引擎：为分层手绘插画提供真实视差、3D 透视倾角、呼吸悬浮、风吹波纹与无缝转场。
// 所有量都是秒的纯函数（严禁 Math.random / useCurrentFrame），保证 60fps 逐帧确定与丝滑运动曲线。
import type { CSSProperties, ReactNode } from 'react';
import { clamp01 } from '@engine/core/数学.ts';

export type Camera25DState = {
  /** 画面水平平移（px，正值镜头右移 → 画面左移） */
  x?: number;
  /** 画面垂直平移（px，正值镜头下移 → 画面上移） */
  y?: number;
  /** 推拉缩放（1.0 = 原大） */
  zoom?: number;
  /** 平面滚转角（度） */
  rotateZ?: number;
  /** 3D 仰俯倾角（度，营造真实三维透视推进感） */
  tiltX?: number;
  /** 3D 左右偏航倾角（度） */
  tiltY?: number;
  /** 冲击震动偏移（px） */
  shakeX?: number;
  shakeY?: number;
  /** 整体暗角强度 0..1 */
  vignette?: number;
  /** CSS filter 调色字符串（如饱和度、亮度、色温） */
  filter?: string;
};

export const Stage25D: React.FC<{
  camera: Camera25DState;
  background?: string;
  opacity?: number;
  style?: CSSProperties;
  children: ReactNode;
}> = ({ camera, background = '#07090f', opacity = 1, style, children }) => {
  const {
    tiltX = 0,
    tiltY = 0,
    shakeX = 0,
    shakeY = 0,
    vignette = 0.42,
    filter,
  } = camera;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background,
        overflow: 'hidden',
        opacity: clamp01(opacity),
        perspective: 1400,
        filter,
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformStyle: 'preserve-3d',
          transform: `translate3d(${shakeX.toFixed(2)}px, ${shakeY.toFixed(2)}px, 0) rotateX(${tiltX.toFixed(3)}deg) rotateY(${tiltY.toFixed(3)}deg)`,
        }}
      >
        {children}
      </div>

      {/* 剧场级柔光暗角 */}
      {vignette > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 48%, rgba(5,8,16,${(vignette * 0.85).toFixed(3)}) 100%)`,
          }}
        />
      )}
    </div>
  );
};

export type Layer25DProps = {
  camera: Camera25DState;
  /** 景深倍率：0.25 远景天空，0.65 中景环境，1.0 主体，1.5+ 前景虚化遮挡 */
  depth: number;
  /** 本层额外偏移/缩放/旋转（如 Live2D 局部微动、灵体悬浮） */
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  rotateDeg?: number;
  pivot?: string;
  opacity?: number;
  blurPx?: number;
  blendMode?: CSSProperties['mixBlendMode'];
  filter?: string;
  zIndex?: number;
  style?: CSSProperties;
  children: ReactNode;
};

/** 绑定到虚拟镜头的单个景深图层：自动按 depth 放大位移与推拉，产生真实 2.5D 视差 */
export const Layer25D: React.FC<Layer25DProps> = ({
  camera,
  depth,
  offsetX = 0,
  offsetY = 0,
  scale = 1,
  rotateDeg = 0,
  pivot = '50% 50%',
  opacity = 1,
  blurPx = 0,
  blendMode,
  filter,
  zIndex,
  style,
  children,
}) => {
  const camX = camera.x ?? 0;
  const camY = camera.y ?? 0;
  const camZoom = camera.zoom ?? 1;
  const camRoll = camera.rotateZ ?? 0;

  // 远景缩放变化较轻、前景缩放变化更强，形成电影长焦推拉的纵深呼吸感
  const effZoom = 1 + (camZoom - 1) * (0.35 + depth * 0.65);
  const effX = -camX * depth + offsetX;
  const effY = -camY * depth + offsetY;
  const effRot = camRoll * (0.5 + depth * 0.5) + rotateDeg;
  const totalScale = effZoom * scale;

  const filterParts: string[] = [];
  if (blurPx > 0.05) filterParts.push(`blur(${blurPx.toFixed(2)}px)`);
  if (filter) filterParts.push(filter);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        transformOrigin: pivot,
        transform: `translate3d(${effX.toFixed(2)}px, ${effY.toFixed(2)}px, 0) scale(${totalScale.toFixed(4)}) rotate(${effRot.toFixed(3)}deg)`,
        opacity: clamp01(opacity),
        mixBlendMode: blendMode,
        filter: filterParts.length > 0 ? filterParts.join(' ') : undefined,
        zIndex,
        willChange: 'transform, opacity',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** 类 Live2D 局部呼吸/悬浮/微风摇曳参数求解器（纯函数） */
export const live2dFloat = (
  sec: number,
  options?: { ampY?: number; ampX?: number; ampRot?: number; speed?: number; phase?: number; breathAmp?: number },
) => {
  const ampY = options?.ampY ?? 9;
  const ampX = options?.ampX ?? 3;
  const ampRot = options?.ampRot ?? 1.1;
  const speed = options?.speed ?? 1.45;
  const phase = options?.phase ?? 0;
  const breathAmp = options?.breathAmp ?? 0.012;

  const t = sec * speed + phase;
  return {
    offsetX: Math.sin(t * 0.73) * ampX,
    offsetY: Math.sin(t) * ampY + Math.cos(t * 0.52) * (ampY * 0.25),
    rotateDeg: Math.sin(t * 0.61 + 0.8) * ampRot,
    scale: 1 + Math.sin(t * 1.12 + 0.3) * breathAmp,
  };
};

/** 确定性冲击震动（用于镜 4 强拍红闪/碎裂瞬间的阻尼微震） */
export const impactShake = (elapsedSec: number, ampPx = 14, decayRate = 8.5) => {
  if (elapsedSec < 0 || elapsedSec > 0.7) return { shakeX: 0, shakeY: 0 };
  const env = Math.exp(-elapsedSec * decayRate);
  return {
    shakeX: (Math.sin(elapsedSec * 94) + 0.5 * Math.cos(elapsedSec * 147)) * ampPx * env,
    shakeY: (Math.cos(elapsedSec * 81) + 0.5 * Math.sin(elapsedSec * 129)) * ampPx * 0.82 * env,
  };
};

/** 满幅插画图片渲染器：边缘略微过扫（overscan）防运镜露黑边 */
export const PaintedImage: React.FC<{
  src: string;
  overscan?: number;
  objectFit?: CSSProperties['objectFit'];
  objectPosition?: string;
  style?: CSSProperties;
}> = ({ src, overscan = 1.08, objectFit = 'cover', objectPosition = '50% 50%', style }) => (
  <img
    src={src}
    alt=""
    style={{
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit,
      objectPosition,
      transform: overscan !== 1 ? `scale(${overscan})` : undefined,
      pointerEvents: 'none',
      userSelect: 'none',
      ...style,
    }}
  />
);
