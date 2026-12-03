// 核对-人物动作的画面：古城4x 画布（夜视光、满视距），视图给的机位和场上的人（李樱带刀、黄叛和刘心忠用会弯的四肢），左上角写视图名、视图里第几帧。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { bladeInHand } from '@库/角色/骨架.tsx';
import { Banked } from '@库/角色/侧倾.tsx';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { ArtificerCane } from '@库/物品/匠师之杖.tsx';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { HuangPan, LiuXinzhong } from '../../角色/追兵.tsx';
import type { Actor } from './场地.ts';
import { timeline } from './视图.ts';

const Person: React.FC<{ a: Actor }> = ({ a }) => {
  const body =
    a.who === '李樱' ? (
      <LiYingWithBlade pose={a.pose} bladeOn={a.blade?.drawn ?? false} blade={a.blade?.angle ?? 0} bladeSide={a.blade?.side ?? 0} />
    ) : a.who === '黄叛' ? (
      <HuangPan pose={a.pose} bow={bowTextureFor((a.bowPull ?? 0) > 0, a.bowPull ?? 0)} jointed />
    ) : (
      <LiuXinzhong
        pose={a.pose}
        jointed
        hurt={a.hurt}
        rightHand={
          a.staff && !a.staff.auto ? (
            <group quaternion={bladeInHand(a.pose, a.staff.angle, a.staff.side)}>
              <ArtificerCane />
            </group>
          ) : undefined
        }
      />
    );
  return (
    <Banked pose={a.pose} bank={a.bank ?? 0} pivot={a.bankPivot ?? 0}>
      {body}
    </Banked>
  );
};

// 场上另摆的盒子（墙、矮墙）：深板岩那样的灰
const Prop: React.FC<{ box: readonly number[] }> = ({ box: [x0, y0, z0, x1, y1, z1] }) => (
  <mesh position={[(x0! + x1!) / 2, (y0! + y1!) / 2, (z0! + z1!) / 2]}>
    <boxGeometry args={[x1! - x0!, y1! - y0!, z1! - z0!]} />
    <meshStandardMaterial color="#4a4d55" roughness={0.95} />
  </mesh>
);

const picture: React.FC = () => {
  const { v, τ } = timeline.at(useCurrentSec());
  const frame = Math.round(τ * 60);
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={v.cam(τ)} width={checkAspect.width} height={checkAspect.height} segment="6-4-1">
        {v.props?.map((b, i) => <Prop key={i} box={b} />)}
        {v.actors(τ).map((a, i) => (
          <Person key={i} a={a} />
        ))}
      </AncientCity4xCanvas>
      <CheckLabel title={v.name} note={v.note}>
        <div style={{ fontSize: 20 }}>第 {frame} 帧</div>
      </CheckLabel>
    </AbsoluteFill>
  );
};

export default picture;
