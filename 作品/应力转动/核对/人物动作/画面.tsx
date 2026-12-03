// 核对-人物动作的画面：古城4x 画布（夜视光、满视距），视图给的机位和场上的人（李樱带刀、黄叛和刘心忠用会弯的四肢，rigid 的照原样整根），左上角写视图名、视图里第几帧。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { bladeInHand } from '@库/角色/骨架.tsx';
import { Banked } from '@库/角色/侧倾.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import { DrawnKatana, Sheath } from '@库/物品/拔刀剑.tsx';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { ArtificerCane } from '@库/物品/匠师之杖.tsx';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { HuangPan, LiuXinzhong } from '../../角色/追兵.tsx';
import { FLOOR_Z, type Actor, type Box } from './场地.ts';
import { timeline } from './视图.ts';

const Person: React.FC<{ a: Actor }> = ({ a }) => {
  const body =
    a.who === '李樱' ? (
      a.sheath?.inHand ? (
        // 刀鞘击：鞘连刀拿在左手（鞘口在手里、鞘尾沿招式给的方向），腰上空着
        <LiYing
          pose={a.pose}
          handL={
            <group quaternion={bladeInHand(a.pose, a.sheath.angle, a.sheath.side, 'L')}>
              <Sheath sheathed={!a.blade?.drawn} />
            </group>
          }
          handR={
            a.blade?.drawn ? (
              <group quaternion={bladeInHand(a.pose, a.blade.angle, a.blade.side)}>
                <DrawnKatana />
              </group>
            ) : undefined
          }
        />
      ) : (
        <LiYingWithBlade pose={a.pose} bladeOn={a.blade?.drawn ?? false} blade={a.blade?.angle ?? 0} bladeSide={a.blade?.side ?? 0} />
      )
    ) : a.who === '黄叛' ? (
      <HuangPan pose={a.pose} bow={bowTextureFor(a.bow?.nocked ?? false, a.bow?.pull ?? 0)} jointed={!a.rigid} />
    ) : (
      <LiuXinzhong
        pose={a.pose}
        jointed={!a.rigid}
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

// 场上另摆的盒子（墙、矮墙默认深板岩那样的灰；靶子、箭自带颜色）
const Prop: React.FC<{ b: Box }> = ({ b }) => {
  const [x0, y0, z0, x1, y1, z1] = 'box' in b ? b.box : b;
  return (
    <mesh position={[(x0! + x1!) / 2, (y0! + y1!) / 2, (z0! + z1!) / 2]}>
      <boxGeometry args={[x1! - x0!, y1! - y0!, z1! - z0!]} />
      <meshStandardMaterial color={'color' in b ? b.color : '#4a4d55'} roughness={0.95} />
    </mesh>
  );
};

const picture: React.FC = () => {
  const { v, τ } = timeline.at(useCurrentSec());
  const frame = Math.round(τ * 60);
  // 视图里的 z 是离地面的高：镜头、人、盒子统一挪到地面上（场地.ts 的 FLOOR_Z）
  const cam = v.cam(τ);
  const down = (p: readonly number[]): [number, number, number] => [p[0]!, p[1]!, p[2]! + FLOOR_Z];
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={{ ...cam, pos: down(cam.pos), tgt: down(cam.tgt) }} width={checkAspect.width} height={checkAspect.height} segment="6-4-1">
        <group position={[0, 0, FLOOR_Z]}>
          {(typeof v.props === 'function' ? v.props(τ) : (v.props ?? [])).map((b, i) => (
            <Prop key={i} b={b} />
          ))}
          {v.actors(τ).map((a, i) => (
            <Person key={i} a={a} />
          ))}
        </group>
      </AncientCity4xCanvas>
      <CheckLabel title={v.name} note={v.note}>
        <div style={{ fontSize: 20 }}>第 {frame} 帧</div>
      </CheckLabel>
    </AbsoluteFill>
  );
};

export default picture;
