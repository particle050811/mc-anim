// 核对-起步 画面：第 0 帧纯净真实雪山、第 30 帧 Biomancy 2 真实血肉上山、第 60 帧终战永冬封山雪壳！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ToonHandDrawnCanvas } from '../../画面/三渲二手书画布.tsx';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { checkCam } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const stage: 0 | 3 = sec < 0.4 ? 0 : 3;
  const burial = sec >= 0.9 ? 1 : 0;

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={checkCam}
        sec={sec}
        skyColor={stage === 3 && burial === 0 ? '#1c0913' : '#96c8f2'}
        fogColor={stage === 3 && burial === 0 ? '#2b0d1b' : '#c6e4fc'}
        fogNear={30}
        fogFar={320}
        post={{
          focusDist: 85,
          focusRange: 120,
          dofBlur: 0.8,
          outlinePx: 1.8,
          outlineMaxDist: 220,
          outlineColor: '#120810',
          bloomThreshold: 0.78,
          bloomIntensity: 0.4,
          vignette: 0.35,
        }}
      >
        {/* Three.js directionalLight 的 position 是指向原点的方向向量：[-120, -90, 160] 表示太阳自西南上方斜照东北，正面侧光照亮山体西崖(-X)、南坡(-Y)与顶面(+Z)！ */}
        <ambientLight intensity={stage === 3 && burial === 0 ? 0.55 : 0.48} color={stage === 3 && burial === 0 ? '#9c4268' : '#b8dcff'} />
        <directionalLight position={[-120, -95, 155]} intensity={stage === 3 && burial === 0 ? 2.1 : 1.85} color={stage === 3 && burial === 0 ? '#ff9ebb' : '#fff8ee'} />
        <directionalLight position={[110, 85, 90]} intensity={stage === 3 && burial === 0 ? 0.5 : 0.35} color={stage === 3 && burial === 0 ? '#9a3cff' : '#7cb4ed'} />
        <RealSnowFleshWorld cam={checkCam} corruptionStage={stage} burialProgress={burial} />
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
