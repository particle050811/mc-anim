// 极简像素心形界面演出（用户 2026-12-07 定：彻底删除擅自加的字幕与 Boss 血条，零文字干扰）：
// 仅保留直接切自原版 1.20.1 icons.png 的像素锐利红心与金黄吸收心，用于还原 BV1rZgw6qEBn 2 颗红心名场面、
// 残血半颗心颤抖，以及吃下怡人花与阴郁果后的满屏红黄心暴涨与终战碎裂。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { clamp } from '@engine/core/数学.ts';
import type { MinimalHeartsHudProps } from './演出契约.ts';
import { rawUris } from './贴图集.ts';

export type HudOverlayProps = MinimalHeartsHudProps;

/** 从 MC 原版 256×256 icons.png 切出一颗 9×9 像素心（容器 + 填充） */
const PixelHeart: React.FC<{
  kind: 'red' | 'halfRed' | 'gold' | 'empty';
  size?: number;
  shakeY?: number;
}> = ({ kind, size = 24, shakeY = 0 }) => {
  // icons.png (256x256)：空心框 (16, 0)，满红心 (52, 0)，半红心 (61, 0)，满黄心/吸收心 (160, 0)
  const scale = size / 9;
  const fillX = kind === 'red' ? 52 : kind === 'halfRed' ? 61 : kind === 'gold' ? 160 : -1;
  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        transform: `translateY(${shakeY}px)`,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `url(${rawUris.icons})`,
          backgroundSize: `${256 * scale}px ${256 * scale}px`,
          backgroundPosition: `${-16 * scale}px 0px`,
          imageRendering: 'pixelated',
        }}
      />
      {fillX >= 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(${rawUris.icons})`,
            backgroundSize: `${256 * scale}px ${256 * scale}px`,
            backgroundPosition: `${-fillX * scale}px 0px`,
            imageRendering: 'pixelated',
          }}
        />
      )}
    </div>
  );
};

export const HudOverlay: React.FC<MinimalHeartsHudProps> = ({ sec, floatingHearts, malgrumHearts }) => {
  // 紧致排布在屏幕底部中央（原版 MC 玩家血量区），彻底避免像顶部 Boss 血条，同时保留吞服泰坦双果后心数暴涨与碎裂的爽感！
  const redCount = malgrumHearts ? Math.min(40, Math.max(0, Math.round(malgrumHearts.redCount))) : 0;
  const goldCount = malgrumHearts ? Math.min(40, Math.max(0, Math.round(malgrumHearts.goldCount))) : 0;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* 一、致敬 BV1rZgw6qEBn：小雪傀儡头顶悬浮 2 颗满红心，或濒死剧烈颤抖的半颗红心 */}
      {floatingHearts && (
        <div
          style={{
            position: 'absolute',
            left: `${floatingHearts.xPct * 100}%`,
            top: `${floatingHearts.yPct * 100}%`,
            transform: 'translate(-50%, -100%)',
            display: 'flex',
            gap: 6,
            filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.92))',
          }}
        >
          {floatingHearts.mode === 'twoFull' ? (
            <>
              <PixelHeart kind="red" size={34} />
              <PixelHeart kind="red" size={34} />
            </>
          ) : (
            <>
              <PixelHeart kind="halfRed" size={34} shakeY={Math.sin(sec * 52) * 3.5} />
              <PixelHeart kind="empty" size={34} shakeY={Math.cos(sec * 46) * 2.5} />
            </>
          )}
        </div>
      )}

      {/* 二、吞服怡人花与阴郁果后的红心与金黄吸收心暴涨（及终战碎裂），锚于底部玩家状态区 bottom: 38，绝不占顶部天空也不像 Boss 血条 */}
      {malgrumHearts && malgrumHearts.opacity > 0.01 && (redCount > 0 || goldCount > 0) && (
        <div
          style={{
            position: 'absolute',
            bottom: 38,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 780,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 3,
            opacity: clamp(malgrumHearts.opacity, 0, 1),
            filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.9))',
          }}
        >
          {Array.from({ length: redCount }, (_, i) => (
            <PixelHeart
              key={`mr-${i}`}
              kind={malgrumHearts.shattering && i === redCount - 1 ? 'halfRed' : 'red'}
              size={22}
              shakeY={malgrumHearts.shattering ? Math.sin(sec * 48 + i * 1.1) * 3.2 : 0}
            />
          ))}
          {Array.from({ length: goldCount }, (_, i) => (
            <PixelHeart
              key={`mg-${i}`}
              kind="gold"
              size={22}
              shakeY={malgrumHearts.shattering ? Math.cos(sec * 52 + i * 1.3) * 3.6 : 0}
            />
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
};
