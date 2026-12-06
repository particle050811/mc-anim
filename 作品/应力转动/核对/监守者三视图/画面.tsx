// 核对-监守者三视图 的画面：白底上三只站定的监守者，左起正面、侧面（朝画面左边）、背面；远机位长焦，近似正交。
// 不写字：参考图上的字会被出图模型照抄。关抗锯齿：触须那几块面片透明处的边会被描成淡灰线（出图是 3 倍尺寸，关了也不见锯齿）。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { rad } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, NeutralLights, ZUp } from '@engine/段/核对画面.tsx';
import { Warden } from '@库/生物/监守者.tsx';

// 朝向照 库/生物/监守者动作.ts 的 forwardOf：yaw 0 朝场景 −y（朝机位），−90 朝 −x（画面左边），180 背对机位
const poses = [
  { x: -3.5, yaw: 0 },
  { x: 0, yaw: -90 },
  { x: 3.5, yaw: 180 },
] as const;

const picture: React.FC = () => (
  <AbsoluteFill style={{ background: '#ffffff' }}>
    <CheckCanvas width={checkAspect.width} height={checkAspect.height} background="#ffffff" antialias={false}>
      <CheckCamera eye={[0, -60, 1.85]} target={[0, 0, 1.85]} fov={5.4} near={1} far={200} />
      <ZUp>
        <NeutralLights />
        {poses.map((p) => (
          <group key={p.x} position={[p.x, 0, 0]} rotation={[0, 0, rad(p.yaw)]}>
            <Warden sec={0} />
          </group>
        ))}
      </ZUp>
    </CheckCanvas>
  </AbsoluteFill>
);

export default picture;
