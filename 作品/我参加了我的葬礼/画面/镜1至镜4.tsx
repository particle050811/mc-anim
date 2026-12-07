// 镜 1 至 镜 4（前半段：纯头颅旁观者降临天空主墓室 → 俯悬凝视手捧蓝兰花的自己 → 蓝兰花与将熄重锤微距特写 → 东区红闪终战与旁观者头颅浮起）。
// 严格遵守原版 Minecraft 旁观者模式铁律：旁观者仅为一颗无头盔、无身体、无四肢的半透明悬浮天穹方块头颅。
import { clamp01, easeInCubic, easeInOutSine, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { BaizhouTimeStopDomain, HardcoreClimaxHud, HardcoreClimaxVfx, RainLayer, SpectatorRipple, StarDustLayer } from './特效层.tsx';
import { impactShake, Layer25D, live2dFloat, PaintedImage, Stage25D, type Camera25DState } from './镜头25D.tsx';
import { art } from './素材.ts';

/** 镜 1（0.00–2.235s）：「我参加了我的葬礼」—— 高空俯冲缓推 + 无盔无身纯头颅旁观者天穹自右上雨空朝左下俯瞰天空主墓室与刹/史蒂炮夫/战友 */
export const Shot1Funeral: React.FC<{ sec: number; endSec: number }> = ({ sec, endSec }) => {
  if (sec > endSec + 0.34) return null;
  const p = clamp01(sec / endSec);
  // 后 0.36s 镜头顺势向右下方压近，把动量顺滑接给镜 2 露天水晶棺与右侧朝左凝视的旁观者头颅
  const exitDive = easeInCubic(clamp01((sec - (endSec - 0.36)) / 0.56));
  const cam: Camera25DState = {
    x: lerp(-10, 12, easeInOutSine(p)) + exitDive * 18,
    y: lerp(-20, 16, easeInOutSine(p)) + exitDive * 58,
    zoom: lerp(1.04, 1.15, p) + exitDive * 0.11,
    rotateZ: lerp(-0.5, 0.35, p),
    tiltX: lerp(-1.8, 1.5, p) + exitDive * 2.6,
    vignette: 0.30,
  };

  const headFloat = live2dFloat(sec, { ampY: 9, ampX: 4, ampRot: 1.6, speed: 1.6, breathAmp: 0.016 });
  const fadeIn = easeOutCubic(clamp01(sec / 0.28));
  const fadeOut = 1 - smoothstep(endSec - 0.14, endSec + 0.10, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * fadeOut}>
      {/* L0/L1：推近后的中近景天空陵园、前景清晰水晶棺（头左脚右）、3D 附魔重锤、空心头盔与棺后致哀的刹/史蒂炮夫/钻石甲战友 */}
      <Layer25D camera={cam} depth={0.55}>
        <PaintedImage src={art.s1Bg} overscan={1.13} />
      </Layer25D>

      {/* L2：高空半透明旁观者纯头颅（放大至与实体相称的比例，悬于右上霞光云空且错开战友正上方，半透明浮空朝左下凝视自己的睡颜） */}
      <Layer25D
        camera={cam}
        depth={1.04}
        offsetX={headFloat.offsetX + lerp(10, -12, p)}
        offsetY={headFloat.offsetY + lerp(4, 26, p) + exitDive * 62}
        scale={headFloat.scale}
        rotateDeg={headFloat.rotateDeg - 6}
        opacity={0.84 + 0.06 * Math.sin(sec * 2.4)}
        filter="drop-shadow(0 0 26px rgba(118, 220, 255, 0.72))"
      >
        <img
          src={art.spectatorHead}
          alt=""
          style={{
            position: 'absolute',
            right: '9.4%',
            top: '0.4%',
            width: 224,
            height: 224,
            objectFit: 'contain',
            transform: 'scaleX(-1)',
            pointerEvents: 'none',
          }}
        />
      </Layer25D>

      {/* L3：前景细雨与幽灵星尘 */}
      <Layer25D camera={cam} depth={1.55}>
        <RainLayer sec={sec} opacity={0.48} />
        <StarDustLayer sec={sec} opacity={0.76} />
      </Layer25D>
    </Stage25D>
  );
};

/** 镜 2（2.235–4.435s）：「我凝视着我的身体」—— 旁观者纯头颅悬于右侧朝左下方漂近安眠的自己，目光直望睡颜与蓝兰花，顺势衔接镜 3 头颅主观视角 */
export const Shot2GazeBody: React.FC<{ sec: number; startSec: number; endSec: number }> = ({
  sec,
  startSec,
  endSec,
}) => {
  if (sec < startSec - 0.14 || sec > endSec + 0.34) return null;
  const local = sec - startSec;
  const dur = endSec - startSec;
  const p = clamp01(local / dur);

  // 承接镜 1 下压惯性柔稳落定；末尾 0.42s 镜头沿旁观者头颅视线方向微推，自然切入镜 3 头颅第一人称主观视角
  const enterGlide = 1 - easeOutCubic(clamp01((local + 0.08) / 0.44));
  const intoPov = easeInCubic(clamp01((local - (dur - 0.42)) / 0.42));
  const cam: Camera25DState = {
    x: lerp(14, -14, easeInOutSine(p)) - intoPov * 24,
    y: -enterGlide * 62 + lerp(-6, 12, p) + intoPov * 14,
    zoom: lerp(1.03, 1.15, easeInOutSine(p)) - enterGlide * 0.05 + intoPov * 0.08,
    rotateZ: lerp(0.9, -0.7, p),
    tiltY: lerp(1.8, -1.6, p),
    vignette: 0.40,
  };

  const headFloat = live2dFloat(sec, { ampY: 8.5, ampX: 3.5, ampRot: 1.6, speed: 1.4, phase: 1.1, breathAmp: 0.016 });

  // 无手可触、只能凝视：旁观者纯头颅放大至与棺内特写睡颜相称的 1:1 比例，自水晶棺右上方悬空处朝左下缓漂靠近
  const approachP = easeInOutSine(clamp01((local - 0.08) / 1.45));
  const headX = lerp(905, 758, approachP) + headFloat.offsetX;
  const headY = lerp(-10, 44, approachP) + headFloat.offsetY;
  const headRot = lerp(5, -5, approachP) + headFloat.rotateDeg;
  const headScale = lerp(0.94, 1.06, approachP) * headFloat.scale;
  // 当半透明头颅朝左下贴近水晶棺内胸口蓝兰花时，花心荡开极温柔的淡青星紫精神共鸣涟漪（约 3.30s → 4.40s）
  const rippleProgress = smoothstep(1.05, 2.15, local);

  const fadeIn = smoothstep(startSec - 0.08, startSec + 0.16, sec);
  const fadeOut = 1 - smoothstep(endSec - 0.12, endSec + 0.14, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * fadeOut}>
      {/* L0/L1：与镜 1 100% 连贯的室外露天水晶棺近景——左侧安眠捧蓝兰花、右侧空心头盔与 3D 重锤、棺后虚焦静立的刹/史蒂炮夫/战友 */}
      <Layer25D camera={cam} depth={0.55}>
        <PaintedImage src={art.s2Bg} overscan={1.13} />
      </Layer25D>

      {/* L2：位于右侧朝左下凝视自己睡颜的无盔无身半透明旁观者纯头颅 */}
      <Layer25D camera={cam} depth={1.14}>
        <img
          src={art.spectatorHead}
          alt=""
          style={{
            position: 'absolute',
            left: headX,
            top: headY,
            width: 326,
            height: 326,
            objectFit: 'contain',
            transformOrigin: '50% 50%',
            transform: `scaleX(-1) rotate(${(-headRot).toFixed(2)}deg) scale(${headScale.toFixed(4)})`,
            opacity: 0.90 + 0.07 * Math.sin(sec * 2.2),
            filter: 'drop-shadow(0 0 26px rgba(145, 206, 255, 0.72))',
            pointerEvents: 'none',
          }}
        />
      </Layer25D>

      {/* L3：水晶棺胸口蓝兰花处的温柔青紫共鸣涟漪与细雨星尘 */}
      <Layer25D camera={cam} depth={1.18}>
        <SpectatorRipple progress={rippleProgress} cx={462} cy={346} />
        <RainLayer sec={sec} opacity={0.34} />
        <StarDustLayer sec={sec} opacity={0.78} />
      </Layer25D>
    </Stage25D>
  );
};

/** 镜 3（4.435–6.635s）：「她静静地躺在那里」—— 旁观者纯头颅悬停正上方 90° 垂直对称直俯拍（白花水晶棺正中竖直静卧的纯方块人天穹与发光蓝兰花束，兼作 B 站封面） */
export const Shot3Stillness: React.FC<{ sec: number; startSec: number; endSec: number }> = ({
  sec,
  startSec,
  endSec,
}) => {
  if (sec < startSec - 0.12 || sec > endSec + 0.06) return null;
  const local = sec - startSec;
  const dur = endSec - startSec;
  const p = clamp01(local / dur);

  // 旁观者纯头颅悬停正上方的极克制垂直俯推 + 失重微漂（保持中轴庄严对称不歪斜），结尾 0.18s 微暗蓄力迎接镜 4 时停大招
  const povHover = live2dFloat(sec, { ampX: 3.5, ampY: 6.5, ampRot: 0.35, speed: 1.1, phase: 0.6, breathAmp: 0.006 });
  const preImpactDarken = smoothstep(dur - 0.18, dur, local);
  const cam: Camera25DState = {
    x: povHover.offsetX,
    y: lerp(14, -14, easeInOutSine(p)) + povHover.offsetY,
    zoom: lerp(1.03, 1.15, p) * povHover.scale,
    rotateZ: povHover.rotateDeg * 0.45,
    tiltX: lerp(-0.8, 1.0, p),
    vignette: 0.38 + preImpactDarken * 0.34,
    filter: preImpactDarken > 0.01 ? `brightness(${(1 - preImpactDarken * 0.38).toFixed(3)})` : undefined,
  };

  const fadeIn = smoothstep(startSec - 0.08, startSec + 0.18, sec);
  const fadeOut = 1 - smoothstep(endSec - 0.02, endSec + 0.03, sec);

  return (
    <Stage25D camera={cam} opacity={fadeIn * fadeOut}>
      {/* L0/L1：正上方 90° 垂直对称直俯拍白花水晶棺、纯方块人天穹静卧捧发光蓝兰花、两侧阴雨石台 */}
      <Layer25D camera={cam} depth={0.55}>
        <PaintedImage src={art.s3Bg} overscan={1.14} />
      </Layer25D>

      {/* L2：极稀微雨与旁观者视界静谧星尘 */}
      <Layer25D camera={cam} depth={1.15}>
        <RainLayer sec={sec} opacity={0.26} />
        <StarDustLayer sec={sec} opacity={0.56} />
      </Layer25D>

      {/* L3：极轻柔的旁观者灵体视界边缘青紫微光，强化「正上方垂直凝视自己」的主观沉浸感 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse 74% 74% at 50% 48%, rgba(0,0,0,0) 64%, rgba(120, 210, 255, 0.10) 90%, rgba(155, 118, 255, 0.20) 100%)',
        }}
      />
    </Stage25D>
  );
};

/**
 * 镜 4（6.635–8.835s）：「像说一切都毫无意义」—— 100% 忠实《设身处地 9.0》02:53–02:54「右白昼释时停大招 × 左天穹挨大招消散」
 * - 前半拍（0.00–1.12s「像说一切」）：右侧白昼冷峻挺立、高抬右手发动「Tickrate error occured」黑白反色空间扭曲时停球；左侧双持仓库 3D 重锤的纯方块人星瞳天穹正面挨了大招冲击向左后仰、触发原版 MC 红闪（小红人形态）
 * - 后半拍（1.12–2.20s「都毫无意义」）：时停领域坍缩，左侧天穹侧倾阵亡化作白色像素死亡烟雾与爆装微光 → 右侧白昼仍冷立桥上，左侧硝烟中唯余无盔旁观者纯头颅无助浮起朝右望向白昼（纯电影无血条/人数 UI）
 */
export const Shot4HardcoreFall: React.FC<{ sec: number; startSec: number; endSec: number }> = ({
  sec,
  startSec,
  endSec,
}) => {
  if (sec < startSec - 0.03 || sec > endSec + 0.24) return null;
  const local = Math.max(0, sec - startSec);
  const dur = endSec - startSec;
  const p = clamp01(local / dur);
  const deathSec = 1.12;

  const snapOut = 1 - easeOutCubic(clamp01(local / 0.28));
  const shakeEntry = impactShake(local, 14, 8.8);
  const shakeDeath = local >= deathSec ? impactShake(local - deathSec, 10, 9.2) : { shakeX: 0, shakeY: 0 };
  const afterDeathP = easeOutCubic(clamp01((local - deathSec) / (dur - deathSec)));

  const cam: Camera25DState = {
    x: lerp(-12, 10, p),
    y: lerp(-6, 10, p) - afterDeathP * 18,
    zoom: 1.04 + snapOut * 0.20 + p * 0.04 - afterDeathP * 0.04,
    rotateZ: lerp(1.6, -0.4, easeOutCubic(p)),
    tiltX: lerp(-2.0, 1.2, easeOutCubic(p)),
    shakeX: shakeEntry.shakeX + shakeDeath.shakeX,
    shakeY: shakeEntry.shakeY + shakeDeath.shakeY,
    vignette: 0.42,
  };

  // 右侧白昼（全程在场：前半拍自右侧稳步逼近并高抬右手释放时停大招，后半拍天穹消散后仍冷立高架桥右侧）
  const bzEnter = easeOutCubic(clamp01(local / 0.30));
  const bzFloat = live2dFloat(sec, { ampY: 3.5, ampX: 2, ampRot: 0.45, speed: 1.1, phase: 0.3, breathAmp: 0.008 });
  const bzOffsetX = lerp(110, 0, bzEnter) - lerp(0, 14, clamp01(local / deathSec)) + afterDeathP * 32;
  const bzOffsetY = lerp(12, 0, bzEnter) + afterDeathP * 8;
  const bzScale = (1 + snapOut * 0.07) * lerp(1.0, 0.95, afterDeathP) * bzFloat.scale;
  const bzRot = lerp(3.2, -0.8, bzEnter) + afterDeathP * 1.4 + bzFloat.rotateDeg;
  const bzBrightness = lerp(1.0, 0.84, afterDeathP);
  const bzFilter = `brightness(${bzBrightness.toFixed(3)}) contrast(1.08) drop-shadow(0 14px 28px rgba(8, 5, 18, 0.80)) drop-shadow(0 0 22px rgba(152, 74, 255, 0.44))`;

  // 左侧天穹（前半拍双持 3D 重锤挨白昼时停大招冲击向左侧后仰、触发原版 MC 红闪；deathSec 侧倾消散化入白烟）
  const tqHit = easeOutCubic(clamp01(local / 0.32));
  const tqFloat = live2dFloat(sec, { ampY: 4.5, ampX: 2.5, ampRot: 0.7, speed: 1.3, breathAmp: 0.009 });
  const deathTiltP = easeInCubic(clamp01((local - (deathSec - 0.12)) / 0.34));
  const fighterOpacity = 1 - smoothstep(deathSec - 0.02, deathSec + 0.24, local);
  // 精确原版 Minecraft 受击红闪着色器（仅作用于左侧天穹，在黑白反色时停球前形成极强红黑反差！）
  const hitFlashEntry = Math.max(0, 1 - local / 0.38);
  const hitFlashFatal = smoothstep(deathSec - 0.30, deathSec, local);
  const redMix = Math.min(0.58, hitFlashEntry * 0.50 + hitFlashFatal * 0.58);
  const keep = 1 - redMix;
  const redMatrix = `${keep.toFixed(3)} 0 0 0 ${redMix.toFixed(3)} 0 ${keep.toFixed(3)} 0 0 0 0 0 ${keep.toFixed(3)} 0 0 0 0 0 1 0`;
  const fighterFilter =
    redMix > 0.015
      ? `url(#mcHurtRed) drop-shadow(0 0 ${(22 + redMix * 48).toFixed(0)}px rgba(255, 36, 68, ${(0.48 + redMix * 0.85).toFixed(2)}))`
      : 'drop-shadow(0 12px 24px rgba(12, 16, 28, 0.74)) drop-shadow(0 0 18px rgba(176, 98, 255, 0.48))';

  // 后半拍（1.20–2.20s）：左侧天穹消散后，无盔旁观者纯头颅自左侧白烟中浮起（自然朝右下望向右侧高架桥上的白昼！）
  const soulRiseP = easeOutCubic(clamp01((local - (deathSec + 0.08)) / 0.96));
  const soulOpacity = smoothstep(deathSec + 0.08, deathSec + 0.40, local) * 0.94;
  const soulFloat = live2dFloat(sec, { ampY: 5, ampX: 3, ampRot: 1.4, speed: 1.8, phase: 0.7 });
  const fadeOut = 1 - smoothstep(endSec - 0.04, endSec + 0.22, sec);

  return (
    <Stage25D camera={cam} opacity={fadeOut} background="#0e1218">
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <filter id="mcHurtRed" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={redMatrix} />
          </filter>
        </defs>
      </svg>

      {/* L0/L1 + L1.5 同层叠加：洁净东区高架石桥 + 原片同款白昼「Tickrate error occured」黑白反色空间扭曲时停球 */}
      <Layer25D camera={cam} depth={0.48}>
        <PaintedImage src={art.s4Bg} overscan={1.16} />
        <BaizhouTimeStopDomain bgSrc={art.s4Bg} localSec={local} deathSec={deathSec} />
      </Layer25D>

      {/* L2A（左侧受击者，前半拍）：双持仓库 3D 重锤挨时停大招向左后仰的纯方块人星瞳天穹 + 原版 MC 红闪 */}
      {fighterOpacity > 0.005 && (
        <Layer25D
          camera={cam}
          depth={1.08}
          offsetX={tqFloat.offsetX + lerp(36, -24, tqHit) - lerp(0, 16, clamp01(local / deathSec)) - deathTiltP * 44}
          offsetY={tqFloat.offsetY + lerp(8, -12, tqHit) + deathTiltP * 54}
          scale={(1 + snapOut * 0.06) * tqFloat.scale * lerp(1.0, 0.90, deathTiltP)}
          rotateDeg={tqFloat.rotateDeg + lerp(2.5, -6.5, tqHit) - deathTiltP * 38}
          opacity={fighterOpacity}
          filter={fighterFilter}
        >
          <img
            src={art.s4Fg}
            alt=""
            style={{
              position: 'absolute',
              left: 56,
              top: 112,
              width: 572,
              height: 572,
              objectFit: 'contain',
              pointerEvents: 'none',
            }}
          />
        </Layer25D>
      )}

      {/* L2B（右侧释招者，全镜压迫在场）：白昼朝左高抬右手发动时停大招，天穹化烟后仍冷立桥面右侧 */}
      <Layer25D
        camera={cam}
        depth={1.18}
        offsetX={bzFloat.offsetX + bzOffsetX}
        offsetY={bzFloat.offsetY + bzOffsetY}
        scale={bzScale}
        rotateDeg={bzRot}
        filter={bzFilter}
      >
        <img
          src={art.s4Baizhou}
          alt=""
          style={{
            position: 'absolute',
            left: 676,
            top: 108,
            width: 566,
            height: 566,
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />
      </Layer25D>

      {/* L2C（后半拍，左侧天穹消散后独现）：自左侧白烟处浮起的无盔旁观者纯头颅，自然朝右望向高架桥右侧冷立的白昼 */}
      {soulOpacity > 0.005 && (
        <Layer25D
          camera={cam}
          depth={1.24}
          offsetX={soulFloat.offsetX}
          offsetY={soulFloat.offsetY}
          rotateDeg={soulFloat.rotateDeg + lerp(-4, 2, soulRiseP)}
          scale={lerp(0.84, 1.06, soulRiseP)}
          opacity={soulOpacity}
          filter="drop-shadow(0 0 28px rgba(132, 224, 255, 0.85))"
        >
          <img
            src={art.spectatorHead}
            alt=""
            style={{
              position: 'absolute',
              left: 218,
              top: lerp(296, 152, soulRiseP),
              width: 258,
              height: 258,
              objectFit: 'contain',
              pointerEvents: 'none',
            }}
          />
        </Layer25D>
      )}

      {/* L3：空间层右→左黑墨紫白空间撕裂弧、受击火花、左下 Tickrate error occured + 左侧阵亡点 MC 白烟与爆装微光 */}
      <Layer25D camera={cam} depth={1.42}>
        <RainLayer sec={sec} opacity={0.30} />
        <HardcoreClimaxVfx localSec={local} barDur={dur} deathSec={deathSec} />
      </Layer25D>

      {/* L4：纯电影底部暗调歌词衬底（零多余血条与东区人数 UI 框） */}
      <HardcoreClimaxHud localSec={local} barDur={dur} deathSec={deathSec} />
    </Stage25D>
  );
};
