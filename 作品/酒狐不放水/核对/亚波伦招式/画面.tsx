// 亚波伦招式核对的画面：一页摆一排排的她，各摆各的招式、表情；下面写键和说明。机位放得很远，几乎没有透视，格子之间大小一样。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckLabel, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { png } from '@engine/model/贴图.ts';
import { ArrowShape } from '@库/法术/演出/零件/甲/箭形.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { GirlYaBoLun, raisedPose, stand } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import deathArrow from 'asset:贴图/法术/死亡之箭';
import { herFaces } from '../../角色/亚波伦表情.ts';
import { bowLine } from '../../角色/亚波伦拉弓.ts';
import { herTrack } from '../../角色/亚波伦招式.ts';
import { toScene } from '../../角色/亚波伦骨架.ts';
import { wearMoves } from '../../角色/亚波伦着装.ts';
import { footOf, isClose, views, type Cell, type Grid } from './视图.ts';

/** 刚离弦的箭：从那一刻的弓口沿箭路出去，看它是不是从弓上出去的 */
const flightSec = 0.07, flightSpeed = 14;
const Arrow: React.FC<{ cell: Cell; grid: Grid }> = ({ cell, grid }) => {
  const shot = cell.releases?.findLast((r) => r <= cell.t + 1e-6), pose = { loc: footOf(cell, grid), yaw: cell.yaw };
  if (shot === undefined || cell.t - shot > flightSec) return null;
  const bones = herTrack(cell.keys)(shot, raisedPose.站, pose), line = bowLine(bones), ahead = flightSpeed * (cell.t - shot), [mouth, next] = [0, 1].map((d) => toScene([0, 1, 2].map((i) => line.mouth[i]! + (ahead + d) * line.dir[i]!) as [number, number, number], bones, pose));
  return <ArrowShape 位={mouth!} dir={[next![0] - mouth![0], next![1] - mouth![1], next![2] - mouth![2]]} image={png(deathArrow)} />;
};
const Girl: React.FC<{ cell: Cell; grid: Grid }> = ({ cell, grid }) => {
  const pose = { loc: footOf(cell, grid), yaw: cell.yaw }, sec = 0.5 + cell.t, bones = herTrack(cell.keys, cell.wings)(cell.t, raisedPose.站, pose);
  const a = (cell.yaw * Math.PI) / 180, d = cell.dummy, face = typeof cell.face === 'string' ? herFaces[cell.face] : cell.face, close = isClose(grid), worn = wearMoves({ pose, sec, act: stand }, bones, face);
  return (
    <>
      <GirlYaBoLun {...worn} bonePose={{ ...worn.bonePose, ...(close ? { ysmGlowbone24: { scale: 0 } } : {}) }} holdWand={!close} />
      {/* 对面的假人：看刺不刺得到、打到哪 */}
      {d && <mesh position={[pose.loc[0] - Math.sin(a) * d, pose.loc[1] + Math.cos(a) * d, pose.loc[2] + 0.9]}><boxGeometry args={[0.34, 0.34, 1.8]} /><meshStandardMaterial color="#c98ea4" /></mesh>}
      <Arrow cell={cell} grid={grid} />
      {cell.smoke && <DustPuffs puffs={cell.smoke} sec={cell.t} />}
      <mesh position={[pose.loc[0], pose.loc[1], pose.loc[2] - 0.02]}><boxGeometry args={[1.6, 1.2, 0.04]} /><meshStandardMaterial color="#6d7078" /></mesh>
    </>
  );
};
const distance = 60;
const picture: React.FC = () => {
  const { name, cells, grid } = useCheckView(views), wide = grid.cols * grid.across, high = (wide * checkAspect.height) / checkAspect.width, perBlock = checkAspect.width / wide;
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background="#5a5d68">
        <CheckCamera eye={[0, -distance, grid.middle]} target={[0, 0, grid.middle]} fov={(2 * Math.atan(high / 2 / distance) * 180) / Math.PI} near={10} far={200} />
        <ZUp>
          <NeutralLights />
          {cells.map((c, i) => <Girl key={i} cell={c} grid={grid} />)}
        </ZUp>
      </CheckCanvas>
      {cells.map((c, i) => {
        const [x, , z] = footOf(c, grid), top = checkAspect.height / 2 - (z + (isClose(grid) ? 1.4 : 0) - grid.middle) * perBlock + 6;
        return <div key={i} style={{ position: 'absolute', left: (x + wide / 2) * perBlock - 100, top, width: 200, textAlign: 'center', color: '#fff', fontFamily: 'sans-serif', fontSize: 15, lineHeight: 1.25, textShadow: '0 1px 3px #000, 0 0 6px #000' }}><b>{c.label}</b><br />{c.note}</div>;
      })}
      <CheckLabel title={name} />
    </AbsoluteFill>
  );
};

export default picture;
