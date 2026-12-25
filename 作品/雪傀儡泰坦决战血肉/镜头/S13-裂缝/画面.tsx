// 血浪打散旧身体，只有裂了的南瓜掉进积雪。先伸出手撑住，再把新身体从雪里拔出来。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { Ink } from '../../演出/画布.tsx';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt, hitPulse } from '../../演出/节拍.ts';
import { sway } from '../../演出/摆动.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { CarvedHead, SnowGolem } from '../../角色/雪傀儡.tsx';
import { createBlockMaterial } from '../../角色/方块材质.ts';
import { CreviceSet } from '../../生物/布景/地缝.tsx';
import { Splash } from '../../生物/方块群.tsx';
import { falling, ground, heartbeat, landingSec } from './镜头.ts';

const powder = [new THREE.Color('#f3faff'), new THREE.Color('#c3daf8')];
const yaw = -7;
const rind = { lift: 0.09, gain: 1.3, hold: 0.55 };

const FallingHead: React.FC<{ sec: number }> = ({ sec }) => {
  const skin = useMemo(() => createBlockMaterial({ ...rind, detail: 0, seam: 0 }), []);
  useEffect(() => () => skin.dispose(), [skin]);
  const { x, y, z, t } = falling(sec);
  const spin = 1 - t;
  return (
    <Ink id={5}>
      <group position={[x, y, z]} rotation={[rad(-22 * spin), rad(-130 * spin), rad(yaw + 64 * spin), 'ZXY']}>
        <group position={[0, 0, -5 / 16]} scale={10 / 16}>
          <CarvedHead material={skin} cracked />
        </group>
      </group>
    </Ink>
  );
};

/** 第三拍接触雪面。落入雪里的南瓜不换位置，两只手破雪后先按住雪面，撑到够不着地才松手。 */
const Reborn: React.FC<{ film: number; since: number }> = ({ film, since: s }) => {
  const sink = hitPulse(s, 0.08, 0.13, 0.08), brace = smoothstep(0.1, 0.35, s);
  const push = smoothstep(0.34, 0.72, s), pull = smoothstep(0.57, 0.9, s);
  const land = hitPulse(s, 0.93, 0.13, 0.1), turn = smoothstep(heartbeat + 0.11, beatAt(14) - 0.05, film);
  // 直立时南瓜下沿离脚底 20.5 像素，交接时正好在雪面上。
  const depth = (20.5 / 16 - 0.27 * brace - 0.52 * push) * (1 - pull) + 0.13 * sink;
  const lean = sway(film) * push;
  const strain = brace * (1 - pull);
  const arm = (side: number) => {
    const grab = hitPulse(s, side > 0 ? 0.22 : 0.16, 0.076, 0.10);
    // 肩高 19.2 像素，肩到枝尖 10.5 像素。支撑时尖端略埋入雪里。
    const plant = deg(Math.asin(clamp((depth - 1.22) / (10.5 / 16), -0.97, 0.8)));
    return {
      raise: lerp(plant + 28 * grab, -53 + 23 * land + (side > 0 ? 49 : 4) * turn, pull),
      swing: 28 + side * 7 + 14 * strain + (side > 0 ? 33 : -8) * turn,
    };
  };
  return (
    <Ink id={5}>
      <SnowGolem
        at={[0.09 * push + 0.28 * pull, -0.15 * pull, ground - depth]} yaw={yaw + 14 * push + 22 * turn}
        armGrowth={lerp(0.02, 1, smoothstep(0.04, 0.19, s))} hurt={{ crack: true }} {...rind}
        pose={{
          squash: -0.09 * land,
          roll: [2 * lean, 6 * strain + 3 * turn, -11 * sink + 4 * lean - 6 * strain],
          pitch: [3 * strain + 3 * turn, 6 * strain + 6 * land, 12 * sink + 10 * brace - 26 * push + 6 * pull + 21 * turn],
          headYaw: 4 * lean + 29 * turn, twist: 9 * turn,
          left: arm(1), right: arm(-1),
        }}
      />
    </Ink>
  );
};

const picture: ShotPicture = {
  content: ({ clock, frame }) => {
    const since = clock.sec - landingSec;
    return (
      <>
        <CreviceSet film={clock.film} frame={frame} />
        {since < 0 ? <FallingHead sec={clock.sec} /> : <Reborn film={clock.film} since={since} />}
        <Ink id={6} weight={0.5} reach={1.5}>
          <Splash at={[-1.3, -0.5, 5.1]} sec={clock.sec} count={22} dir={[1, 0.1, -1]} wide={1.4} speed={[0.4, 2.8]} size={[0.025, 0.075]} gravity={6} life={1.35} colors={powder} from={0.64} seed={12} />
          <Splash at={[0, 0, ground]} sec={since} count={55} dir={[0, 0, 1]} wide={1.5} speed={[1.4, 3.5]} size={[0.025, 0.075]} gravity={10} floor={ground} life={0.66} colors={powder} from={0.33} seed={31} />
          {[-1, 1].map((side) => (
            <Splash key={side} at={[0.08 + side * 0.36, 0, ground]} sec={since - 0.44} count={41} dir={[0.64 * side, 0, 1]} wide={0.72} speed={[1.8, 5.5]} size={[0.035, 0.1]} gravity={9} floor={ground} life={0.83} colors={powder} from={0.18} seed={5 + side} />
          ))}
        </Ink>
      </>
    );
  },
  overlay: ({ clock: { film, sec }, frame, page }) => {
    if (film < heartbeat - 0.08) return null;
    const rise = smoothstep(0.57, 0.9, sec - landingSec);
    const { at, scale } = heartSpot(frame.cam, [-0.96 + 0.23 * rise, 0, 1.58 + 0.44 * rise], page);
    const pop = hitPulse(film, heartbeat, 0.16, 0.08);
    return <Hearts film={film} left={4} at={at} pixel={(scale * 0.36 * (1 + 0.24 * pop)) / 9} tilt={-6} opacity={smoothstep(heartbeat - 0.08, heartbeat, film)} />;
  },
};
export default picture;
