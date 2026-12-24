// 酒狐演技核对的画面：每页一张分格总表（格子.tsx），看表情分不分得清、姿势站不站得住、裙底露不露、刀往哪指。
import React from 'react';
import { rad } from '@engine/core/数学.ts';
import { CheckGround, useCheckView } from '@engine/段/核对画面.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { DancingFox, FightingFox } from '../../角色/酒狐.tsx';
import { faceTrack, foxFaces } from '../../角色/酒狐表情.ts';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import { foxBehindNeck, foxPose } from '../../角色/酒狐姿势.ts';
import { CellSheet, type Cell } from './格子.tsx';
import { breeze, type Demo } from './示范.ts';
import { views } from './视图.ts';

const ground = <CheckGround size={40} color="#6d7078" />;

/** 大致同战场上的光：暗，脸上一盏偏冷的正光，背后和脚下是红的 */
const NetherLights: React.FC = () => (
  <>
    <ambientLight color="#c9a0a8" intensity={0.9} />
    <directionalLight position={[-2, -5, 3]} color="#fff0e6" intensity={1.5} />
    <directionalLight position={[2, 6, 1]} color="#ff5a2c" intensity={2.4} />
    <pointLight position={[0.6, -1.2, 0.6]} color="#5cffd8" intensity={0.5} distance={6} />
  </>
);

/** 地上每格一道线：看脚打不打滑 */
const Ticks: React.FC<{ x: number; y: number }> = ({ x, y }) => <>{[-2, -1, 0, 1, 2].map((i) => { const at = Math.round(x) + i; return Math.abs(at - x) > 1.5 ? null : <mesh key={at} position={[at, y, 0.003]}><planeGeometry args={[0.03, 6]} /><meshBasicMaterial color={at % 5 === 0 ? '#e8c060' : '#9fa3ad'} /></mesh>; })}</>;

/** 名字，从她正前方往右手边转多少度，眼睛离地多高（低机位贴着地），多远，视角 */
const angles = [['侧面', 90, 1.3, 9, 13], ['斜后方', 142, 1.8, 9, 13], ['正面低机位', 16, 0.12, 4, 24], ['背后低机位', 166, 0.12, 4, 24]] as const;
/** 示范里的一刻，从某个角度看 */
const shotOf = (demo: Demo, t: number, side: number, eyeUp: number, far: number, fov: number): Omit<Cell, 'title'> => {
  const m = demo.at(t), a = rad(m.yaw + 90 - side), [x, y, z] = m.loc, low = eyeUp < 0.5;
  return { shot: { eye: [x + Math.cos(a) * far, y + Math.sin(a) * far, low ? eyeUp : z + eyeUp], target: [x, y, z + 0.95], fov }, node: <><CheckGround size={[3, 6]} center={[x, y]} color="#6d7078" /><Ticks x={x} y={y} /><FightingFox loc={m.loc} yaw={m.yaw} pose={m.pose} hold={demo.hold} glow={0.4} face={faceTrack(demo.faces)(t)} flow={foxFlow(demo.at, t, demo.wind ?? breeze)} /></> };
};

/** 她站着的时候脖子正中多高（娘化亚波伦.tsx 的 Head 关节往下一点） */
const herNeck = [0, 0, 1.42] as const;
/** 架脖子的四个机位：名字、眼睛在哪 */
const duoAngles = [['她正面', [0.5, 4.6, 1.5]], ['她左前方', [-3.4, 3, 1.7]], ['侧面', [4.6, -0.3, 1.5]], ['头顶上', [0.6, 0.6, 5.4]]] as const;

const picture: React.FC = () => {
  const v = useCheckView(views);
  if (v.kind === 'faces') {
    const cells = v.faces.map(([n, f]): Cell => ({ title: n, shot: v.close ? { eye: [0.1, -1.5, 1.42], target: [0, 0, 1.52], fov: 15 } : { eye: [0, -4.4, 1.56], target: [0, 0, 1.54], fov: 7.4 }, node: <FightingFox loc={[0, 0, 0]} yaw={v.yaw} pose={v.close ? foxPose({ head: [-6, 0, 0] }) : foxPose({})} hold="none" sheaths={false} face={f} /> }));
    return v.close ? <CellSheet title={v.title} cols={2} cells={cells} background="#1a0808" lights={<NetherLights />} /> : <CellSheet title={v.title} cols={4} cells={cells} />;
  }
  if (v.kind === 'motion') {
    const { demo, side } = v, faceAt = faceTrack(demo.faces), cols = demo.cells > 15 ? 7 : 5;
    return (
      <CellSheet title={v.title} cols={cols} fontSize={12} cells={Array.from({ length: demo.cells }, (_, i): Cell => {
        const t = demo.from + (demo.every * i) / 60, m = demo.at(t), a = rad(side), [x, y, z] = m.loc;
        // 她面朝 +X 跑，从她右手边斜前方平视；只跟水平走位，跳多高看得出来
        const eye = [x + Math.cos(a) * 9, y - Math.sin(a) * 9, z + 1.5] as const;
        return { title: `${t.toFixed(2)} 秒`, shot: { eye, target: [x, y, z + 0.95], fov: 15 }, node: <><CheckGround size={[3, 6]} center={[x, y]} color="#6d7078" /><Ticks x={x} y={y} /><FightingFox loc={m.loc} yaw={m.yaw} pose={m.pose} hold={demo.hold} glow={0.4} face={faceAt(t)} flow={foxFlow(demo.at, t, demo.wind ?? breeze)} /></> };
      })} />
    );
  }
  if (v.kind === 'duo') return (
    <CellSheet title={v.title} cols={4} cells={v.poses.flatMap(([title, pose, hold]) => duoAngles.map(([n, eye]): Cell => ({ title: `${title} · ${n}`, shot: { eye, target: [0, -0.1, 1.4], fov: 22 }, node: (
      <>{ground}<GirlYaBoLun pose={{ loc: [0, 0, 0], yaw: 0 }} sec={0} /><mesh position={[0, -0.95, 1.42]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.62, 0.02, 6, 40]} /><meshBasicMaterial color="#7fd8ff" /></mesh><FightingFox loc={foxBehindNeck(herNeck, 0)} yaw={0} pose={pose} hold={hold} glow={0.4} /></>
    ) })))} />
  );
  if (v.kind === 'dance') {
    const a = rad(90 - v.side), eye = [Math.cos(a) * v.far, Math.sin(a) * v.far, v.up] as const;
    return <CellSheet title={v.title} cols={v.secs.length > 24 ? 8 : 6} fontSize={12} cells={v.secs.map((sec): Cell => ({ title: `${sec.toFixed(2)} 秒`, shot: { eye, target: [0, 0, 0.93], fov: v.up < 0.5 ? 34 : 27 }, node: <>{ground}<DancingFox sec={sec} face={foxFaces.calm} /></> }))} />;
  }
  if (v.kind === 'angles') return <CellSheet title={v.title} cols={4} cells={v.rows.flatMap(([title, demo, t]) => angles.map(([n, side, up, far, fov]): Cell => ({ title: `${title} ${t} · ${n}`, ...shotOf(demo, t, side, up, far, fov) })))} />;
  return <CellSheet title={v.title} cols={4} rows={3} cells={v.poses.map(([title, pose, hold]): Cell => ({ title, shot: { eye: [0, -14, 1.9], target: [0, 0, 1.05], fov: 14 }, node: <>{ground}<FightingFox loc={[0, 0, 0]} yaw={v.yaw} pose={pose} hold={hold} glow={0.4} /></> }))} />;
};

export default picture;
