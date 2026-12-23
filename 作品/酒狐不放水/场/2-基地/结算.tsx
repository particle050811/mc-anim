// 8 结算：基地崖顶的庭院。尖啸方尖碑激活，镜头从碑顶顺着四层头骨落到最底下那个头：亚波伦活埋顶替；然后酒狐在碑前跳上一部那支舞，史蒂夫躺在旁边的女仆床上。
// 用户 12-22：「把最底下那一层的某个头换掉就好了」，人埋在地里、头露在原来那个头的位置，翅膀都在，头会转，表示还活着；酒狐的舞和上一部最后那支差不多。
import React from 'react';
import { fovToLens, rigSpline, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutCubic, lerp } from '@engine/core/数学.ts';
import { rad } from '@engine/core/数学.ts';
import { BedrockModelView } from '@engine/model/基岩模型.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { standPose } from '@库/角色/骨架.tsx';
import { Steve } from '@库/角色/史蒂夫.tsx';
import { JIUHU } from '@库/角色/九胡.tsx';
import { MaidBed } from '@库/物品/女仆床.tsx';
import { maidBedSurfaceHeight } from '@库/物品/床尺寸.ts';
import { ShriekRings } from '@库/特效/尖啸声波.tsx';
import { foxModelData } from '../../角色/酒狐.tsx';
import { foxDance } from '../../角色/酒狐舞.ts';
import { level, obelisk } from '../../地点/基地/布局.ts';
import { buriedSkull } from '../../地点/基地/神社.ts';
import { BaseCanvas, page } from './画布.tsx';
import timeline from './时间线.ts';

const ground = level.court + 1, cell = (x: number, z: number, y = ground): V3 => [x + 0.5, -(z + 0.5), y];
const top = cell(obelisk.x, obelisk.z, ground + 4), buried = cell(buriedSkull.x, buriedSkull.z);
const foxSpot: V3 = [buried[0] - 1.5, buried[1] - 4.6, ground], bedHead: V3 = [buried[0] + 3.2, buried[1] - 3.7, ground];
/** 脚离地多深：下巴正好在地面上，露出来的头和旁边那排头骨一样高 */
const buriedDepth = 1.2;
const danceAt = timeline.events.dance.sec;

const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, page.width / page.height), roll });
/** 她的头：先慢慢转过来瞪镜头，然后跟着酒狐左右转，时不时不服气地抬一下 */
const headTurn = (t: number): V3 => {
  const wake = clamp01((t - 1.5) / 0.35), follow = clamp01((t - danceAt) / 0.6);
  return [lerp(16, -4 + 5 * Math.sin(t * 1.9), wake), lerp(-34 * (1 - wake) + 10 * wake, 26 * Math.sin((t - danceAt) * 2.23), follow), 5 * Math.sin(t * 2.7) * follow];
};
const shots: readonly { from: number; cam: (t: number) => Cam }[] = [
  { from: 0, cam: (t) => rigSpline([
    [0, cam([top[0] + 3.4, top[1] - 5.4, top[2] + 2.4], [top[0], top[1], top[2] + 0.9], 50)],
    [1.05, cam([top[0] + 2.5, buried[1] - 3.6, top[2] - 0.6], [top[0], buried[1] + 1.6, top[2] - 1.8], 50)],
    [1.9, cam([buried[0] + 1, buried[1] - 2.7, ground + 0.75], [buried[0], buried[1], ground + 0.5], 46)],
    [danceAt + 0.05, cam([buried[0] + 0.8, buried[1] - 2.3, ground + 0.62], [buried[0], buried[1], ground + 0.5], 44)],
  ], t, { endMode: '停' }) },
  { from: danceAt, cam: (t) => { const k = clamp01((t - danceAt) / 5.6); return cam([buried[0] - 0.1, buried[1] - lerp(9.2, 8.4, k), ground + 1.45], [buried[0] + 0.1, buried[1] - 2, ground + 1.05], 40); } },
  { from: danceAt + 5.55, cam: (t) => { const k = clamp01((t - danceAt - 5.55) / 2.1); return cam([buried[0] + lerp(1.5, 1.2, k), buried[1] - 2.7, ground + 0.55], [buried[0] - 0.2, buried[1], ground + 0.5], 46, -4); } },
  { from: danceAt + 7.65, cam: (t) => { const k = easeInOutCubic(clamp01((t - danceAt - 7.65) / 6.4)); return cam([foxSpot[0] + lerp(-0.9, 1.5, k), foxSpot[1] - lerp(3.6, 5.6, k), ground + lerp(0.7, 1.5, k)], [foxSpot[0] + lerp(0.3, 2.1, k), foxSpot[1] + 1.5, ground + lerp(1.15, 1.1, k)], 50); } },
];
const camAt = (t: number) => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!.cam(t); };

/** 仰躺：两手摊在身侧，头枕床头 */
const resting = { ...standPose([0, 0, 0]), ground: 0, armR: 6, armRRoll: -14, armL: 6, armLRoll: -14, legR: 0, legRRoll: -4, legL: 0, legLRoll: -4, headPitch: -8, headYaw: 0 };

export const Settlement: React.FC<{ t: number }> = ({ t }) => (
  <BaseCanvas rig={camAt(t)} mood="day" sec={t}>
    <ShriekRings p={top} sec={t - 0.12} scale={2.4} rise={1.6} glow={1.6} />
    <pointLight position={[top[0], top[1] - 0.8, top[2] + 1.4]} color="#5ff2e4" intensity={26 * Math.exp(-((t - 0.12) % 1) * 1.4) * (t < 4 ? 1 : 0.25)} distance={14} decay={1.6} />
    <pointLight position={[buried[0] + 0.5, buried[1] - 1.6, ground + 1]} color="#ffd9b0" intensity={3.2} distance={4} decay={1.4} />
    <GirlYaBoLun pose={{ loc: [buried[0], buried[1], ground - buriedDepth], yaw: 180 }} sec={t} bonePose={{ Head: { rot: [...headTurn(t)] } }} />
    <group position={foxSpot} rotation={[0, 0, rad(180)]}>
      <BedrockModelView model={foxModelData} scale={JIUHU.scale} pose={foxDance(t - danceAt)} />
    </group>
    <MaidBed 位={bedHead} facing="east" />
    <group position={[bedHead[0] - 1.36, bedHead[1], ground + maidBedSurfaceHeight + 0.13]} rotation={[0, 0, Math.PI / 2]}>
      <group rotation={[Math.PI / 2, 0, 0]}><Steve pose={resting} /></group>
    </group>
  </BaseCanvas>
);
