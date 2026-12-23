// 教堂前这一场的整张画面：给场里的秒，画这一刻。各段（段/1-交手 … 段/6-世界斩）只管窗口，画面都在这里。
// 动作用 actionSec（打中停顿），法术用 spellSec（抽空那一小节停住），镜头和特效用原来的秒。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, smoothstep01 } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { Steve } from '@库/角色/史蒂夫.tsx';
import { standPose } from '@库/角色/骨架.tsx';
import { church, ChurchLighting, PinkChurch } from '@库/地点/粉色教堂.tsx';
import { guiScale, YaBoLunHealthBar } from '@库/界面/战斗界面.tsx';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { spellDuration } from '@库/法术/演出/接口.ts';
import { HitBursts } from '@库/特效/打中.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { RevelationCageGlow } from '@库/特效/炼狱结界辉线.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { swordArtFrame } from '@库/特效/拔刀剑剑技/剑技.ts';
import { SwordArtLayer } from '@库/特效/拔刀剑剑技/剑技层.tsx';
import { FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { FightingFox, foxBladeAt } from '../../角色/酒狐.tsx';
import { Monolith, MonolithLink } from '../../物品/黑曜石柱.tsx';
import { ColorTrail } from '../../特效/刀迹.tsx';
import { cutAtSec, WorldSlash } from '../../特效/世界斩.tsx';
import { actionSec, bladeColor, foxGear, foxStateAt, trails } from './动作.ts';
import { casts, spellSec } from './出手表.ts';
import { girlAt, wandTipAt } from './演出.ts';
import { arts, bladeSpark, blue, bursts, impacts, meteorBursts, purple, rainbow, shocks, slashLines, whirl } from './特效表.ts';
import { ForgedBlade, Catalysts, catalystCount, forgeGlows, mergedFor } from './拼刀.tsx';
import { CatalystSlot, CraftingTerminal, HandTerminal } from './终端.tsx';
import { Shaft } from './竖井.tsx';
import { aspect, shotAt } from './镜头.ts';
import { apollyonAt, b, blows, foxAt, healthAt, slashSpot, vanishSec } from './走位.ts';

export const page = { width: 1280, height: 720 } as const;
const slashAt = b(33, 0);
/** 镜头低到这儿就换成地下的画法：贴着地面时顶面已经在近裁剪面以内，晚换一帧会露出天、闪一下白 */
const sunk = groundY + 0.09;

const PlaceRig: React.FC<{ rig: Cam; exposure: number }> = ({ rig, exposure }) => {
  const { camera, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = exposure;
  gl.localClippingEnabled = true;
  placeCamera(camera as THREE.PerspectiveCamera, rig, aspect, { near: 0.05, far: 4000 });
  return null;
};

// ── 人 ──
const heldTerminal = { LeftHandLocator: <HandTerminal /> };
const Fox: React.FC<{ t: number }> = ({ t }) => {
  const a = actionSec(t), s = foxStateAt(a), gear = foxGear(t), charge = smoothstep01(clamp01((t - b(32, 0.3)) / 1.2));
  const fast = t < b(16);
  return (
    <>
      {fast && gear.hold !== 'none' && (
        <Afterimage sec={t} position={(x) => foxAt(actionSec(x))} minSpeed={24} fullSpeed={46} opacity={0.34} tint={t > b(9) ? '#7fe8ff' : '#d9b8ff'} tintMix={0.6}
          render={(x) => { const g = foxStateAt(actionSec(x)); return <FightingFox loc={g.loc} yaw={g.yaw} pose={g.pose} hold={gear.hold} sheaths={false} />; }} />
      )}
      <FightingFox loc={s.loc} yaw={s.yaw} pose={s.pose} {...gear} attach={t >= b(20, 0.2) && t < b(21, 3) ? heldTerminal : undefined} tail={t * 1.4} runes={[t < b(33) ? 0.35 + 0.65 * charge : Math.max(0.25, 1 - (t - b(33)) * 0.3), (1 - easeOutCubic(charge)) * 5]} />
      {trails.map((tr, i) => {
        const weapon = tr.color === bladeColor.infinity ? 'infinity' : 'dual';
        return t < tr.from - 0.02 || t > tr.to + 0.3 ? null : <ColorTrail key={i} sec={t} from={tr.from} to={tr.to} color={tr.color} visibleSec={0.12} bladeAt={(x) => { const g = foxStateAt(actionSec(x)); return foxBladeAt(g.loc, g.yaw, g.pose, tr.hand, weapon) as { root: V3; tip: V3 }; }} />;
      })}
    </>
  );
};
/** 挨打闪红：只有真掉血的那几下闪 */
const hurtAt = (t: number, who: 'her' | 'fox') => blows.reduce((m, x) => (x.kind === 'hurt' && x.who === who && t >= x.t && t < x.t + 0.42 ? 1 : m), t >= slashAt + 0.3 && t < slashAt + 0.9 && who === 'her' ? 1 : 0);
const Apollyon: React.FC<{ t: number }> = ({ t }) => {
  const { pose, ...rest } = girlAt(t);
  // 6-03 环碎了以后直挺挺往后倒
  const fall = clamp01((t - b(35, 2.6)) / (b(36, 1) - b(35, 2.6))) ** 2 * 90, yaw = ((pose.yaw ?? 0) * Math.PI) / 180;
  const body = <GirlYaBoLun {...rest} pose={{ loc: fall > 0 ? [0, 0, 0] : [...pose.loc], yaw: fall > 0 ? 0 : pose.yaw }} holdWand hurt={hurtAt(t, 'her')} />;
  if (t >= vanishSec && t < vanishSec + 0.02) return null;
  if (fall <= 0) return body;
  return <group position={[pose.loc[0], pose.loc[1], pose.loc[2] + 0.25 * Math.sin((fall * Math.PI) / 180)]} rotation={[0, 0, yaw]}><group rotation={[(fall * Math.PI) / 180, 0, 0]}>{body}</group></group>;
};
const steveLying: V3 = [church.dancePos[0] + 1.1, church.dancePos[1] - 5.6, church.dancePos[2] + 0.13];
/** 1-01 教堂里四仰八叉的史蒂夫（同上一部结算舞那个摆法） */
const LyingSteve: React.FC = () => (
  <group position={steveLying} rotation={[0, 0, 2.5 + Math.PI]}><group rotation={[Math.PI / 2, 0, 0]}>
    <Steve pose={{ ...standPose([0, 0, 0]), ground: 0, armR: 0, armRRoll: -80, armL: 0, armLRoll: -80, legL: 0, legLRoll: -28, legR: 0, legRRoll: -28, headPitch: -20, headYaw: 14 }} />
  </group></group>
);

// ── 法术 ──
const landOnGround = (p: readonly number[]): V3 => [p[0]!, p[1]!, groundY];
const lives = casts.map((c) => spellDuration(getSpellMeta(c.id), wandNearCast(c), c.target, c.options).长秒);
function wandNearCast(c: (typeof casts)[number]): V3 {
  const p = apollyonAt(c.sec);
  return [p[0], p[1], p[2] + 1.5];
}
const spellFade = [1.6, 3.6] as const;
const Spells: React.FC<{ t: number }> = ({ t }) => {
  const s = spellSec(t);
  return (
    <>
      {casts.map((c, i) => (s < c.sec || s >= c.sec + lives[i]! || (c.end !== undefined && t >= c.end) ? null : (
        <SpellPerformance key={i} id={c.id} sec={s - c.sec} from={wandTipAt(c.sec)} target={c.target} seed={c.seed} options={c.options} landAt={landOnGround}
          casterFootAt={(age) => apollyonAt(c.sec + age)} wandTipAt={(age) => wandTipAt(c.sec + age)} targetFootAt={(age) => (c.track ? foxAt(c.sec + age) : c.target)} />
      )))}
    </>
  );
};
/** 炼狱结界：她瞬移回来就张开，一直绕着她；世界斩劈到时灭掉 */
const Cage: React.FC<{ t: number }> = ({ t }) => {
  const t0 = b(8, 1);
  if (t < t0 || t >= slashAt + 0.5 || (t >= b(17, 2.6) && t < b(20))) return null;
  const k = easeOutCubic(clamp01((t - t0) / 0.5)), p = apollyonAt(t);
  // 离镜头近的几镜压暗，免得线糊住人
  const close = t >= b(11, 1.7) && t < b(17, 2.6) ? 0.3 : 0.7;
  return <group position={[p[0], p[1], p[2] + 1.1]}><RevelationCageGlow sec={t} radiusFactor={3.4 * k} opacity={close * k * (t < slashAt ? 1 : 1 - (t - slashAt) / 0.5)} thicknessScale={0.4} /></group>;
};

/** 每一刻压暗多少（5-04 抽空、世界斩那一下亮回来）、天转到第几圈（6-04 快进） */
const dimAt = (t: number) => (t < slashAt ? 0.82 * smoothstep01(clamp01((t - b(31, 3.4)) / 0.5)) : 0.82 * Math.exp(-(t - slashAt) * 5));
const turnAt = (t: number) => { const u = clamp01((t - b(37)) / (b(40, 1) - b(37))); return u < 1e-6 ? 0 : 3 * (u * u * (3 - 2 * u)); };
/** 槽里的星空还剩多少 */
const coverAt = (t: number) => 1 - smoothstep01(clamp01((t - b(39, 0)) / (b(40, 2.4) - b(39, 0))));
/** 天上转几圈的时候星空自己流得快 */
const cosmicClock = (t: number) => (t - slashAt) + 6 * turnAt(t);

export const ChurchFight: React.FC<{ t: number }> = ({ t }) => {
  const shot = shotAt(t), rig = shakeCam(shot.cam(t), t, impacts), underground = rig.pos[2] < sunk;
  const dim = dimAt(t), slash = t - slashAt, cut = slash >= cutAtSec, sword = swordArtFrame(arts, t);
  const s = foxStateAt(actionSec(t)), gear = foxGear(t);
  const electric = t >= b(9, 1.1) && t < b(16) ? Math.max(0.35, 1 - Math.abs(t - b(9, 2.4))) : 0;
  const spark = electric > 0 ? (['R', 'L'] as const).flatMap((h) => { const e = foxBladeAt(s.loc, s.yaw, s.pose, h); return bladeSpark(e.root, e.tip, t, h === 'R' ? purple : blue, electric); }) : [];
  const lights: FxLight[] = [
    ...bursts.flatMap((p) => (t >= p.sec && t < p.sec + 0.8 ? [{ at: p.light.at, color: p.light.color, intensity: p.light.peak * Math.exp(-(t - p.sec) / p.light.decaySec), distance: p.light.distance }] : [])), ...sword.lights,
    ...(t >= b(26) && t < b(30, 2) ? [{ at: [slashSpot[0] + 1.6, slashSpot[1] - 0.4, groundY + 2] as V3, color: '#c9a4ff', intensity: 9 + 40 * Math.exp(-Math.abs(t - b(30)) * 6), distance: 14 }] : []),
    ...(t >= b(9, 1) && t < b(10) ? [{ at: [s.loc[0], s.loc[1], groundY + 0.3] as V3, color: '#5cffd8', intensity: 7 * Math.min(1, (t - b(9, 1)) * 6), distance: 12 }] : []),
    ...(t >= b(32) && t < slashAt ? [{ at: [slashSpot[0] + 1.5, slashSpot[1] + 0.9, groundY + 1.1] as V3, color: '#cdbcff', intensity: 9, distance: 7 }] : []),
  ];
  // 结界的红光照着她：她一身黑，站在暗的基岩和树干前面不打光就认不出人
  const her = apollyonAt(t);
  if (t >= b(8, 1) && t < slashAt) lights.push({ at: [her[0] - 1.6, her[1] - 1.4, her[2] + 2.4], color: '#ff8a6a', intensity: 14, distance: 8 });
  const inChurch = t < b(1), monolithSec = t;
  const split = clamp01((t - b(35, 1)) / 0.7);
  return (
    <AbsoluteFill>
      <ThreeCanvas width={page.width} height={page.height} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
        <FieldSky dim={underground && slash < 0 ? 0.9 : dim} turn={turnAt(t)} sec={t} />
        <PlaceRig rig={rig} exposure={fieldExposure} />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ShockDistortion sec={t} shocks={shocks} drawsScene={false} />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <ChurchField cut={cut} />
          <PinkChurch hide={doorHide} />
          {inChurch && <ChurchLighting />}
          {inChurch && <LyingSteve />}
          <Shaft open={underground && slash < 0} />
          {(underground || slash > 0) && (
            <group position={[pillar.x, -pillar.z, pillar.y]}>
              <Monolith sec={monolithSec} split={split} />
              <pointLight position={[-1.4, -1.2, 2.2]} color="#a45cff" intensity={40} distance={16} decay={1.6} />
            </group>
          )}
          {t >= b(16) && slash < 2.4 && <MonolithLink from={[pillar.x, -pillar.z, pillar.y + pillar.height]} to={[apollyonAt(t)[0], apollyonAt(t)[1], apollyonAt(t)[2] + 0.4]} sec={t} strength={underground || slash > 0 ? 1 : 0} />}
          {underground && slash < 0 && <pointLight position={[rig.pos[0], rig.pos[1], rig.pos[2] + 0.3]} color="#d8b6ff" intensity={16 * smoothstep01(clamp01((groundY - rig.pos[2]) / 1.4))} distance={13} decay={1.4} />}
          <Fox t={t} />
          <Apollyon t={t} />
          <Cage t={t} />
          {/* 法术自己的面片、弹体认 nearFadeContext，借来的原版粒子认 ParticleNearFade，两个都要给，不然贴着镜头的一团烟会糊满整屏 */}
          <ParticleNearFade.Provider value={spellFade}><nearFadeContext.Provider value={spellFade}><Spells t={t} /></nearFadeContext.Provider></ParticleNearFade.Provider>
          <Catalysts t={t} />
          <ForgedBlade t={t} />
          {slash >= 0 && <WorldSlash sec={slash} cover={coverAt(t)} clock={cosmicClock(t)} />}
          <SwordArtLayer frame={sword} />
          <ParticleNearFade.Provider value={[2.4, 4.6]}><HitBursts plans={[...bursts, ...meteorBursts]} sec={t} cam={rig} /></ParticleNearFade.Provider>
          <GlowQuads items={[...slashLines(t), ...whirl(t), ...spark, ...forgeGlows(t), ...rainbow(t)]} />
          <FxLightPool lights={lights} />
        </group>
      </ThreeCanvas>
      {t >= b(1) && (t < b(16, 2.3) || (t >= b(17) && t < b(17, 1.6))) && <YaBoLunHealthBar width={page.width} s={guiScale} healthRatio={healthAt(t)} opacity={clamp01((t - b(1)) / 0.2)} />}
      {t >= b(33) && t < b(36, 1.7) && <YaBoLunHealthBar width={page.width} s={guiScale} healthRatio={healthAt(t)} />}
      {gear.hold === 'none' && <CraftingTerminal t={t} width={page.width} height={page.height} />}
      {t >= b(24) && t < b(26) && <CatalystSlot t={t} width={page.width} height={page.height} arrived={catalystCount(t)} merged={mergedFor(t)} />}
    </AbsoluteFill>
  );
};
/** 正门的门扇收起来，镜头和人能从门洞过 */
const doorHide = [[41.9, -75.1, 9.05, 45.1, -73.9, 12.2]];
