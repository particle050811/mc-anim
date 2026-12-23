// 酒狐打斗姿势核对的画面：一排关键姿态，脚下是地面线，看站不站得住、裙底露不露、刀往哪指。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { FightingFox, type FoxHold } from '../../角色/酒狐.tsx';
import { foxPoses, type FoxPoseName } from '../../角色/酒狐姿势.ts';
import { gap, views } from './视图.ts';

const holdOf = (n: FoxPoseName): FoxHold => (/^(dual|cross|spin|pant)/.test(n) ? 'both' : /^(iai|tablet|hopBack|noto)$/.test(n) ? 'none' : 'R');

const picture: React.FC = () => {
  const v = useCheckView(views);
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background="#5a5d68">
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} near={0.5} far={200} />
        <ZUp>
          <NeutralLights />
          <CheckGround size={40} color="#6d7078" />
          {v.poses.map((n, i) => (
            <FightingFox key={n} loc={[(i - (v.poses.length - 1) / 2) * gap, 0, 0]} yaw={v.yaw} pose={foxPoses[n]} hold={holdOf(n)} glow={0.4} />
          ))}
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} />
    </AbsoluteFill>
  );
};

export default picture;
