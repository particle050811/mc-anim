// 60fps 程序化氛围与 Minecraft 世界观特效层：细雨、旁观者星尘与穿透涟漪、极限模式红心与东区人数 HUD、紫电碎片、暖阳丁达尔光柱、三层景深樱花雨。
// 全部使用 engine/core/数学.ts 的 mulberry32 确定性生成，纯时间函数，零 Math.random。
import { clamp01, easeOutCubic, mulberry32 } from '@engine/core/数学.ts';

type ParticleSeed = {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  phase: number;
  rotSpeed: number;
  alpha: number;
  depth: number;
  hueShift: number;
};

const makeSeeds = (seed: number, count: number): readonly ParticleSeed[] => {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => ({
    x: rng(),
    y: rng(),
    size: 0.45 + rng() * 1.15,
    speedX: -0.5 + rng(),
    speedY: 0.4 + rng() * 0.9,
    phase: rng() * Math.PI * 2,
    rotSpeed: (-1 + rng() * 2) * 140,
    alpha: 0.35 + rng() * 0.65,
    depth: rng(),
    hueShift: rng(),
  }));
};

const rainSeeds = makeSeeds(109091, 90);
const starSeeds = makeSeeds(209092, 75);
const dissolveSeeds = makeSeeds(309093, 95);
const shardSeeds = makeSeeds(409094, 48);
const sakuraSeeds = makeSeeds(509095, 95);

/** 细雨斜织层（镜 1、镜 3、镜 6 冷雨氛围） */
export const RainLayer: React.FC<{ sec: number; opacity?: number; slantDeg?: number; color?: string }> = ({
  sec,
  opacity = 0.55,
  slantDeg = -11,
  color = 'rgba(186, 224, 255, 0.72)',
}) => {
  if (opacity <= 0.005) return null;
  return (
    <svg
      width={1280}
      height={720}
      viewBox="0 0 1280 720"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: clamp01(opacity) }}
    >
      {rainSeeds.map((p, i) => {
        const fallSpeed = 620 + p.depth * 520;
        const y = ((p.y * 920 + sec * fallSpeed) % 920) - 100;
        const x = ((p.x * 1480 - sec * fallSpeed * 0.19) % 1480 + 1480) % 1480 - 100;
        const len = 24 + p.depth * 42;
        const dx = Math.tan((slantDeg * Math.PI) / 180) * len;
        return (
          <line
            key={i}
            x1={x}
            y1={y}
            x2={x + dx}
            y2={y + len}
            stroke={color}
            strokeWidth={0.7 + p.depth * 1.15}
            strokeOpacity={p.alpha * (0.3 + p.depth * 0.55)}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
};

/** 旁观者青紫星尘漂浮层（全片灵体氛围与镜 7 轮廓向上消散星屑） */
export const StarDustLayer: React.FC<{
  sec: number;
  opacity?: number;
  mode?: 'ambient' | 'dissolve';
  focusX?: number;
  focusY?: number;
}> = ({ sec, opacity = 0.85, mode = 'ambient', focusX = 640, focusY = 390 }) => {
  if (opacity <= 0.005) return null;
  const list = mode === 'dissolve' ? dissolveSeeds : starSeeds;
  return (
    <svg
      width={1280}
      height={720}
      viewBox="0 0 1280 720"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        opacity: clamp01(opacity),
        mixBlendMode: 'screen',
      }}
    >
      <defs>
        <radialGradient id="starCyan" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="40%" stopColor="#8ce6ff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#8ce6ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="starViolet" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="40%" stopColor="#c79bff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#9c6bff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {list.map((p, i) => {
        const twinkle = 0.45 + 0.55 * Math.sin(sec * (2.6 + p.size * 1.8) + p.phase);
        if (mode === 'dissolve') {
          // 从天穹主体区域向上飘散、越升越散开的发光像素星屑
          const cycle = (p.y + sec * (0.28 + p.depth * 0.24)) % 1;
          const x = focusX + (p.x - 0.5) * 440 + Math.sin(sec * 1.7 + p.phase) * (24 + cycle * 65);
          const y = focusY + 180 - cycle * 560;
          const fade = Math.sin(cycle * Math.PI);
          const r = (2.2 + p.size * 3.8) * (1 - cycle * 0.45);
          return (
            <g key={i} opacity={fade * twinkle * p.alpha}>
              <circle cx={x} cy={y} r={r * 2.2} fill={p.hueShift > 0.45 ? 'url(#starCyan)' : 'url(#starViolet)'} />
              {/* 像素方块星核呼应 Minecraft */}
              <rect x={x - r * 0.55} y={y - r * 0.55} width={r * 1.1} height={r * 1.1} fill="#eefbff" />
            </g>
          );
        }
        const x = ((p.x * 1360 + Math.sin(sec * 0.6 + p.phase) * 36 + sec * p.speedX * 22) % 1360 + 1360) % 1360 - 40;
        const y = ((p.y * 800 - sec * (28 + p.speedY * 38)) % 800 + 800) % 800 - 40;
        const r = 1.8 + p.size * 3.4;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r * 2.1}
            fill={p.hueShift > 0.5 ? 'url(#starCyan)' : 'url(#starViolet)'}
            opacity={twinkle * p.alpha * 0.85}
          />
        );
      })}
    </svg>
  );
};

/** 镜 2 专属：旁观者透明之手穿透自身躯体瞬间的半透明青紫能量涟漪 */
export const SpectatorRipple: React.FC<{ progress: number; cx: number; cy: number }> = ({ progress, cx, cy }) => {
  if (progress <= 0 || progress >= 1) return null;
  const p1 = easeOutCubic(progress);
  const p2 = easeOutCubic(clamp01((progress - 0.14) / 0.86));
  const fade = (1 - progress) * Math.min(1, progress * 6);

  return (
    <svg
      width={1280}
      height={720}
      viewBox="0 0 1280 720"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen' }}
    >
      <ellipse
        cx={cx}
        cy={cy}
        rx={22 + p1 * 185}
        ry={10 + p1 * 76}
        fill="none"
        stroke="#8be9ff"
        strokeWidth={3.2 * (1 - p1 * 0.7)}
        strokeOpacity={fade * 0.88}
      />
      {p2 > 0 && (
        <ellipse
          cx={cx}
          cy={cy}
          rx={14 + p2 * 130}
          ry={6 + p2 * 52}
          fill="none"
          stroke="#c99dff"
          strokeWidth={2.0 * (1 - p2 * 0.6)}
          strokeOpacity={fade * 0.72}
        />
      )}
      <circle cx={cx} cy={cy} r={10 + p1 * 38} fill="#aef2ff" fillOpacity={fade * 0.25} />
    </svg>
  );
};

const deathSmokeSeeds = makeSeeds(409099, 28);
const dropItemSeeds = makeSeeds(409107, 12);

/**
 * 镜 4 专属 A0（与 s4Bg 同层叠加）：还原原片 02:53–02:54《设身处地 9.0》白昼标志性「Tickrate error occured」黑白反色空间扭曲时停球！
 * - 用同层 `clipPath: circle(...)` + `invert(1) grayscale(0.95) contrast(1.48)` + `scale(1.07)` 直接对 s4Bg 做球形反色灰度与引力透镜缩放畸变，完全不受 CSS 3D transform 层叠上下文限制，100% 稳定再现原片「领域展开」级黑白反色扭曲球；
 * - 阵亡时刻 deathSec（1.12s）时停领域骤然坍缩归零，时间恢复流动，左侧天穹爆白烟消散。
 */
export const BaizhouTimeStopDomain: React.FC<{ bgSrc: string; localSec: number; deathSec?: number }> = ({
  bgSrc,
  localSec,
  deathSec = 1.12,
}) => {
  if (localSec > deathSec + 0.16) return null;
  const expandP = easeOutCubic(clamp01(localSec / 0.42));
  const collapseP = localSec > deathSec - 0.10 ? easeOutCubic(clamp01((localSec - (deathSec - 0.10)) / 0.22)) : 0;
  const active = (1 - collapseP) * Math.min(1, localSec / 0.08 + 0.30);
  if (active <= 0.01) return null;

  const pulse = 1 + 0.025 * Math.sin(localSec * 18);
  const cx = 812;
  const cy = 248;
  const radius = (90 + expandP * 790) * (1 - collapseP * 0.94) * pulse;
  const ring2Radius = Math.max(24, radius * 0.62);

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: active }}>
      {/* 主球形黑白反色 + 空间缩放畸变域（直接对同层背景图做圆形裁切反色灰度 + 1.07x 引力透镜放大！） */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          clipPath: `circle(${radius.toFixed(1)}px at ${cx}px ${cy}px)`,
          WebkitClipPath: `circle(${radius.toFixed(1)}px at ${cx}px ${cy}px)`,
        }}
      >
        <img
          src={bgSrc}
          alt=""
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: `${(1.16 * 1.075 * 100).toFixed(2)}%`,
            height: `${(1.16 * 1.075 * 100).toFixed(2)}%`,
            transform: 'translate(-50%, -50%)',
            objectFit: 'cover',
            filter: 'invert(1) grayscale(0.95) contrast(1.48) brightness(0.92)',
          }}
        />
      </div>

      {/* 内圈二次折射引力透镜环（反向微缩形成清晰双环空间折痕！） */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.72,
          clipPath: `circle(${ring2Radius.toFixed(1)}px at ${cx}px ${cy}px)`,
          WebkitClipPath: `circle(${ring2Radius.toFixed(1)}px at ${cx}px ${cy}px)`,
        }}
      >
        <img
          src={bgSrc}
          alt=""
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: `${(1.16 * 0.96 * 100).toFixed(2)}%`,
            height: `${(1.16 * 0.96 * 100).toFixed(2)}%`,
            transform: 'translate(-50%, -50%)',
            objectFit: 'cover',
            filter: 'grayscale(1) contrast(1.55) brightness(0.76)',
          }}
        />
      </div>

      {/* 球面边界黑白紫高能折痕环 */}
      <div
        style={{
          position: 'absolute',
          left: cx - radius,
          top: cy - radius,
          width: radius * 2,
          height: radius * 2,
          borderRadius: '50%',
          border: '3px solid rgba(255, 255, 255, 0.90)',
          boxShadow:
            'inset 0 0 58px rgba(8, 4, 16, 0.85), inset 0 0 18px rgba(210, 145, 255, 0.65), 0 0 34px rgba(165, 92, 255, 0.68)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: cx - ring2Radius,
          top: cy - ring2Radius,
          width: ring2Radius * 2,
          height: ring2Radius * 2,
          borderRadius: '50%',
          border: '2px solid rgba(212, 165, 255, 0.80)',
          boxShadow: 'inset 0 0 24px rgba(0, 0, 0, 0.72), 0 0 18px rgba(255, 255, 255, 0.50)',
        }}
      />
    </div>
  );
};

/**
 * 镜 4 专属 A（前景特效层）：忠实《设身处地 9.0》02:53–02:54「右白昼释时停大招 → 左天穹双锤受创红闪消散」
 * - 前半拍（0.00–1.12s「像说一切」）：自右侧白昼掌心（x≈812, y≈248）爆向左侧天穹（x≈345, y≈365）的黑墨+紫白空间撕裂弧、引力波纹与向左飞溅的受击方块火花
 * - 阵亡时刻（deathSec = 1.12s「都毫无意义」）：左侧天穹阵亡点（x≈345, y≈395）爆开经典 Minecraft 白色像素死亡烟雾与爆装掉落微光，露出无盔旁观者头颅望向右侧冷立的白昼
 */
export const HardcoreClimaxVfx: React.FC<{ localSec: number; barDur: number; deathSec?: number }> = ({
  localSec,
  barDur,
  deathSec = 1.12,
}) => {
  const t = clamp01(localSec / barDur);
  // 首波时停空间冲击撕裂（0.00–0.46s）与终结坍缩重击（0.84–1.16s）
  const slashA = localSec < 0.46 ? Math.sin(clamp01(localSec / 0.46) * Math.PI) : 0;
  const slashASweep = easeOutCubic(clamp01(localSec / 0.22));
  const slashB =
    localSec >= 0.84 && localSec <= 1.16
      ? Math.sin(clamp01((localSec - 0.84) / 0.32) * Math.PI) * 0.94
      : 0;
  const slashBSweep = easeOutCubic(clamp01((localSec - 0.84) / 0.16));
  const slashPower = Math.max(slashA, slashB);

  const redDamageTint = Math.max(0, 1 - localSec / 0.36) * 0.32;
  const deathLocal = localSec - deathSec;
  const deathRedFlash = deathLocal >= 0 && deathLocal < 0.26 ? (1 - deathLocal / 0.26) * 0.34 : 0;
  const smokeP = deathLocal >= -0.02 ? clamp01((deathLocal + 0.02) / 0.72) : 0;

  // 左侧天穹受击爆点 & 右侧白昼掌心奇点
  const hitX = 352;
  const hitY = 364;
  const castX = 812;
  const castY = 248;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {(redDamageTint + deathRedFlash) > 0.01 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 28% 50%, rgba(255,36,68,${((redDamageTint + deathRedFlash) * 0.42).toFixed(3)}) 0%, rgba(155,10,36,${((redDamageTint + deathRedFlash) * 0.72).toFixed(3)}) 100%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}

      <svg
        width={1280}
        height={720}
        viewBox="0 0 1280 720"
        style={{ position: 'absolute', inset: 0 }}
      >
        <defs>
          <linearGradient id="baizhouWaveViolet" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9d42ff" stopOpacity="0.12" />
            <stop offset="32%" stopColor="#d078ff" stopOpacity="0.96" />
            <stop offset="72%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="100%" stopColor="#8b2bff" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="baizhouWaveCore" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
            <stop offset="40%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="80%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="100%" stopColor="#f0d4ff" stopOpacity="0.05" />
          </linearGradient>
          <radialGradient id="hitCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
            <stop offset="28%" stopColor="#ff6b8b" stopOpacity="0.54" />
            <stop offset="65%" stopColor="#c94dff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ff2e55" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="castSingularity" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="32%" stopColor="#c46cff" stopOpacity="0.65" />
            <stop offset="68%" stopColor="#120820" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <filter id="slashBloom" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="inkSoft" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="2.5" />
          </filter>
          {/* 从右侧白昼掌心向左横扫天穹的进度裁切 */}
          <clipPath id="slashClipRightToLeftA">
            <rect x={850 - Math.max(1, slashASweep * 780)} y={80} width={Math.max(1, slashASweep * 780)} height={540} />
          </clipPath>
          <clipPath id="slashClipRightToLeftB">
            <rect x={840 - Math.max(1, slashBSweep * 770)} y={120} width={Math.max(1, slashBSweep * 770)} height={500} />
          </clipPath>
        </defs>

        {/* 黑墨空间撕裂弧（自右向左撕裂天穹，两头收锋至 0px） */}
        {slashA > 0.01 && (
          <g opacity={slashA * 0.86} clipPath="url(#slashClipRightToLeftA)" filter="url(#inkSoft)">
            <path d="M 822 246 Q 492 282 112 462 Q 484 328 822 246 Z" fill="#080410" />
            <path d="M 792 288 Q 478 338 148 504 Q 476 364 792 288 Z" fill="#140826" fillOpacity={0.78} />
          </g>
        )}

        {slashB > 0.01 && (
          <g opacity={slashB * 0.84} clipPath="url(#slashClipRightToLeftB)" filter="url(#inkSoft)">
            <path d="M 812 252 Q 466 366 118 228 Q 462 404 812 252 Z" fill="#080410" />
          </g>
        )}

        {/* 亮层：右侧掌心奇点辉光 + 右→左紫白空间撕裂弧 + 仅向左外侧飞溅的方块受击火花 */}
        <g style={{ mixBlendMode: 'screen' }}>
          {/* 右侧白昼抬手掌心的时停奇点微闪（仅在释招前半拍） */}
          {localSec < deathSec && (
            <g opacity={clamp01((deathSec - localSec) / 0.25) * 0.9}>
              <circle cx={castX} cy={castY} r={34 + 14 * Math.sin(localSec * 16)} fill="url(#castSingularity)" />
            </g>
          )}

          {/* 仅从左侧天穹胸口向左/上下飞溅的受击方块火花（绝不飘回右侧白昼脸上！） */}
          {shardSeeds.slice(0, 20).map((p, i) => {
            const drift = easeOutCubic(t);
            const sprayAngle = Math.PI + ((p.phase / (Math.PI * 2)) - 0.5) * (Math.PI * 0.92);
            const dist = 34 + p.depth * 225 + drift * (90 + p.size * 125);
            const x = hitX + 18 + Math.cos(sprayAngle) * dist * 1.15;
            const y = hitY + Math.sin(sprayAngle) * dist * 0.88 - drift * 16;
            const rot = p.rotSpeed * localSec * 0.24;
            const s = 4 + p.size * 5.5;
            const color = p.hueShift > 0.55 ? '#dca6ff' : p.hueShift > 0.22 ? '#ff5878' : '#ffffff';
            return (
              <rect
                key={i}
                x={-s / 2}
                y={-s / 2}
                width={s}
                height={s}
                fill={color}
                fillOpacity={(0.48 + p.depth * 0.38) * (1 - clamp01((localSec - deathSec) / 0.72) * 0.7)}
                transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`}
              />
            );
          })}

          {/* 右→左主空间撕裂弯月弧 */}
          {slashA > 0.01 && (
            <g opacity={slashA} clipPath="url(#slashClipRightToLeftA)">
              <path d="M 818 248 Q 488 286 118 456 Q 484 316 818 248 Z" fill="url(#baizhouWaveViolet)" filter="url(#slashBloom)" />
              <path d="M 800 254 Q 484 292 138 446 Q 482 308 800 254 Z" fill="url(#baizhouWaveCore)" />
              <path d="M 762 292 Q 468 342 164 492 Q 468 352 762 292 Z" fill="#e2b4ff" fillOpacity={0.76} />
            </g>
          )}

          {/* 终结空间坍缩撕裂弧（0.84–1.16s） */}
          {slashB > 0.01 && (
            <g opacity={slashB} clipPath="url(#slashClipRightToLeftB)">
              <path d="M 808 254 Q 466 368 124 234 Q 462 392 808 254 Z" fill="url(#baizhouWaveViolet)" filter="url(#slashBloom)" />
              <path d="M 788 260 Q 466 370 144 244 Q 464 382 788 260 Z" fill="url(#baizhouWaveCore)" />
            </g>
          )}

          {/* 左侧天穹胸口受击柔光星芒 */}
          {slashPower > 0.05 && (
            <g opacity={slashPower * 0.94}>
              <circle cx={hitX} cy={hitY} r={54 + slashPower * 76} fill="url(#hitCoreGlow)" />
              <path
                d={`M ${hitX - 72 * slashPower} ${hitY + 12 * slashPower} L ${hitX} ${hitY - 6 * slashPower} L ${hitX + 70 * slashPower} ${hitY - 12 * slashPower} L ${hitX} ${hitY + 6 * slashPower} Z`}
                fill="#ffffff"
                fillOpacity={0.86}
              />
              <path
                d={`M ${hitX - 10 * slashPower} ${hitY - 56 * slashPower} L ${hitX + 4 * slashPower} ${hitY} L ${hitX + 10 * slashPower} ${hitY + 56 * slashPower} L ${hitX - 4 * slashPower} ${hitY} Z`}
                fill="#ffffff"
                fillOpacity={0.72}
              />
            </g>
          )}
        </g>

        {/* 经典 Minecraft 阵亡白色像素烟雾 + 爆装掉落微光（集中爆开于左侧天穹阵亡点，不遮盖右侧冷立的白昼！） */}
        {smokeP > 0.005 && smokeP < 0.995 && (
          <g>
            {deathSmokeSeeds.map((p, i) => {
              const rise = easeOutCubic(smokeP);
              const spread = 24 + rise * (95 + p.depth * 155);
              const x = 355 + Math.cos(p.phase) * spread * 1.05;
              const y = 398 + Math.sin(p.phase) * spread * 0.72 - rise * (42 + p.speedY * 72);
              const box = (18 + p.size * 30) * (1 - smokeP * 0.35);
              const alpha = Math.sin(smokeP * Math.PI) * (0.42 + p.alpha * 0.44);
              const shade = p.hueShift > 0.5 ? '#f0f5fa' : '#cfdbe8';
              return (
                <rect
                  key={i}
                  x={(x - box / 2).toFixed(1)}
                  y={(y - box / 2).toFixed(1)}
                  width={box.toFixed(1)}
                  height={box.toFixed(1)}
                  fill={shade}
                  fillOpacity={alpha.toFixed(3)}
                />
              );
            })}
            {dropItemSeeds.map((p, i) => {
              const fall = easeOutCubic(smokeP);
              const x = 355 + (p.x - 0.5) * 280 * (0.3 + fall * 0.9);
              const y = 385 - Math.sin(smokeP * Math.PI) * (50 + p.size * 55) + fall * fall * 225;
              const s = 6 + p.size * 6;
              const col = p.hueShift > 0.55 ? '#55f0ff' : p.hueShift > 0.25 ? '#c67dff' : '#cbd5e1';
              return (
                <rect
                  key={`drop-${i}`}
                  x={(x - s / 2).toFixed(1)}
                  y={(y - s / 2).toFixed(1)}
                  width={s.toFixed(1)}
                  height={s.toFixed(1)}
                  fill={col}
                  fillOpacity={(Math.sin(smokeP * Math.PI) * 0.85).toFixed(3)}
                  transform={`rotate(${(p.rotSpeed * smokeP).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`}
                />
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
};

/**
 * 镜 4 专属 B（屏幕空间衬底层）：底部暗调电影渐变衬底 + 左下角原片同款短暂「Tickrate error occured」系统异常提示
 * - 按《设身处地 9.0》原作设定，V 级终极觉醒角色拥有远超普通玩家 10 颗心的数百点血量，且此刻白昼尚未去屠杀东区守军，因此不画固定 10 心血条与东区剩余人数框，保持纯电影宽银幕画面。
 */
export const HardcoreClimaxHud: React.FC<{ localSec: number; barDur: number; deathSec?: number }> = ({
  localSec,
  barDur,
}) => {
  const scrimAlpha = clamp01(localSec / 0.16) * clamp01((barDur - localSec) / 0.24);
  if (scrimAlpha <= 0.01) return null;
  const tickErrAlpha =
    localSec >= 0.05 && localSec <= 0.90
      ? clamp01((localSec - 0.05) / 0.10) * clamp01((0.90 - localSec) / 0.20) * 0.92
      : 0;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: scrimAlpha }}>
      {/* 底部极柔和暗调电影渐变衬底，保证「像说一切 都毫无意义」在任何构图下字字锐利 */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 175,
          background: 'linear-gradient(180deg, rgba(8,10,16,0) 0%, rgba(8,10,16,0.52) 55%, rgba(6,8,14,0.78) 100%)',
        }}
      />

      {/* 屏幕空间左下角：原片 02:53–02:54 白昼时停大招标志性红色「Tickrate error occured」（不被镜头震动裁切） */}
      {tickErrAlpha > 0.01 && (
        <div
          style={{
            position: 'absolute',
            left: 38,
            bottom: 44,
            opacity: tickErrAlpha,
            fontFamily: '"Menlo", "Consolas", monospace',
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: 0.6,
            color: '#ff344c',
            textShadow: '0 0 12px rgba(255, 24, 52, 0.85), 0 2px 6px rgba(0, 0, 0, 0.98)',
          }}
        >
          Tickrate error occured
        </div>
      )}
    </div>
  );
};

/** 暖阳体积丁达尔光柱（镜 5 史蒂炮夫展翼 & 镜 8 樱花悬崖终章） */
export const GodRaysLayer: React.FC<{ sec: number; opacity?: number; tint?: string }> = ({
  sec,
  opacity = 0.55,
  tint = 'rgba(255, 224, 152, 0.26)',
}) => {
  if (opacity <= 0.005) return null;
  const breath = 0.85 + 0.15 * Math.sin(sec * 1.4);
  return (
    <div
      style={{
        position: 'absolute',
        inset: -120,
        pointerEvents: 'none',
        mixBlendMode: 'screen',
        opacity: clamp01(opacity * breath),
        transform: `rotate(-18deg) translateX(${(Math.sin(sec * 0.5) * 26).toFixed(1)}px)`,
        background: `repeating-linear-gradient(90deg, transparent 0px, transparent 88px, ${tint} 140px, transparent 220px)`,
        filter: 'blur(18px)',
      }}
    />
  );
};

/** 三层景深 60fps 手绘粉色樱花雨（前景大景深虚化花瓣 + 中景翻滚花瓣 + 远景飘雪樱瓣） */
export const SakuraRainLayer: React.FC<{ sec: number; opacity?: number; intensity?: number }> = ({
  sec,
  opacity = 1,
  intensity = 1,
}) => {
  if (opacity <= 0.005) return null;
  const count = Math.min(sakuraSeeds.length, Math.round(sakuraSeeds.length * intensity));
  return (
    <svg
      width={1280}
      height={720}
      viewBox="0 0 1280 720"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: clamp01(opacity) }}
    >
      <defs>
        <linearGradient id="sakuraGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffe5f0" />
          <stop offset="55%" stopColor="#ffadc8" />
          <stop offset="100%" stopColor="#f27da4" />
        </linearGradient>
      </defs>
      {sakuraSeeds.slice(0, count).map((p, i) => {
        const speedMult = 0.55 + p.depth * 1.35;
        const x =
          ((p.x * 1500 - sec * (125 * speedMult) + Math.sin(sec * 1.9 + p.phase) * (28 + p.depth * 32)) % 1500 +
            1500) %
            1500 -
          110;
        const y = ((p.y * 900 + sec * (88 * speedMult) + Math.cos(sec * 1.4 + p.phase) * 18) % 900 + 900) % 900 - 90;
        const rot = p.phase * 57 + sec * p.rotSpeed;
        const flipScaleY = 0.35 + 0.65 * Math.abs(Math.cos(sec * (2.1 + p.depth * 1.5) + p.phase));
        const baseScale = (0.55 + p.depth * 1.65) * p.size;
        const petalOpacity = (0.48 + p.depth * 0.48) * p.alpha;
        return (
          <g
            key={i}
            transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${baseScale.toFixed(2)}, ${(baseScale * flipScaleY).toFixed(2)})`}
            opacity={petalOpacity}
          >
            <path d="M0,-8 C5,-7 9,-1 7,5 C5,8 1,7 0,4 C-1,7 -5,8 -7,5 C-9,-1 -5,-7 0,-8 Z" fill="url(#sakuraGrad)" />
          </g>
        );
      })}
    </svg>
  );
};
