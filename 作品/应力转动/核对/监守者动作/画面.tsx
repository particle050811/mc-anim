// 核对-监守者动作 的画面：按视图.ts 摆监守者、放动作，左上角写视图名、帧号（整段 60 帧/秒）、视图内秒和这一刻的关键时刻。
// 场地两种：arena = 古城4x 画布（夜视光照，正式看）；grey = 中性灰台子加一格一线的地面网格（同一套坐标，黑监守者看得清轮廓、看得出脚滑没滑）。
// 画模型照 库/生物/监守者动作.ts 文件头的写法：脚底、朝向套一层 group，WardenMoveFrame.props 直接交给 Warden。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { lensToFov, type Cam } from '@engine/core/机位.ts';
import { rad } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, checkGrey, NeutralLights, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { Warden } from '@库/生物/监守者.tsx';
import type { WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { AncientCity4xCanvas } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { floorZ, timeline } from './视图.ts';

export const WardenAt: React.FC<{ f: WardenMoveFrame }> = ({ f }) => (
  <group position={f.p} rotation={[0, 0, rad(f.entityYaw)]}>
    <Warden {...f.props} heartbeatTicks={18} />
  </group>
);

// 灰台子：地面网格一格一线（场景整数坐标对齐方块），跟着镜头看的地方铺 60 格
const GreyStage: React.FC<{ cam: Cam; children: React.ReactNode }> = ({ cam, children }) => {
  const cx = Math.round(cam.tgt[0]);
  const cy = Math.round(cam.tgt[1]);
  return (
    <CheckCanvas width={checkAspect.width} height={checkAspect.height} background={checkGrey.background}>
      <CheckCamera eye={cam.pos} target={cam.tgt} fov={lensToFov(cam.lens, checkAspect.width / checkAspect.height)} near={0.05} far={400} />
      <ZUp>
        <NeutralLights />
        <CheckGround size={60} center={[cx, cy]} z={floorZ - 0.05} />
        <gridHelper args={[60, 60, '#3d4148', '#6c717a']} position={[cx, cy, floorZ + 0.004]} rotation={[Math.PI / 2, 0, 0]} />
        {children}
      </ZUp>
    </CheckCanvas>
  );
};

const picture: React.FC = () => {
  const sec = useCurrentSec();
  const { v, τ } = timeline.at(sec);
  const f = v.move.at(τ);
  const cam = v.cam(τ, f);
  const near = v.move.keys.filter((k) => Math.abs(k.sec - τ) < 0.5 / 60 + 1e-6).map((k) => k.name);
  const title = `${v.name}　帧 ${Math.round(sec * 60)}　${τ.toFixed(3)} 秒${near.length ? `　${near.join('、')}` : ''}`;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {v.stage === 'grey' ? (
        <GreyStage cam={cam}>
          <WardenAt f={f} />
        </GreyStage>
      ) : (
        <AncientCity4xCanvas cam={cam} width={checkAspect.width} height={checkAspect.height} segment="6-4-1">
          <WardenAt f={f} />
        </AncientCity4xCanvas>
      )}
      <CheckLabel title={title} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
