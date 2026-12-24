// 方案甲「狐火跑单」：头尾是教堂前的三维镜头（舞台.tsx），中间一整段是 480×270 的像素世界（合成景.ts、锻造景.ts）。
// 层次从下往上：三维舞台、像素画（末了一块块化掉，露出舞台）、像素世界里唯一高清的那把刀。
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { cue, span } from './共用.ts';
import { paintGather } from './合成景.ts';
import { paintForge } from './锻造景.ts';
import { H, sheetOf, W } from './像素.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { FloatingBlade, Stage } from './舞台.tsx';

const full: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', imageRendering: 'pixelated' };
/** 一层像素画，连它自己晕开的光 */
const Pixels: React.FC<{ t: number }> = ({ t }) => {
  const face = useRef<HTMLCanvasElement>(null), glow = useRef<HTMLCanvasElement>(null), near = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const g = sheetOf(), lit = sheetOf();
    (t < cue.forge ? paintGather : paintForge)(g, lit, t);
    for (const [ref, from] of [[face, g], [glow, lit], [near, lit]] as const) { const to = ref.current!.getContext('2d')!; to.clearRect(0, 0, W, H); to.drawImage(from.canvas, 0, 0); }
  }, [t]);
  return (
    <>
      <canvas ref={face} width={W} height={H} style={full} />
      <canvas ref={glow} width={W} height={H} style={{ ...full, filter: 'blur(26px)', mixBlendMode: 'screen', opacity: 0.8 }} />
      <canvas ref={near} width={W} height={H} style={{ ...full, filter: 'blur(6px)', mixBlendMode: 'screen', opacity: 0.45 }} />
      <AbsoluteFill style={{ opacity: 1 - span(t, cue.crumble, cue.gone), background: 'radial-gradient(ellipse 75% 75% at 50% 50%, transparent 55%, rgba(5,3,22,0.55) 100%)' }} />
    </>
  );
};
/** 单画的那层刀在世界换完以后交给舞台里的那把，交叠这么久 */
const handOver = 0.16;
const Picture: React.FC = () => {
  const t = useSeg(seg).sceneSec, stage = t < cue.press || t >= cue.crumble, pixels = t >= cue.press && t < cue.gone, blade = t >= cue.blade && t < cue.gone + handOver;
  return (
    <AbsoluteFill style={{ background: '#070a24' }}>
      {stage && <Stage t={t} />}
      {pixels && <Pixels t={t} />}
      {blade && <FloatingBlade t={t} power={Math.exp(-(t - cue.blade) * 5)} opacity={1 - span(t, cue.gone, cue.gone + handOver)} />}
    </AbsoluteFill>
  );
};
export default definePicture(seg, soundUrl, Picture);
