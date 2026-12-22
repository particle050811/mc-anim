// 核对-基地 的画面：主世界的天和日光，基地整座，湖面带倒影。屋里的镜头开大曝光、不照倒影。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { gameToScene } from '@engine/core/坐标.ts';
import { CheckCamera, CheckCanvas, ZUp, useCheckView } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { Environment } from '@engine/light/环境组件.tsx';
import overworldStyle from '@engine/light/画法/主世界.tsx';
import { overworld } from '@engine/light/维度.ts';
import type { EnvDescription } from '@engine/light/环境.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { BaseScene, type BaseLight } from '../../地点/基地/场景.tsx';
import { aspect, type Mood, type View, views } from './视图.ts';

const moods: Record<Mood, { sun: { azimuthDeg: number; elevationDeg: number }; intensity: number; visibility: number; exposure: number; light: BaseLight }> = {
  day: { sun: { azimuthDeg: 212, elevationDeg: 34 }, intensity: 0.62, visibility: 1500, exposure: 0.92, light: { block: 4, glow: 1.3, floor: 0.12 } },
  dusk: { sun: { azimuthDeg: 250, elevationDeg: 9 }, intensity: 0.5, visibility: 1100, exposure: 1.05, light: { block: 5, glow: 2.2, floor: 0.05 } },
  indoor: { sun: { azimuthDeg: 212, elevationDeg: 34 }, intensity: 0.5, visibility: 1500, exposure: 1.1, light: { block: 6.5, glow: 1.05, floor: 0.42 } },
  plan: { sun: { azimuthDeg: 160, elevationDeg: 62 }, intensity: 0.5, visibility: 4000, exposure: 0.95, light: { block: 1.2, glow: 1, floor: 0.3 } },
  night: { sun: { azimuthDeg: 160, elevationDeg: 30 }, intensity: 0.05, visibility: 900, exposure: 1.6, light: { block: 5, glow: 2, floor: 0.05 } },
};
const Exposure: React.FC<{ v: number }> = ({ v }) => {
  useThree().gl.toneMappingExposure = v;
  return null;
};

/** 标注：点投到画面上，拉一条线到旁边的字 */
const Marks: React.FC<{ v: View }> = ({ v }) => {
  if (!v.marks) return null;
  // 游戏坐标和 three 的世界坐标同轴，直接投
  const cam = new THREE.PerspectiveCamera(v.fov, aspect.width / aspect.height, 0.1, 4000);
  cam.position.set(...v.eye);
  cam.lookAt(...v.at);
  cam.updateMatrixWorld();
  const size = 26;
  return (
    <svg viewBox={`0 0 ${aspect.width} ${aspect.height}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} fontFamily="sans-serif" fontSize={size}>
      {v.marks.map(([text, at, dx, dy]) => {
        const p = new THREE.Vector3(...at).project(cam), x = (p.x * 0.5 + 0.5) * aspect.width, y = (0.5 - p.y * 0.5) * aspect.height;
        const width = [...text].reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 0.56 : 1), 0) * size + 28;
        const cx = Math.min(aspect.width - width / 2 - 16, Math.max(width / 2 + 16, x + dx)), cy = Math.min(aspect.height - 40, Math.max(40, y + dy));
        return (
          <g key={text}>
            <line x1={x} y1={y} x2={cx} y2={cy} stroke="#ffd866" strokeWidth={3} />
            <circle cx={x} cy={y} r={7} fill="#ffd866" stroke="#1b1420" strokeWidth={2} />
            <rect x={cx - width / 2} y={cy - 23} width={width} height={46} rx={8} fill="#1b1420" fillOpacity={0.88} stroke="#ffd866" strokeWidth={1.5} />
            <text x={cx} y={cy + 9} textAnchor="middle" fill="#ffffff">{text}</text>
          </g>
        );
      })}
    </svg>
  );
};

const picture: React.FC = () => {
  const v = useCheckView(views), sec = useCurrentSec(), m = moods[v.mood];
  const eye = gameToScene(v.eye);
  const description: EnvDescription = { dimension: overworld, 画法: '主世界', sun: m.sun, lightSpec: { tier: '主世界', intensity: m.intensity }, fog: { 种类: '指数平方', visibility: m.visibility }, cloud: { 种类: 'photon', seaLevel: 0 }, shadow: { far: 420 } };
  return (
    <AbsoluteFill>
      <CheckCanvas width={aspect.width} height={aspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <Environment description={description} 画法={overworldStyle} cameraPos={eye} eyeHeight={40} />
        <CheckCamera eye={eye} target={gameToScene(v.at)} fov={v.fov} near={0.1} far={4000} />
        <Exposure v={m.exposure} />
        <ScreenAo />
        <ZUp>
          <BaseScene sec={sec} light={m.light} mirror={v.mood !== 'indoor' && v.cut === undefined} cut={v.cut} />
        </ZUp>
      </CheckCanvas>
      <Marks v={v} />
    </AbsoluteFill>
  );
};

export default picture;
