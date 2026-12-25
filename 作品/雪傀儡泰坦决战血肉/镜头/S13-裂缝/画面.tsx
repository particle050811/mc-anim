// 血浪打散旧身体，只有裂了的南瓜掉进积雪。先伸出手撑住，再把新身体从雪里拔出来。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../../演出/画布.tsx';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt, hitPulse } from '../../演出/节拍.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { CarvedHead, SnowGolem } from '../../角色/雪傀儡.tsx';
import { createBlockMaterial } from '../../角色/方块材质.ts';
import { CreviceSet } from '../../生物/布景/地缝.tsx';
import { Splash, Swarm } from '../../生物/方块群.tsx';
import { anchor, emerge, ground, pressBeat, riseAt, yaw } from './动作.ts';
import { falling, heartbeat, landingSec } from './镜头.ts';

const powder = [new THREE.Color('#f3faff'), new THREE.Color('#c3daf8')];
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

/** 枝尖压出两小撮粉雪。腰从积雪里出来时先顶起一圈雪壳，再把碎块推向两边。 */
const LooseSnow: React.FC<{ sec: number }> = ({ sec }) => {
  const fromBeat = (beat: number) => sec - (beatAt(13, beat) - beatAt(13));
  const burst = fromBeat(3.5);
  if (burst < -0.32) return null;
  return (
    <Ink id={9} weight={0.45} reach={1.1}>
      {[-1, 1].map((side) => {
        const [x, y] = anchor(side);
        const contact = fromBeat(pressBeat(side));
        return (
          <React.Fragment key={side}>
            <Splash at={[x, y, ground]} sec={contact} count={12} dir={[side * 0.6, -0.15, 1]} wide={0.8} speed={[0.6, 1.8]} size={[0.018, 0.051]} gravity={12} floor={ground} life={0.39} colors={powder} from={0.08} seed={14 + side} />
            <Splash at={[0.08 + side * 0.36, -0.11, ground]} sec={burst} count={28} dir={[0.68 * side, 0, 1]} wide={0.78} speed={[1.4, 3.8]} size={[0.025, 0.083]} gravity={9} floor={ground} life={0.7} colors={powder} from={0.18} seed={5 + side} />
          </React.Fragment>
        );
      })}
      <Swarm max={32} shadow write={(put) => {
        for (let i = 0; i < 32; i++) {
          const r = (k: number) => hash2(i, 982, k);
          const side = i % 2 ? 1 : -1, t = burst - 0.06 * r(1);
          const out = smoothstep(-0.32, -0.06, t), scatter = smoothstep(0, 0.27 + 0.17 * r(2), t);
          const wide = 0.045 + 0.095 * r(3);
          const h = wide * (0.55 + 0.6 * r(4));
          const x = (0.31 + 0.11 * r(5) + 0.42 * scatter * r(6)) * side + 0.08;
          const y = -0.48 + 0.65 * r(7) - 0.26 * scatter * r(8);
          const z = ground - h + out * h * (1.3 - 0.38 * scatter) + Math.max(0, t * (0.6 + r(9)) - 5 * t * t);
          put([x, y, z], [wide, wide, h], powder[i % 3 ? 0 : 1]!);
        }
      }} />
    </Ink>
  );
};

const picture: ShotPicture = {
  content: ({ clock, frame }) => {
    const since = clock.sec - landingSec;
    return (
      <>
        <CreviceSet film={clock.film} frame={frame} />
        {since < 0 ? <FallingHead sec={clock.sec} /> : (
          <Ink id={5}>
            <SnowGolem {...emerge(clock.film, since)} hurt={{ crack: true }} {...rind} />
          </Ink>
        )}
        <Ink id={6} weight={0.5} reach={1.5}>
          <Splash at={[-0.86, -0.25, 2.74]} sec={clock.sec} count={22} dir={[1, 0.1, -1]} wide={1.4} speed={[0.4, 2.8]} size={[0.025, 0.075]} gravity={8} life={0.71} colors={powder} from={0.64} seed={12} />
          <Splash at={[0, 0, ground]} sec={since} count={55} dir={[0, 0, 1]} wide={1.5} speed={[1.4, 3.5]} size={[0.025, 0.075]} gravity={10} floor={ground} life={0.66} colors={powder} from={0.33} seed={31} />
        </Ink>
        <LooseSnow sec={clock.sec} />
      </>
    );
  },
  overlay: ({ clock: { film }, frame, page }) => {
    if (film < heartbeat - 0.08) return null;
    const { brace, push, pull } = riseAt(film);
    const { at, scale } = heartSpot(frame.cam, [-0.95 + 0.22 * pull, 0, 0.96 + 0.13 * brace + 0.37 * push + 0.11 * pull], page);
    const pop = hitPulse(film, heartbeat, 0.16, 0.08);
    return <Hearts film={film} left={4} at={at} pixel={(scale * (0.31 + 0.05 * pull) * (1 + 0.17 * pop)) / 9} tilt={-6} opacity={smoothstep(heartbeat - 0.08, heartbeat, film)} />;
  },
};
export default picture;
