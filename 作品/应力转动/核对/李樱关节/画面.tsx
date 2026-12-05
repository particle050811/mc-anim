// 核对-李樱关节的画面：中性灰底（缝里透出来的就是这个灰）、一块地面、中性灯，左上角写视图名（engine/段/核对画面.tsx）。视图表在 视图.ts。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, checkGrey, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { views } from './视图.ts';

const picture: React.FC = () => {
  const v = useCheckView(views);
  return (
    <AbsoluteFill style={{ background: checkGrey.background }}>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background={checkGrey.background}>
        <CheckCamera {...v} />
        <ZUp>
          <NeutralLights />
          <CheckGround size={24} />
          {v.people.map((person, i) => (
            <LiYing key={i} pose={person.pose} />
          ))}
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
