// 血浪打散旧身体，只有裂了的南瓜掉进积雪。先伸出手撑住，再把新身体从雪里拔出来。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, deg, easeOutCubic, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { Ink } from '../../演出/画布.tsx';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt, hitPulse } from '../../演出/节拍.ts';
import { sway } from '../../演出/摆动.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { CarvedHead, SnowGolem } from '../../角色/雪傀儡.tsx';
import { createBlockMaterial } from '../../角色/方块材质.ts';
import { CreviceSet } from '../../生物/布景/地缝.tsx';
import { Splash } from '../../生物/方块群.tsx';
import { falling, ground, heartbeat, landingSec, riseAt } from './镜头.ts';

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
      <group position={[x, y, z]} rotation={[rad(-14 * spin), rad(-68 * spin), rad(yaw + 47 * spin), 'ZXY']}>
        <group position={[0, 0, -5 / 16]} scale={10 / 16}>
          <CarvedHead material={skin} cracked />
        </group>
      </group>
    </Ink>
  );
};

/** 第二拍接触雪面。落入雪里的南瓜不换位置，两只手破雪后先按住雪面，撑到够不着地才松手。 */
const Reborn: React.FC<{ film: number; since: number }> = ({ film, since: s }) => {
  // 入雪后只让雪粒落，南瓜保持歪斜约 0.45 秒。醒来时先抬脸再撑腰，身体不能在落地那一刻弹回去。
  const { brace, push, pull } = riseAt(film);
  const sink = smoothstep(0, 0.085, s) * (1 - brace);
  const headUp = smoothstep(beatAt(13, 2.79), beatAt(13, 3.11), film);
  const turn = smoothstep(beatAt(13, 4.15), beatAt(14) - 0.02, film);
  const strain = hitPulse(film, beatAt(13, 3.23), 0.19, 0.16);
  const release = smoothstep(beatAt(13, 3.42), beatAt(13, 3.69), film);
  // 直立时南瓜下沿离脚底 20.5 像素，交接时正好在雪面上。
  // 下沉先快后慢，承接坠落的速度，脑袋在雪里歪到一边时才停住。
  const buried = 20.5 / 16;
  const dent = 0.105 * easeOutCubic(s / 0.085) * (1 - brace);
  const depth = buried + dent - 0.2 * brace - 0.54 * push - (buried - 0.74) * pull + 0.035 * strain * (1 - pull);
  const lean = sway(film) * release;
  const arm = (side: number) => {
    const grab = hitPulse(film, beatAt(13, side > 0 ? 2.92 : 2.85), 0.066, 0.104);
    // 支撑时肩膀放平，只低头蓄力。按肩高和枝长反解角度，枝尖压进雪里两厘米，手离雪后才带动躯干侧倾。
    const plant = deg(Math.asin(clamp((depth - 19.2 / 16 - 0.02) / (10.5 / 16), -0.93, 0.8)));
    return {
      raise: lerp(plant + 28 * grab, -55 + 8 * pull + (side > 0 ? 47 : 4) * turn, release),
      swing: 38 + side * 5 - 22 * push + 14 * pull + (side > 0 ? 33 : -8) * turn,
    };
  };
  return (
    <Ink id={5}>
      <SnowGolem
        at={[0.09 * release + 0.28 * pull, -0.15 * pull, ground - depth]} yaw={yaw + 14 * pull + 22 * turn}
        armGrowth={lerp(0.02, 1, smoothstep(beatAt(13, 2.68), beatAt(13, 2.93), film))} hurt={{ crack: true }} {...rind}
        pose={{
          squash: -0.035 * hitPulse(film, beatAt(13, 4), 0.13, 0.12),
          roll: [2 * lean, 4 * turn, 13 * sink + 4 * lean - 5 * strain],
          pitch: [3 * turn, 3 * turn, 10 * sink - 4 * headUp + 15 * strain - 9 * push + 24 * turn],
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
          <Splash at={[-0.86, -0.25, 2.74]} sec={clock.sec} count={22} dir={[1, 0.1, -1]} wide={1.4} speed={[0.4, 2.8]} size={[0.025, 0.075]} gravity={8} life={0.71} colors={powder} from={0.64} seed={12} />
          <Splash at={[0, 0, ground]} sec={since} count={55} dir={[0, 0, 1]} wide={1.5} speed={[1.4, 3.5]} size={[0.025, 0.075]} gravity={10} floor={ground} life={0.66} colors={powder} from={0.33} seed={31} />
          {[-1, 1].map((side) => (
            <Splash key={side} at={[0.08 + side * 0.36, 0, ground]} sec={clock.sec - (beatAt(13, 3.5) - beatAt(13))} count={41} dir={[0.64 * side, 0, 1]} wide={0.72} speed={[1.5, 4.2]} size={[0.035, 0.1]} gravity={9} floor={ground} life={0.77} colors={powder} from={0.18} seed={5 + side} />
          ))}
        </Ink>
      </>
    );
  },
  overlay: ({ clock: { film }, frame, page }) => {
    if (film < heartbeat - 0.08) return null;
    const { brace, push, pull } = riseAt(film);
    const { at, scale } = heartSpot(frame.cam, [-0.95 + 0.22 * pull, 0, 0.96 + 0.13 * brace + 0.46 * push + 0.47 * pull], page);
    const pop = hitPulse(film, heartbeat, 0.16, 0.08);
    return <Hearts film={film} left={4} at={at} pixel={(scale * (0.31 + 0.05 * pull) * (1 + 0.17 * pop)) / 9} tilt={-6} opacity={smoothstep(heartbeat - 0.08, heartbeat, film)} />;
  },
};
export default picture;
