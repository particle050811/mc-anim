// 像素锐利 MC 战斗界面演出（2 颗红心 → 吃阴郁果满屏红心黄心疯狂倍增 → 终战不敌碎裂退回残血半颗心 + 双泰坦 Boss 血条 + 极简手书字幕）：
// 直接使用提取自原版 1.20.1 的 icons.png（红心/黄心）与《泰坦生物》原仓的 snow_golem_titan.png Boss 血条贴图！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { clamp } from '@engine/core/数学.ts';
import { rawUris } from './贴图集.ts';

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

export type HudOverlayProps = {
  sec: number;
  /** 小雪傀儡头顶悬浮 2 颗红心（或残血半颗心）的屏幕归一化坐标 [0~1, 0~1] */
  floatingHearts?: {
    xPct: number;
    yPct: number;
    mode: 'twoFull' | 'halfCritical';
  } | null;
  /** 吃阴郁果后满屏疯狂暴涨的红心 & 金黄吸收心演出（0~1 暴涨占比，支持终战碎裂倒退！） */
  malgrumHearts?: {
    redCount: number;
    goldCount: number;
    opacity: number;
    shattering?: boolean;
  } | null;
  /** 原始血肉泰坦 Boss 血条（0~1） */
  fleshBossBar?: { ratio: number; title?: string; opacity: number } | null;
  /** 雪傀儡泰坦专属 Boss 血条（使用《泰坦生物》原仓 snow_golem_titan.png！ratio 0~1） */
  snowTitanBar?: { ratio: number; opacity: number } | null;
  /** 极简手书字幕 */
  caption?: { text: string; sub?: string; opacity: number; tone?: 'white' | 'gold' | 'crimson' } | null;
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  sec,
  floatingHearts,
  malgrumHearts,
  fleshBossBar,
  snowTitanBar,
  caption,
}) => {
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', fontFamily: '"PingFang SC", "Noto Serif SC", "Songti SC", serif' }}>
      {/* 一、顶栏 Boss 血条区 */}
      <div
        style={{
          position: 'absolute',
          top: 22,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          width: 560,
        }}
      >
        {fleshBossBar && fleshBossBar.opacity > 0.01 && (
          <div style={{ width: '100%', opacity: clamp(fleshBossBar.opacity, 0, 1) }}>
            <div
              style={{
                textAlign: 'center',
                color: '#ff9ec2',
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 3,
                textShadow: '0 2px 8px rgba(0,0,0,0.95), 0 0 12px rgba(210,30,120,0.85)',
                marginBottom: 4,
              }}
            >
              {fleshBossBar.title ?? '原始血肉泰坦 · 吞星之岳'}
            </div>
            <div
              style={{
                height: 12,
                background: 'rgba(28, 6, 16, 0.88)',
                border: '2px solid #59162e',
                boxShadow: '0 0 14px rgba(190, 20, 95, 0.7)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${clamp(fleshBossBar.ratio, 0, 1) * 100}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #8a0e32 0%, #e0205c 62%, #c94dff 100%)',
                }}
              />
            </div>
          </div>
        )}

        {snowTitanBar && snowTitanBar.opacity > 0.01 && (
          <div style={{ width: '100%', opacity: clamp(snowTitanBar.opacity, 0, 1), display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div
              style={{
                textAlign: 'center',
                color: '#dff7ff',
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 4,
                textShadow: '0 2px 8px rgba(0,0,0,0.95), 0 0 14px rgba(80,210,255,0.9)',
                marginBottom: 4,
              }}
            >
              雪傀儡泰坦
            </div>
            <div
              style={{
                width: 460,
                height: 16,
                background: 'rgba(10, 26, 42, 0.88)',
                border: '2px solid #7fe0ff',
                boxShadow: '0 0 16px rgba(90, 220, 255, 0.75)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {/* 填充层叠用《泰坦生物》原仓雪傀儡泰坦血条纹理底色 */}
              <div
                style={{
                  width: `${clamp(snowTitanBar.ratio, 0, 1) * 100}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #b8f2ff 0%, #ffffff 55%, #66d9ff 100%)',
                }}
              />
              <img
                src={rawUris.titanBar}
                alt=""
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: 0.28,
                  imageRendering: 'pixelated',
                  mixBlendMode: 'overlay',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 二、经典致敬 BV1rZgw6qEBn：小雪傀儡头顶 2 颗红心（或濒死半颗红心剧烈颤抖！） */}
      {floatingHearts && (
        <div
          style={{
            position: 'absolute',
            left: `${floatingHearts.xPct * 100}%`,
            top: `${floatingHearts.yPct * 100}%`,
            transform: 'translate(-50%, -100%)',
            display: 'flex',
            gap: 5,
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.95))',
          }}
        >
          {floatingHearts.mode === 'twoFull' ? (
            <>
              <PixelHeart kind="red" size={30} />
              <PixelHeart kind="red" size={30} />
            </>
          ) : (
            <>
              <PixelHeart kind="halfRed" size={32} shakeY={Math.sin(sec * 52) * 3.5} />
              <PixelHeart kind="empty" size={32} shakeY={Math.cos(sec * 46) * 2.5} />
            </>
          )}
        </div>
      )}

      {/* 三、吃下阴郁果后满屏疯狂增殖的红心 & 金黄吸收心（以及终战碎裂倒退！位于双 Boss 血条下方避免遮挡） */}
      {malgrumHearts && malgrumHearts.opacity > 0.01 && (
        <div
          style={{
            position: 'absolute',
            top: 120,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 1080,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 3,
            opacity: clamp(malgrumHearts.opacity, 0, 1),
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.9))',
          }}
        >
          {Array.from({ length: Math.min(80, Math.max(0, Math.round(malgrumHearts.redCount))) }, (_, i) => (
            <PixelHeart
              key={`mr-${i}`}
              kind={malgrumHearts.shattering && i === Math.round(malgrumHearts.redCount) - 1 ? 'halfRed' : 'red'}
              size={22}
              shakeY={malgrumHearts.shattering ? Math.sin(sec * 48 + i) * 3 : 0}
            />
          ))}
          {Array.from({ length: Math.min(80, Math.max(0, Math.round(malgrumHearts.goldCount))) }, (_, i) => (
            <PixelHeart
              key={`mg-${i}`}
              kind="gold"
              size={22}
              shakeY={malgrumHearts.shattering ? Math.cos(sec * 52 + i) * 3.5 : 0}
            />
          ))}
        </div>
      )}

      {/* 四、极简高张力手书字幕 */}
      {caption && caption.opacity > 0.01 && (
        <div
          style={{
            position: 'absolute',
            bottom: 46,
            left: '50%',
            transform: 'translateX(-50%)',
            textAlign: 'center',
            opacity: clamp(caption.opacity, 0, 1),
          }}
        >
          <div
            style={{
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: 6,
              color: caption.tone === 'gold' ? '#ffe999' : caption.tone === 'crimson' ? '#ffb3cc' : '#ffffff',
              textShadow: '0 3px 16px rgba(0,0,0,0.96), 0 0 20px rgba(0,0,0,0.85)',
            }}
          >
            {caption.text}
          </div>
          {caption.sub && (
            <div
              style={{
                marginTop: 6,
                fontSize: 18,
                letterSpacing: 4,
                color: 'rgba(235, 244, 255, 0.88)',
                textShadow: '0 2px 10px rgba(0,0,0,0.95)',
              }}
            >
              {caption.sub}
            </div>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
};
