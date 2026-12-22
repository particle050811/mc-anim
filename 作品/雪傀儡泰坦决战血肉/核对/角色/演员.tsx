// 各镜里小雪傀儡和泰坦怎么摆（舞台坐标，原样搬进 镜头/<名>/画面.tsx 的 content 就能用）。敌人、地形、特效归别人，这里不画。
import type React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import type { GlowSpot } from '../../角色/方块材质.ts';
import { bitePose, facePose, fallenPose, openArmsPose, reachPose, throwPose, titanFall, titanHold, titanIdle, titanPress, titanPush, titanRaise, titanUnleash, walkPose, type Stand } from '../../角色/姿势.ts';
import { HalfBuriedHead } from '../../角色/半埋南瓜.tsx';
import { SnowGolem, type PumpkinGlow } from '../../角色/雪傀儡.tsx';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { battleMountain } from '../../地点/舞台表.ts';
import { accent } from '../../手书/卡点.ts';
import type { SceneProps } from '../../手书/放映.tsx';
import { Ink } from '../../手书/画布.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { walkX } from '../../镜头/漫行机位.ts';
import { innerGlow } from '../../镜头/S15-吃下/镜头.ts';
import { eyeGlow } from '../../镜头/S16-亮眼/镜头.ts';
import { pressAt } from '../../镜头/S20b-光束/镜头.ts';
import { emberAt } from '../../镜头/S25-雪山/镜头.ts';

const ice = '#8fe9ff';
const lamp = (k: number, color = ice): GlowSpot => ({ k, color });
/** 三处一样亮 */
export const allLit = (k: number, color = ice): PumpkinGlow => ({ left: lamp(k, color), right: lamp(k, color), mouth: lamp(k * 0.8, color) });
/** 眼里的光逐拍跳一下 */
const pulse = (film: number, base = 0.85) => base + 0.25 * accent(film);

const [cx, , cz] = battleMountain.crown;

// 朝向挑过：主光从镜头左后方来，品红只在右后方，正脸朝镜头一侧，正面才是干净的白
export const s17Stand: Stand = { at: [0, 0, 0], yaw: 12 };
export const s19Stand: Stand = { at: [0, 0, 0], yaw: 24 };
export const s20Stand: Stand = { at: pressAt, yaw: 48 };
export const s22Stand: Stand = { at: pressAt, yaw: 14 };
/** S23b 抱着眼睛：站在眼睛左后方，脸斜对镜头，剩下的左臂从画面右边绕过来 */
export const s23Stand: Stand = { at: [cx - 20, 17, cz - 37], yaw: 38 };
export const s23Ball: { center: V3; radius: number } = { center: [cx, 0, cz], radius: 6 };
/** S25 山顶那颗南瓜（舞台坐标） */
export const s25Head: V3 = [6, 206, 112];

const Golem: React.FC<React.ComponentProps<typeof SnowGolem>> = (props) => (
  <Ink id={5} weight={1} reach={2}>
    <SnowGolem {...props} />
  </Ink>
);

export const actors: Record<string, React.FC<SceneProps>> = {
  'S01-净雪': ({ clock }) => <Golem at={[walkX(clock, beatAt(1)), 0, 0]} yaw={90} pose={walkPose(clock.film)} />,
  'S05-肉畜': ({ clock }) => <Golem at={[0, 0, 0]} yaw={180} pose={facePose(clock.film)} />,
  'S11-一颗雪球': ({ clock }) => <Golem at={[-0.35, 0.35, 0]} yaw={176} pose={throwPose(clock.film, clock.film - clock.sec + 0.3)} />,
  'S12-血浪': ({ clock }) => <Golem at={[0, 0, 0]} yaw={180} pose={openArmsPose(clock.film, smoothstep(0, 0.3, clock.sec))} />,
  'S13-裂缝': ({ clock }) => <Golem at={[-0.5, 0, -0.27]} yaw={8} pose={fallenPose(clock.film, smoothstep(beatAt(13, 3), beatAt(13, 3) + 0.35, clock.film))} hurt={{ crack: true, bite: true }} />,
  'S14-双果': ({ clock }) => <Golem at={[-1.62, 0.3, -0.3]} yaw={90} pose={reachPose(clock.film, smoothstep(0.2, 1.1, clock.sec))} hurt={{ crack: true, bite: true }} hold={0.8} />,
  'S15-吃下': ({ clock }) => {
    const g = innerGlow(clock.film);
    const green = lamp(0.15 + g, '#6dff8e'), violet = lamp(0.15 + g, '#b06bff');
    return <Golem at={[-0.05, 0, 0]} yaw={52} pose={bitePose(clock.film, [beatAt(15, 1), beatAt(15, 3)])} hurt={{ crack: true, bite: true }} gain={0.8} hold={0.92} glow={{ left: green, right: violet, mouth: lamp(0.2 + g, '#d8ffc0'), crack: lamp(0.8 * g, '#b06bff') }} />;
  },
  'S16-亮眼': ({ clock }) => {
    const g = eyeGlow(clock.film);
    const stand: Stand = { at: [0, 0, 0], yaw: 0 };
    // 画面左边那只先亮：迎面看是它的右眼
    return <SnowTitan at={stand.at} yaw={stand.yaw} pose={{ ...titanIdle(clock.film, stand, { amount: 0.4 }) }} glow={{ right: lamp(g.left), left: lamp(g.right), mouth: lamp(g.mouth * 0.8) }} />;
  },
  'S17-泰坦': ({ clock }) => <SnowTitan at={s17Stand.at} yaw={s17Stand.yaw} pose={titanUnleash(clock.film, s17Stand)} glow={allLit(pulse(clock.film))} crumbs={{ film: clock.film, wind: [6, 0] }} />,
  'S18a-对峙': ({ clock }) => {
    const stand: Stand = { at: [0, 0, 0], yaw: 72 };
    return <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanRaise(clock.film, stand, 'right', smoothstep(beatAt(18, 2) - 0.12, beatAt(18, 2) + 0.05, clock.film))} glow={allLit(pulse(clock.film))} />;
  },
  'S18b-环冰': ({ clock }) => {
    const stand: Stand = { at: [0, 0, 0], yaw: 40 };
    return <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanPush(clock.film, stand, 'left', battleMountain.crown, 1)} glow={allLit(pulse(clock.film))} crumbs={{ film: clock.film, wind: [6, 0] }} />;
  },
  'S19b-缠臂': ({ clock }) => {
    const base = titanIdle(clock.film, s19Stand);
    const pull = accent(clock.film);
    return <SnowTitan at={s19Stand.at} yaw={s19Stand.yaw} pose={{ ...base, pitch: [2, 3, 8], headYaw: 12, left: { ...base.left!, hand: [23 - 2 * pull, -10, 33 + 1.5 * pull], point: [0.5, -0.4, 0.8], spread: 1, curl: 0.4 } }} glow={allLit(pulse(clock.film))} crumbs={{ film: clock.film, wind: [6, 0] }} />;
  },
  'S20b-光束': ({ clock }) => (
    <SnowTitan at={s20Stand.at} yaw={s20Stand.yaw} pose={titanPress(clock.film, s20Stand, 'left', [cx - 14, 6, cz - 2], [-1, -0.1, 0.1])} damage={{ chest: lerp(0.3, 1, clock.k) }} ember={lamp(1, '#ff5ac0')} glow={allLit(pulse(clock.film))} crumbs={{ film: clock.film, count: 14, wind: [-6, 0] }} />
  ),
  'S22b-炸断': ({ clock }) => {
    const base = titanIdle(clock.film, s22Stand, { amount: 1.4 });
    return <SnowTitan at={s22Stand.at} yaw={s22Stand.yaw} pose={{ ...base, pitch: [-1, -1, 9], headYaw: 10 }} damage={{ broken: true }} cracked={1.9} ember={lamp(1, '#ff7ac8')} glow={{ ...allLit(0.9, '#bff3ff'), crack: lamp(1.2, '#c9f5ff') }} crumbs={{ film: clock.film, count: 16, kick: 1.6 }} />;
  },
  'S23a-独臂': ({ clock }) => {
    const stand: Stand = { at: pressAt, yaw: 82 };
    return <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanFall(clock.film, stand, clamp01((clock.film - beatAt(23, 2)) / 0.62), 'left')} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={lamp(0.6, '#ff7ac8')} glow={{ ...allLit(0.8), crack: lamp(1) }} crumbs={{ film: clock.film, count: 12 }} />;
  },
  'S23b-抱住': ({ clock }) => {
    const k = 1 - 0.6 * clock.k;
    return <SnowTitan at={s23Stand.at} yaw={s23Stand.yaw} pose={titanHold(clock.film, s23Stand, s23Ball.center, s23Ball.radius, 'left')} damage={{ broken: true, chest: 0.5 }} cracked={1.5} ember={lamp(0.35 * k, '#ff7ac8')} glow={{ ...allLit(0.8 * k), crack: lamp(0.7 * k) }} />;
  },
  'S25-雪山': ({ clock }) => <HalfBuriedHead at={s25Head} yaw={-14} size={1.15} glow={clamp01(emberAt(clock.sec))} />,
};
