// S19b 缠臂：两根触手勒着泰坦的腰，一根缠着左臂往右下拽；冰从梢头倒着往根上爬，远处那截还是红的。第 4 拍缠手臂那根碎成冰渣，手臂猛地甩上去。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, linearstep, smoothstep } from '@engine/core/数学.ts';
import { titanMatrices } from '../../角色/泰坦骨架.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { FrostRays, IceBurst } from '../../冰雪/碎冰.tsx';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { coilPath, Tentacle } from '../../血肉/触手.tsx';
import { allLit, eyeBeat, spot } from '../主角.tsx';
import { boundAt, breakAt, squeezeAt, stand, titanAt } from './动作.ts';

const on = (m: THREE.Matrix4, p: V3) => new THREE.Vector3(...p).applyMatrix4(m).toArray() as V3;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const burst = film - breakAt, held = Math.min(film, breakAt);
    // 缠腰的跟着身子走，缠手臂的停在挣开那一刻
    const body = titanMatrices(stand, titanAt(film)), arm = titanMatrices(stand, boundAt(held)).left!.forearm;
    const elbow = on(arm, [1, 1, 1]), wrist = on(arm, [1, 1, 11.5]);
    const freed = smoothstep(0, 0.1, burst), lit = eyeBeat(film) + 0.4 * freed, squeeze = squeezeAt(film);
    // 挣开前先崩出裂缝，拍上炸散
    const shatter = 0.17 * clamp01((burst + 0.22) / 0.2) + 0.83 * linearstep(0.02, 0.68, burst);
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanAt(film)} glow={{ ...allLit(lit), mouth: spot(lit * lerp(0.7, 1.15, freed)) }} crumbs={{ film, wind: [6, 0], count: burst > 0 ? 14 : 8 }} />
        <FleshBody film={film} stage="battle" watch={[0, 0, 40]} />
        <Tentacle film={film} ink={20} seed={11} radius={[2.9, 1]} cell={1.1} spikes={0.7} freeze={linearstep(0.1, 1.3, sec) * 0.62} path={coilPath(film, [70, 10, 2], { from: on(body.lower, [0, 0, 8.5]), to: on(body.lower, [0, 0, 16.5]), radius: 12.4 - 0.5 * squeeze }, { thick: 2, turns: 1.35, start: 20, cell: 1.1, grip: 0.03 })} belly={[-1, 0, 0]} />
        <Tentacle film={film} ink={21} seed={12} radius={[2.4, 0.8]} cell={1} spikes={0.7} freeze={linearstep(0, 1.1, sec) * 0.7} path={coilPath(film, [66, 30, 22], { from: on(body.upper, [0, 0, 1.6]), to: on(body.upper, [0, 0, 6.4]), radius: 9.9 - 0.4 * squeeze }, { thick: 1.6, turns: 1.15, start: 60, cell: 1, grip: 0.03 })} belly={[-1, 0, 0]} />
        <Tentacle film={held} ink={22} seed={13} radius={[2.5, 0.8]} cell={0.9} spikes={0.6} freeze={linearstep(0.02, 0.6, sec)} shatter={shatter} path={coilPath(held, [62, -20, 0], { from: wrist, to: elbow, radius: 1.5 }, { thick: 1.3, turns: 2.1, start: 250, cell: 0.9, grip: 0.03 })} belly={[-1, 0, 0]} />
        <IceBurst at={wrist} sec={burst} dir={[0.95, -0.35, 0]} spread={0.6} count={120} speed={[18, 80]} size={[0.3, 2.2]} from={4} gravity={16} seed={41} />
        <FrostRays at={wrist} sec={burst} radius={22} size={1.4} life={0.45} rays={24} />
        <Spindrift at={[0, -20, 2]} film={film} span={46} height={16} size={0.16} swirl={5} count={700} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
