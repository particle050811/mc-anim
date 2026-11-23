// 魂符核对的画面：中性灰底、地面、中性灯，李樱站着当比例尺（转身朝机位），两枚魂符在她右边（engine/段/核对画面.tsx）。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, checkGrey, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { rad } from '@engine/core/数学.ts';
import { standPose } from '@库/角色/骨架.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { SoulCharm } from '@库/物品/魂符.tsx';
import { views } from './视图.ts';

const picture: React.FC = () => {
  const v = useCheckView(views);
  const sec = useCurrentSec();
  return (
    <AbsoluteFill style={{ background: checkGrey.background }}>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background={checkGrey.background}>
        <CheckCamera {...v} />
        <ZUp>
          <NeutralLights />
          <CheckGround size={12} />
          <LiYing pose={{ ...standPose([0, 0.6, 0]), yaw: 180 }} />
          {/* 物品空间正面朝 +Z，绕 x 转 90° 立起来、正面朝 -Y（机位那边） */}
          <group position={[1.2, 0, 0.9]} rotation={[rad(90), 0, 0]}>
            <SoulCharm />
          </group>
          <group position={[1.8, 0, 0.9]} rotation={[rad(90), 0, 0]}>
            <SoulCharm hasMaid sec={sec} />
          </group>
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
