// 一张画布分成许多小格，每格一个机位、一个标题：表情、姿势、连帧的总表用。同一个场景按格轮流显隐、各画一遍，标题是叠在上面的字。
import { useFrame } from '@react-three/fiber';
import React, { useMemo, useRef } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { placeEyeCamera } from '@engine/core/three换算.ts';
import { checkAspect, type CheckShot } from '@engine/段/核对段.ts';
import { CheckCanvas, NeutralLights, ZUp } from '@engine/段/核对画面.tsx';

export type Cell = { title: string; shot: CheckShot; node: React.ReactNode };

const Passes: React.FC<{ cells: readonly Cell[]; cols: number; rows: number; background: string }> = ({ cells, cols, rows, background }) => {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const cam = useMemo(() => new THREE.PerspectiveCamera(), []);
  useFrame(({ gl, scene, size }) => {
    const w = size.width / cols, h = size.height / rows, prev = gl.autoClear;
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1;
    gl.autoClear = false;
    gl.setScissorTest(false);
    gl.setClearColor(background, 1);
    gl.clear(true, true, true);
    gl.setScissorTest(true);
    cells.forEach((c, i) => {
      groups.current.forEach((g, j) => { if (g) g.visible = j === i; });
      const x = (i % cols) * w, y = size.height - (Math.floor(i / cols) + 1) * h;
      gl.setViewport(x, y, w, h);
      gl.setScissor(x + 1, y + 1, w - 2, h - 2);
      gl.render(scene, placeEyeCamera(cam, { ...c.shot, near: 0.05, far: 200, aspect: w / h }));
    });
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.autoClear = prev;
  }, 1);
  return <>{cells.map((c, i) => <group key={i} ref={(g) => { groups.current[i] = g; }}>{c.node}</group>)}</>;
};

export const CellSheet: React.FC<{ title: string; cells: readonly Cell[]; cols: number; rows?: number; background?: string; lights?: React.ReactNode; fontSize?: number }> = ({ title, cells, cols, rows = Math.ceil(cells.length / cols), background = '#5a5d68', lights = <NeutralLights />, fontSize = 15 }) => (
  <AbsoluteFill style={{ background }}>
    <CheckCanvas width={checkAspect.width} height={checkAspect.height}>
      <ZUp>
        {lights}
        <Passes cells={cells} cols={cols} rows={rows} background={background} />
      </ZUp>
    </CheckCanvas>
    {cells.map((c, i) => (
      <div key={i} style={{ position: 'absolute', left: `${((i % cols) * 100) / cols}%`, top: `${(Math.floor(i / cols) * 100) / rows}%`, width: `${100 / cols}%`, height: `${100 / rows}%`, boxSizing: 'border-box', border: '1px solid #ffffff22', padding: '3px 7px', color: '#fff', fontFamily: 'sans-serif', fontSize, textShadow: '0 1px 3px #000' }}>{c.title}</div>
    ))}
    <div style={{ position: 'absolute', right: 10, bottom: 6, color: '#ffffffb0', fontFamily: 'sans-serif', fontSize: 13, textShadow: '0 1px 3px #000' }}>{title}</div>
  </AbsoluteFill>
);
