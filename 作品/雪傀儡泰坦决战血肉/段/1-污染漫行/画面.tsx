// 第一幕：污染漫行（0.00 – 16.00s）
// 0.0–10.0s（前奏 1）：15fps 手书抽帧摇摆小雪傀儡横拍穿过纯净雪原 → 恶性脉络 → 血肉荒原与 Biomancy 原生血肉牛/猪/羊/鸡/肉块；
// 9.7–10.0s：黑屏重音蓄力；
// 10.0–16.0s（Drop 1）：切至 BV1TkhX6VEvz 标志性居中背影泛纯白圣光，迎战重重围堵的血肉寄生僵尸与敌对原生肉块大军！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { Cam } from '@engine/core/机位.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, FleshChicken, FleshCow, FleshParasiteZombie, FleshPig, FleshSheep } from '../../实体/血肉生物.tsx';
import { PrimordialFleshTitan } from '../../实体/原始血肉泰坦.tsx';
import { ProgressiveCorridorTerrain } from '../../场景/渐进血肉雪原.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const lerpColorHex = (hexA: string, hexB: string, t: number): string => {
  const c = new THREE.Color(hexA).lerp(new THREE.Color(hexB), clamp(t, 0, 1));
  return `#${c.getHexString()}`;
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const isStandOff = sec >= 10.0;

  // 15fps 手书抽帧时钟，复刻 BV1TkhX6VEvz 摇摆蹒跚的手书动画质感
  const stepSec = Math.floor(sec * 15) / 15;
  const waddle = Math.sin(stepSec * 7.8) * 8.5;
  const armSwing = Math.sin(stepSec * 7.8) * 18;
  const headTilt = Math.sin(stepSec * 3.9) * 5.5;

  // 0–10s 小雪傀儡沿 +X 从 -4 走到 +62；10–16s 切到血肉深处 x=68 居中背影对峙！
  const walkX = isStandOff ? 68 : lerp(-4, 62, clamp(sec / 9.8, 0, 1));
  const walkY = isStandOff ? 0 : 1.0;
  const corruptT = clamp((walkX - 4) / 56, 0, 1);

  // 环境色阶从明朗冷白雪原 → 暮紫灰 → 暗红血肉地狱步步压暗
  const skyColor = isStandOff
    ? '#10040a'
    : corruptT < 0.45
      ? lerpColorHex('#b6dcfa', '#554c73', corruptT / 0.45)
      : lerpColorHex('#554c73', '#1d0710', (corruptT - 0.45) / 0.55);

  const fogColor = isStandOff
    ? '#1e0610'
    : corruptT < 0.45
      ? lerpColorHex('#cde7fc', '#4e3f63', corruptT / 0.45)
      : lerpColorHex('#4e3f63', '#290914', (corruptT - 0.45) / 0.55);

  // 9.72–10.0s 黑屏重音蓄力转场（复刻 BV1TkhX6VEvz 第 10 秒黑切）
  const blackCut = sec > 9.68 && sec < 10.06 ? -smoothstep(9.68, 9.85, sec) * (1 - smoothstep(9.96, 10.06, sec)) : 0;

  // 机位：0–10s 经典侧拍平滑跟进（主角在画左 1/3）；10–16s 标志性正后方微仰居中背影！
  const cam: Cam = isStandOff
    ? {
        pos: [walkX - lerp(3.6, 2.75, clamp((sec - 10) / 6, 0, 1)), walkY + 0.15, 1.38],
        tgt: [walkX + 12, walkY, 2.15],
        lens: 28,
        roll: Math.sin((sec - 10) * 1.2) * 0.9,
      }
    : {
        pos: [walkX + 1.15, walkY - 4.3, 1.48],
        tgt: [walkX + 1.55, walkY + 1.4, 1.35],
        lens: 36,
        roll: 0,
      };

  const post: ToonPostConfig = isStandOff
    ? {
        focusDist: 3.5,
        focusRange: 2.6,
        dofBlur: 5.5,
        outlinePx: 2.3,
        outlineMaxDist: 42,
        outlineColor: '#0c050a',
        bloomThreshold: 0.74,
        bloomIntensity: 0.72,
        vignette: 0.62,
        colorGrade: [1.06, 0.92, 0.98],
        exposure: 1.05,
        flash: blackCut,
      }
    : {
        focusDist: 4.6,
        focusRange: 2.4,
        dofBlur: 6.2,
        outlinePx: 2.4,
        outlineMaxDist: 34,
        outlineColor: '#130c14',
        bloomThreshold: 0.78,
        bloomIntensity: 0.45 + corruptT * 0.35,
        vignette: 0.34 + corruptT * 0.24,
        colorGrade: [lerp(0.98, 1.08, corruptT), lerp(1.01, 0.86, corruptT), lerp(1.04, 0.9, corruptT)],
        exposure: lerp(1.08, 0.96, corruptT),
        flash: blackCut,
      };

  // Drop 1 后极简手书字幕
  const captionAlpha = smoothstep(10.4, 11.1, sec) * (1 - smoothstep(14.8, 15.6, sec));

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={isStandOff ? 10 : 12}
        fogFar={isStandOff ? 76 : 52}
        post={post}
      >
        {/* 场景灯光：随污染从清冷日光切换为戏剧性红紫暗光 + 雪傀儡圣洁纯白聚光！ */}
        <ambientLight intensity={isStandOff ? 0.38 : lerp(0.85, 0.36, corruptT)} color={isStandOff ? '#522238' : '#d8ebff'} />
        <directionalLight
          position={[walkX - 18, -22, 32]}
          intensity={isStandOff ? 0.9 : lerp(1.65, 0.75, corruptT)}
          color={isStandOff ? '#ff5577' : corruptT < 0.5 ? '#fff8eb' : '#ff8ca4'}
          castShadow
        />
        {/* 复刻 BV1TkhX6VEvz 孤勇雪傀儡周身自带的纯白聚光圣辉（与暗红恶土强烈对比！） */}
        <pointLight
          position={[walkX - (isStandOff ? 0.8 : 0), walkY - (isStandOff ? 0.2 : 1.2), 1.4]}
          color="#eef9ff"
          intensity={isStandOff ? 6.8 : 2.2 + corruptT * 3.5}
          distance={isStandOff ? 12 : 7}
        />
        {isStandOff && (
          <>
            <pointLight position={[walkX + 10, -5, 3]} color="#ff1e4a" intensity={24} distance={26} />
            <pointLight position={[walkX + 11, 5.5, 3.5]} color="#b824ff" intensity={22} distance={26} />
            <pointLight position={[walkX + 26, 0, 12]} color="#d430ff" intensity={65} distance={60} />
          </>
        )}

        {/* 渐进污染雪原长卷 */}
        <ProgressiveCorridorTerrain sec={sec} />

        {/* 开头雪原温柔飘雪，越入污染区雪花越稀疏 */}
        <BlizzardDomain simSec={sec} intensity={isStandOff ? 0.08 : lerp(0.28, 0.06, corruptT)} center={[walkX + 4, 2, 0]} avoidCam={cam.pos} />

        {/* 主角：小雪傀儡（0–10s 朝 +X 摇摆前行，10–16s 正面向 +X 傲立于怪物群前！） */}
        <SnowGolem
          pose={{
            loc: [walkX, walkY, 0.05],
            yaw: -90,
            waddleRoll: isStandOff ? Math.sin(stepSec * 3.6) * 2.5 : waddle,
            headRot: [isStandOff ? -6 : 2, isStandOff ? Math.sin(stepSec * 2.2) * 4 : -14 + headTilt, isStandOff ? 0 : headTilt * 0.6],
            leftArm: [isStandOff ? 10 : armSwing, 28],
            rightArm: [isStandOff ? 10 : -armSwing, -28],
          }}
          holyGlow={isStandOff ? 0.45 : 0.14 + corruptT * 0.3}
        />

        {/* 中段渐进遭遇：Biomancy 2 原生血肉污染动物（血肉猪/鸡/牛/羊与原生肉块！） */}
        <FleshPig pose={{ loc: [24, 5.5, 0.2], yaw: -145 }} sec={sec} />
        <FleshChicken pose={{ loc: [29, 4.2, 0.2], yaw: 165 }} sec={sec + 0.5} />
        <FleshCow pose={{ loc: [41, 6.2, 0.2], yaw: -160 }} sec={sec} />
        <FleshSheep pose={{ loc: [46, -4.2, 0.2], yaw: 20 }} sec={sec + 0.8} />
        <FleshBlob pose={{ loc: [51, 4.6, 0.2], yaw: -135 }} variant={{ skin: 'hostile' }} sec={sec} />
        <FleshBlob pose={{ loc: [56, -3.5, 0.2], yaw: 45 }} variant={{ skin: 'watcher' }} sec={sec + 0.4} />
        <FleshParasiteZombie loc={[58, 5.8, 0.2]} yaw={-145} sec={sec} phase={0.7} />

        {/* Drop 1（10–16s）重重围堵的血肉生物军团 + 远处雾中隐现的 72 格血肉巨山剪影！ */}
        {isStandOff && (
          <group>
            {/* 左侧与右侧红眼血肉寄生僵尸围堵 */}
            {[
              [74.5, -4.4, 70, 0.2],
              [76.8, -2.5, 82, 1.3],
              [78.5, -5.8, 65, 2.1],
              [75.2, 4.6, 112, 0.9],
              [77.4, 2.7, 98, 2.7],
              [79.6, 5.4, 120, 1.7],
              [81.0, -1.2, 92, 3.1],
              [82.2, 1.6, 86, 0.5],
            ].map(([zx, zy, zyaw, ph], idx) => (
              <FleshParasiteZombie key={`st-z-${idx}`} loc={[zx!, zy!, 0.2]} yaw={zyaw!} sec={sec} phase={ph!} scale={1.12} />
            ))}
            {/* 原生敌对肉块、监视者肉块与血肉牛羊压阵 */}
            <FleshBlob pose={{ loc: [73.2, 2.6, 0.2], yaw: 120 }} variant={{ skin: 'primordial' }} sec={sec} />
            <FleshBlob pose={{ loc: [73.8, -2.3, 0.2], yaw: 65 }} variant={{ skin: 'watcher' }} sec={sec + 0.3} />
            <FleshBlob pose={{ loc: [79.0, 0.2, 0.2], yaw: 90 }} variant={{ skin: 'hostile' }} sec={sec + 0.6} />
            <FleshCow pose={{ loc: [77.5, -4.8, 0.2], yaw: 55 }} sec={sec} />
            <FleshSheep pose={{ loc: [78.0, 4.5, 0.2], yaw: 130 }} sec={sec + 0.4} />
            {/* 极远处血雾中若隐若现的巨大血肉山体剪影（为第二幕拉远埋钩子！） */}
            <PrimordialFleshTitan loc={[126, 0, -2]} yaw={90} sec={sec} standUp={0} coreOverload={0.9} />
          </group>
        )}
      </ToonHandDrawnCanvas>

      <HudOverlay
        sec={sec}
        caption={captionAlpha > 0.02 ? { text: '即便弱小无知，也不曾退缩', opacity: captionAlpha, tone: 'white' } : null}
      />
    </AbsoluteFill>
  );
});
