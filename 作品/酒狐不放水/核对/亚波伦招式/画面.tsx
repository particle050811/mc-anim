// 亚波伦招式核对的画面：一页十二个她，各摆各的招式；下面写键和说明。机位放得很远，几乎没有透视，格子之间大小一样。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckLabel, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { GirlYaBoLun, raisedPose, stand } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { herTrack } from '../../角色/亚波伦招式.ts';
import { wearMoves } from '../../角色/亚波伦着装.ts';
import { footOf, spacing, views, type Cell } from './视图.ts';

const Girl: React.FC<{ cell: Cell; columns: number }> = ({ cell, columns }) => {
  const pose = { loc: footOf(cell, columns), yaw: cell.yaw }, sec = 0.5 + cell.t, bones = herTrack(cell.keys)(cell.t, raisedPose.站, pose);
  const a = (cell.yaw * Math.PI) / 180, d = cell.dummy;
  return (
    <>
      <GirlYaBoLun {...wearMoves({ pose, sec, act: stand }, bones)} holdWand />
      {/* 对面的假人：看刺不刺得到、打到哪 */}
      {d && <mesh position={[pose.loc[0] - Math.sin(a) * d, pose.loc[1] + Math.cos(a) * d, pose.loc[2] + 0.9]}><boxGeometry args={[0.34, 0.34, 1.8]} /><meshStandardMaterial color="#c98ea4" /></mesh>}
      <mesh position={[pose.loc[0], 0, pose.loc[2] - 0.02]}><boxGeometry args={[1.6, 1.2, 0.04]} /><meshStandardMaterial color="#6d7078" /></mesh>
    </>
  );
};
const distance = 60;
const picture: React.FC = () => {
  const v = useCheckView(views), wide = v.cols * spacing.across, high = (wide * 9) / 16, perBlock = checkAspect.width / wide;
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background="#5a5d68">
        <CheckCamera eye={[0, -distance, 1]} target={[0, 0, 0.6]} fov={(2 * Math.atan(high / 2 / distance) * 180) / Math.PI} near={10} far={200} />
        <ZUp>
          <NeutralLights />
          {v.cells.map((c, i) => <Girl key={i} cell={c} columns={v.cols} />)}
        </ZUp>
      </CheckCanvas>
      {v.cells.map((c, i) => {
        const [x, , z] = footOf(c, v.cols);
        return <div key={i} style={{ position: 'absolute', left: (x + wide / 2) * perBlock - 100, top: checkAspect.height / 2 - (z - 0.6) * perBlock + 6, width: 200, textAlign: 'center', color: '#fff', fontFamily: 'sans-serif', fontSize: 15, lineHeight: 1.25, textShadow: '0 1px 3px #000' }}><b>{c.label}</b><br />{c.note}</div>;
      })}
      <CheckLabel title={v.name} />
    </AbsoluteFill>
  );
};

export default picture;
