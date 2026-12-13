// 与《借刀》相同，先在场景里画受光碎屑、星芒，再做一次接触折射和最后一道黑白后期。
// 四界已有全景 HDR 泛光、地层抛射和热云，无需重复开启夜幕泛光层、原版白烟或第二个爆心。
import { useMemo } from 'react';
import { gameToScene } from '@engine/core/坐标.ts';
import { fovToLens, type Cam } from '@engine/core/机位.ts';
import { deg } from '@engine/core/数学.ts';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { anchor, shots, type Realm } from './地形.ts';
import { Fallout, crownShock, fallingLights } from './天降.tsx';
import { landings, landingInk, landingLights, landingShocks, type LandingInk } from './落地计划.ts';

function view(realm: Realm, sec: number): Cam {
  const { eye, target, fov, roll } = shots(realm, sec);
  return { pos: gameToScene(eye), tgt: gameToScene(target), lens: fovToLens(fov, 16 / 9), roll: deg(roll) };
}

export function LandingFlash({ realm, sec, invert = true }: { realm: Realm; sec: number; invert?: LandingInk }) {
  const hit = landings[realm];
  const shocks = useMemo(() => [crownShock(realm), ...landingShocks(realm, anchor(realm))], [realm]);
  const visible = sec >= hit.sec - 1e-6 && sec < hit.end;
  const lights = [...fallingLights(realm, sec), ...landingLights(realm, sec)];
  // 阶段外不占灯位，命中前后保持同样的数量，避免主击时重编所有受光材质。
  if (!visible && lights.length === 0 && (sec < hit.sec - .28 || sec >= hit.end)) return null;
  return <>
    <FxLightPool lights={lights} size={5} />
    <Fallout realm={realm} sec={sec} />
    {visible && <group rotation={[-Math.PI / 2, 0, 0]}>
      <ParticleNearFade.Provider value={[.82, 2.45]}>
        <HitBursts plans={[hit]} sec={sec} cam={view(realm, sec)} bloom={false} smoke={false} />
      </ParticleNearFade.Provider>
    </group>}
    <ShockDistortion sec={sec} shocks={shocks} drawsScene={false} />
    <InvertFlash state={landingInk(realm, sec, invert)} />
  </>;
}
