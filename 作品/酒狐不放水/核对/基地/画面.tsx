// 核对-基地 的画面：主世界的天和日光，基地整座，湖面带倒影。屋里的镜头开大曝光、不照倒影。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { gameToScene } from '@engine/core/坐标.ts';
import { CheckCamera, CheckCanvas, ZUp, useCheckView } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { BaseSky, moods } from '../../地点/基地/光景.tsx';
import { BaseScene } from '../../地点/基地/场景.tsx';
import { aspect, type View, views } from './视图.ts';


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
  return (
    <AbsoluteFill>
      <CheckCanvas width={aspect.width} height={aspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <BaseSky mood={v.mood} eye={eye} />
        <CheckCamera eye={eye} target={gameToScene(v.at)} fov={v.fov} near={0.1} far={4000} />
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
