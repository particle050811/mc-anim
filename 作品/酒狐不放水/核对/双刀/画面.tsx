// 双刀核对的画面。视图表在 视图.ts；底色和灯分中性灰、下界的暗红、夜里的蓝、樱花教堂的粉，看刀在各种背景里认不认得出。
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import { easeInOutSine, lerpV } from '@engine/core/数学.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, NeutralLights, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { type BedrockModel, BedrockModelView, type BonePose } from '@engine/model/基岩模型.tsx';
import { png } from '@engine/model/贴图.ts';
import { JIUHU, jiuhuStandBones } from '@库/角色/九胡.tsx';
import { standPose } from '@库/角色/骨架姿势.ts';
import { BladeTrail, NightfallBloom } from '@库/特效/夜幕刀光.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import foxModel from 'asset:模型/角色/九胡';
import foxSkin from 'asset:贴图/角色/九胡';
import type { DualBladeKey } from '../../物品/双刀/刀位.ts';
import { DualBlade, DualSheath } from '../../物品/双刀/双刀.tsx';
import { foxAttach, foxBladeMount, foxBladePoints, type BladeAim, type FoxHand } from '../../物品/双刀/握刀.tsx';
import { views, type Backdrop, type FoxStanceName, type View } from './视图.ts';

const backdrops: Record<Backdrop, string> = { gray: '#4a4c54', nether: '#2c0806', night: '#0d1430', sakura: '#e9c3cf' };

const Lamp: React.FC<{ backdrop: Backdrop }> = ({ backdrop }) =>
  backdrop === 'nether' ? (
    <>
      <ambientLight color="#ffffff" intensity={0.3 * Math.PI} />
      <directionalLight position={[-2.5, -6, 4]} color="#fff2ea" intensity={0.55 * Math.PI} />
      <directionalLight position={[2, 7, -4]} color="#ff8a5c" intensity={0.35 * Math.PI} />
    </>
  ) : backdrop === 'night' ? (
    <>
      <ambientLight color="#8fa4e0" intensity={0.3 * Math.PI} />
      <directionalLight position={[-3, -4, 5]} color="#c8d6ff" intensity={0.5 * Math.PI} />
    </>
  ) : backdrop === 'sakura' ? (
    // 同 作品/亚波伦不放水/地点/粉色教堂.tsx 的 churchLight
    <>
      <hemisphereLight args={['#ffffff', '#d9c7cf', 1.9]} position={[0, 0, 1]} />
      <ambientLight color="#fff4f6" intensity={0.45} />
      <directionalLight color="#fff6ea" intensity={1.1} position={[0.35, -0.6, 0.72]} />
    </>
  ) : (
    <NeutralLights />
  );

/** 刀坐标（刀身沿 +Z、刀背 +Y）→ 场景：刀尖朝 +X、刀背朝 +Z，朝外那面（−X）对着机位 */
const Lying: React.FC<{ roll?: number; children: React.ReactNode }> = ({ roll = 0, children }) => (
  <group rotation={[(roll * Math.PI) / 180, 0, 0]}>
    <group rotation={[Math.PI / 2, 0, 0]}>
      <group rotation={[0, Math.PI / 2, 0]}>{children}</group>
    </group>
  </group>
);

// ── 拿在酒狐手上 ──
const fox = { ...(foxModel as unknown as object), texture: png(foxSkin) } as unknown as BedrockModel;
/** 她朝镜头（−Y）站 */
const stance = { loc: [0, 0, 0], yaw: 180 };
const foxPose = { ...standPose([0, 0, 0]), yaw: 180, headPitch: -6, legR: 7, legL: -9 };
const legs = jiuhuStandBones(foxPose, 0.6, 5, 0, 0);
const foxStances: Record<FoxStanceName, { bones: Record<string, BonePose>; aims: Record<FoxHand, BladeAim> }> = {
  // 照双刀流参考片 26 秒那一帧：两臂往两侧斜下张开，刀尖朝外朝下，身子略前压
  open: {
    bones: {
      ...legs,
      RightArm: { rot: [-14, 0, 24] },
      RightForeArm: { rot: [-20, 0, 0] },
      LeftArm: { rot: [-14, 0, -24] },
      LeftForeArm: { rot: [-20, 0, 0] },
    },
    aims: {
      R: { tip: [0.8, 0.34, -0.36], edge: [0.2, 0.25, -1] },
      L: { tip: [-0.8, 0.34, -0.36], edge: [-0.2, 0.25, -1] },
    },
  },
  // 两把在身前交叉架起来，刀尖朝上朝外，柄、柄头、流苏都露在镜头前
  guard: {
    bones: {
      ...legs,
      RightArm: { rot: [-52, 0, -8] },
      RightForeArm: { rot: [-38, 0, 0] },
      LeftArm: { rot: [-52, 0, 8] },
      LeftForeArm: { rot: [-38, 0, 0] },
    },
    aims: {
      R: { tip: [-0.86, 0.26, 0.44], edge: [-0.3, 0.6, -0.8] },
      L: { tip: [0.86, 0.4, 0.44], edge: [0.3, 0.6, -0.8] },
    },
  },
};

const Fox: React.FC<{ glow?: number; marks?: boolean; pose?: FoxStanceName }> = ({ glow, marks, pose = 'open' }) => {
  const { bones, aims } = foxStances[pose];
  const mounts = useMemo(() => ({ R: foxBladeMount('R', { aim: aims.R, bones }), L: foxBladeMount('L', { aim: aims.L, bones }) }), [bones, aims]);
  return (
    <>
      <CheckGround size={12} color="#5b5d66" />
      <group rotation={[0, 0, Math.PI]}>
        <BedrockModelView model={fox} scale={JIUHU.scale} pose={bones} attach={foxAttach(mounts, { glow })} />
      </group>
      {marks &&
        (['R', 'L'] as const).flatMap((hand) => {
          const p = foxBladePoints(stance, bones, hand, mounts[hand]);
          return ([['root', '#40ff60'], ['bladeRoot', '#ffd040'], ['tip', '#ff4040'], ['grip', '#ffffff']] as const).map(([k, color]) => (
            <mesh key={hand + k} position={p[k]}>
              <sphereGeometry args={[0.022, 16, 12]} />
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
          ));
        })}
    </>
  );
};

/** 右手横着一刀：刀尖从左肩外划过身前到右下方，刃口朝着走的方向。sec 从这一刀开始算 */
const slashSec = 0.3;
const slashAt = (sec: number) => {
  const k = easeInOutSine(sec / slashSec);
  const [from, through, to] = [[-0.8, 0.35, 0.5], [0.2, 1.3, 0.15], [0.9, 0.2, -0.35]] as const;
  const [p, q] = [lerpV(from, through, k), lerpV(through, to, k)];
  const bones: Record<string, BonePose> = {
    ...foxStances.open.bones,
    RightArm: { rot: lerpV([-84, 0, -30], [-34, 0, 38], k) },
    RightForeArm: { rot: lerpV([-40, 0, 0], [-8, 0, 0], k) },
  };
  const aim: BladeAim = { tip: lerpV(p, q, k), edge: [q[0] - p[0], q[1] - p[1], q[2] - p[2]] };
  return { bones, mounts: { R: foxBladeMount('R', { aim, bones }), L: foxBladeMount('L', { aim: foxStances.open.aims.L, bones }) } };
};
const slashPoints = (sec: number) => {
  const { bones, mounts } = slashAt(sec);
  return foxBladePoints(stance, bones, 'R', mounts.R);
};
const Slash: React.FC<{ glow?: number }> = ({ glow }) => {
  const sec = useCurrentSec() % 1;
  const draw = (t: number) => {
    const { bones, mounts } = slashAt(t);
    return (
      <group rotation={[0, 0, Math.PI]}>
        <BedrockModelView model={fox} scale={JIUHU.scale} pose={bones} attach={foxAttach(mounts, { glow })} />
      </group>
    );
  };
  return (
    <>
      <CheckGround size={12} color="#5b5d66" />
      {draw(sec)}
      {/* 不叠色：身子没动的地方残影正好盖在本体上，叠了色整个人会染紫 */}
      <Afterimage sec={sec} lags={[0.035, 0.07]} opacity={0.45} tintMix={0} render={draw} />
      <BladeTrail bladeAt={slashPoints} startSec={0} endSec={slashSec} sec={sec} />
      <NightfallBloom />
    </>
  );
};

const Subject: React.FC<{ v: View }> = ({ v }) => {
  const { subject, glow } = v;
  if (subject.kind === 'slash') return <Slash glow={glow} />;
  if (subject.kind === 'fox') return <Fox glow={glow} marks={subject.marks} pose={subject.pose} />;
  if (subject.kind === 'blade')
    return (
      <Lying roll={subject.roll}>
        <DualBlade which={subject.which} glow={glow} />
      </Lying>
    );
  if (subject.kind === 'sheath')
    return (
      <Lying roll={subject.roll}>
        <DualSheath which={subject.which} blade={subject.blade} glow={glow} />
      </Lying>
    );
  if (subject.kind === 'crossed')
    return (
      <>
        {([['hundredCurses', 1], ['vergil', -1]] as const).map(([which, side]) => (
          // 刀尖都朝上，在刀身中段交叉
          <group key={which} position={[0, side * 0.5, 0]} rotation={[0, side > 0 ? -0.72 : -Math.PI + 0.72, 0]}>
            <group position={[-9.5, 0, 0]}>
              <Lying roll={side > 0 ? 0 : 180}>
                <DualBlade which={which} glow={glow} />
              </Lying>
            </group>
          </group>
        ))}
      </>
    );
  const one = (which: DualBladeKey) => (subject.sheathed ? <DualSheath which={which} blade glow={glow} /> : <DualBlade which={which} glow={glow} />);
  return (
    <>
      <group position={[0, 0, subject.sheathed ? 4.6 : 2.8]}>
        <Lying>{one('hundredCurses')}</Lying>
      </group>
      <group position={[0, 0, subject.sheathed ? -4 : -3]}>
        <Lying>{one('vergil')}</Lying>
      </group>
    </>
  );
};

const picture: React.FC = () => {
  const v = useCheckView(views);
  return (
    <AbsoluteFill style={{ background: backdrops[v.backdrop] }}>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} background={backdrops[v.backdrop]}>
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} />
        <ZUp>
          <Lamp backdrop={v.backdrop} />
          <Subject v={v} />
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
