// 教堂前这一场的整张画面：给场里的秒，画这一刻。各段只管窗口，画面都在这里；谁在哪、出什么招在 戏/，拼起来在 全场.ts。
// 酒狐的动作用 actionSec（打中停顿），她的动作用 herSec，没主的东西（花瓣、烟、法术、结界、流光）用 stillSec（全场定住、抽空那一小节停住），镜头和剑技用原来的秒。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { Steve } from '@库/角色/史蒂夫.tsx';
import { standPose } from '@库/角色/骨架.tsx';
import { PinkChurch } from '@库/地点/粉色教堂.tsx';
import { guiScale, YaBoLunHealthBar } from '@库/界面/战斗界面.tsx';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { spellDuration } from '@库/法术/演出/接口.ts';
import { HitBursts } from '@库/特效/打中.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { swordArtFrame } from '@库/特效/拔刀剑剑技/剑技.ts';
import { SwordArtLayer } from '@库/特效/拔刀剑剑技/剑技层.tsx';
import { SpaceShatter } from '@库/特效/拔刀剑剑技/画面后期.tsx';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { ChurchIndoor, ChurchLamps } from '../../地点/教堂外/教堂灯.tsx';
import { FightingFox, foxBladeAt } from '../../角色/酒狐.tsx';
import { flickEars } from '../../角色/酒狐耳朵.ts';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import { HandTerminal } from '../../物品/手持终端.tsx';
import { Monolith, MonolithLink } from '../../物品/黑曜石柱.tsx';
import { ColorTrail } from '../../特效/刀迹.tsx';
import { GroundMarks } from '../../特效/地痕.tsx';
import { Armor } from '../../特效/护甲.tsx';
import { FireRocks, rockLights } from '../../特效/火陨石.tsx';
import { burnLights } from '../../特效/炼狱火.tsx';
import { PetalField, type PetalFieldProps } from '../../特效/花瓣.tsx';
import { StreamRibbons } from '../../特效/流光.tsx';
import { Pillars } from '../../特效/柱群.tsx';
import { UnhurtHits } from '../../特效/没伤.tsx';
import { Starbursts } from '../../特效/星芒.tsx';
import { Whirls } from '../../特效/旋风.tsx';
import { actionSec, apollyonAt, apollyonGone, arts, bursts, cageBurns, casts, earFlicks, foxAt, foxFaceAt, foxGear, foxStateAt, foxGone, ghostAt, glowsAt, gusts, hairWindAt, healthAt, healthBarAt, hurtAt, impacts, lightsAt, linksAt, marks, pillars, puffs, ribbonsAt, rocks, shocks, shotAt, sparkAt, unhurt, starbursts, trails, wandNear, whirls, windAt, onStill, stillSec } from './全场.ts';
import { girlAt, wandTipAt } from './她的演出.ts';
import { armorAt } from './她的护甲.ts';
import { moodAt } from './光色.ts';
import { cageGlow, cageHits } from './她的结界.ts';
import { Cage } from './结界.tsx';
import { b, starts } from './戏/交接.ts';
import { spellSec, tether } from './戏/蓄势.ts';
import { cutIn, foxLeft, pillarCut, risingAt, slashAt, splitWorldAt } from './戏/世界斩.ts';
import { aspect, blue, chest, purple } from './戏/小工具.ts';
import { bladeSpark, sparkLights } from './刀上电.ts';
import { cue as opening, faceLamp, inHall } from './戏/开头.ts';
import { hallGirlAt } from './殿内演出.ts';
import { hallCut } from './戏/殿内.ts';
import type { HallCut, SteveLying } from './戏/殿内-共用.ts';
import { FightExtras, FightOverlays } from './戏/打戏画面.tsx';
import { BlinkFx, PhantomBlades, phantomLights } from './幻影剑.tsx';
import { footLink } from './戏/看穿.ts';
import { Extra as RevealExtra, Overlay as RevealOverlay } from './戏/看穿-画面.tsx';
import { Extra as CatchExtra } from './戏/接刀-画面.tsx';
import { Extra as BraceExtra, Overlay as BraceOverlay } from './戏/蓄势-画面.tsx';
import { clearOfHilt } from './戏/蓄势-腰刀.tsx';
import { Underground } from './地下.tsx';

export const page = { width: 1280, height: 720 } as const;
const allShocks = [...shocks, ...cageHits];
const stillGusts = onStill(gusts), stillMarks = onStill(marks), stillPuffs = onStill(puffs), stillUnhurt = onStill(unhurt);
/** 花瓣那只钟停过一会儿，往后比场里的秒慢这么多；问风的时候换回来 */
const petalLag = slashAt - stillSec(slashAt), petalWind = (s: number): V3 => windAt(s < slashAt - petalLag ? s : s + petalLag);
/** 镜头低到这儿就换成地下的画法：贴着地面时顶面已经在近裁剪面以内，晚换一帧会露出天、闪一下白 */
const sunk = groundY + 0.09;

const PlaceRig: React.FC<{ rig: Cam; exposure: number; near?: number }> = ({ rig, exposure, near = 0.05 }) => {
  const { camera, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = exposure;
  gl.localClippingEnabled = true;
  placeCamera(camera as THREE.PerspectiveCamera, rig, aspect, { near, far: 4000 });
  return null;
};

// ── 人 ──
const heldTerminal = { LeftHandLocator: <HandTerminal /> };
/** 固定成一个函数，foxFlow 才认得出还是同一个她，接着上一帧往下算 */
const foxMoment = (x: number) => foxStateAt(actionSec(x));
/** 头发、尾巴、飘带、袖子、裙子那一刻的样子：照走位往后拖，也吃场上的风；抽空那一小节跟法术一起停住。换回真时间要踩在切镜上：等到重拍才换，切过去第二帧长发会跳 67 度 */
const flowAt = (t: number) => clearOfHilt(flickEars(foxFlow(foxMoment, t < cutIn ? spellSec(t) : t, hairWindAt), earFlicks, t), t);
const Fox: React.FC<{ t: number }> = ({ t }) => {
  const a = actionSec(t), s = foxStateAt(a), gear = foxGear(t), charge = smoothstep01(clamp01((t - b(32, 0.3)) / 1.2)), ghost = ghostAt(t);
  return (
    <>
      {ghost && gear.hold !== 'none' && (
        <Afterimage sec={t} position={(x) => foxAt(actionSec(x))} minSpeed={24} fullSpeed={46} opacity={0.34} tint={ghost.tint} tintMix={0.6}
          render={(x) => { const g = foxStateAt(actionSec(x)); return <FightingFox loc={g.loc} yaw={g.yaw} pose={g.pose} hold={gear.hold} sheaths={false} flow={flowAt(x)} />; }} />
      )}
      <FightingFox loc={s.loc} yaw={s.yaw} pose={s.pose} {...gear} face={foxFaceAt(t)} flow={flowAt(t)} attach={t >= b(20) && t < b(26) ? heldTerminal : undefined} tail={t * 1.4} runes={[t < slashAt ? 0.35 + 0.65 * charge : Math.max(0.25, 1 - (t - slashAt) * 0.3), (1 - easeOutCubic(charge)) * 5]} />
      {trails.map((tr, i) => (t < tr.from - 0.02 || t > tr.to + 0.3 ? null : (
        <ColorTrail key={i} sec={t} from={tr.from} to={tr.to} color={tr.color} visibleSec={0.12} bladeAt={(x) => { const g = foxStateAt(actionSec(x)); return foxBladeAt(g.loc, g.yaw, g.pose, tr.hand, tr.weapon ?? 'dual') as { root: V3; tip: V3 }; }} />
      )))}
    </>
  );
};
const hallPose = (hall: HallCut, t: number) => { const { loc, yaw } = hallGirlAt(hall, t).pose; return { loc: [...loc], yaw }; };
const Apollyon: React.FC<{ t: number; hall?: HallCut }> = ({ t, hall }) => {
  if (hall) return t >= hall.gone ? null : <GirlYaBoLun {...hallGirlAt(hall, t)} pose={hallPose(hall, t)} holdWand />;
  if (apollyonGone.some(([p, q]) => t >= p && t < q)) return null;
  const { pose, ...rest } = girlAt(t);
  return <GirlYaBoLun {...rest} pose={{ loc: [...pose.loc], yaw: pose.yaw }} holdWand hurt={hurtAt(t, 'her')} />;
};
/** 教堂里四仰八叉的史蒂夫：脚朝 head 的反方向，仰面 */
const LyingSteve: React.FC<SteveLying> = ({ at, head, roll = 0, dip = 0, pose }) => (
  <group position={at} rotation={[0, 0, ((head - 180) * Math.PI) / 180]}><group rotation={[Math.PI / 2 + (dip * Math.PI) / 180, (roll * Math.PI) / 180, 0]}>
    <Steve pose={{ ...standPose([0, 0, 0]), ground: 0, ...pose }} />
  </group></group>
);

// ── 法术 ──
const landOnGround = (p: readonly number[]): V3 => [p[0]!, p[1]!, groundY];
const lives = casts.map((c) => spellDuration(getSpellMeta(c.id), wandNear(c.sec), c.target, c.options).长秒);
const spellFade = [1.6, 3.6] as const;
const Spells: React.FC<{ t: number }> = ({ t }) => {
  const s = stillSec(t);
  return (
    <>
      {casts.map((c, i) => (s < c.sec || s >= c.sec + lives[i]! || (c.end !== undefined && t >= c.end) ? null : (
        <SpellPerformance key={i} id={c.id} sec={s - c.sec} from={wandTipAt(c.sec)} target={c.target} seed={c.seed} options={c.options} landAt={landOnGround}
          casterFootAt={(age) => apollyonAt(c.sec + age)} wandTipAt={(age) => wandTipAt(c.sec + age)} targetFootAt={(age) => (c.track ? foxAt(c.sec + age) : c.target)} />
      )))}
    </>
  );
};
/** 世界劈开那一段才有的东西，由 段/7-世界斩 递进来：别的段不用跟着装下那一整块下界，改它也不用重渲 */
export type TornWorld = {
  /** 按南北两半画的场地、天和地底 */
  SplitWorld: React.FC<{ t: number; eye: V3; church: React.ReactNode }>;
  /** 镜头从地底升到地面那一路：地底剖开着画 */
  OpenGround: React.FC<{ t: number; eyeZ: number; church: React.ReactNode }>;
  /** 地上的断柱碎块、砸坑碎渣、花瓣各跟着自己那半边走；花瓣还越积越厚 */
  rubbleCarry: (t: number) => (at: V3) => THREE.Matrix4 | null;
  petals: (t: number) => Pick<PetalFieldProps, 'carry' | 'pile'>;
  Extra: React.FC<{ t: number }>;
  Overlay: React.FC<{ t: number; rig: Cam }>;
};
/** dpr 平时不给，照出片的倍数画；给小了就是故意画成大颗粒。hallAs 教堂里那一镜换一版来放，只有核对段给 */
export const ChurchFight: React.FC<{ t: number; dpr?: number; world?: TornWorld; hallAs?: HallCut }> = ({ t, dpr, world, hallAs = hallCut }) => {
  const hall = inHall(t) ? hallAs : undefined, shot = hall ? hall.shots.findLast((x) => x.from <= t + 1e-6)! : shotAt(t), rig = shakeCam(shot.cam(t), t, impacts), underground = rig.pos[2] < sunk;
  // 全场定住、抽空那一小节：没主的东西（花瓣、烟、结界、流光）跟法术走同一只钟
  const still = stillSec(t);
  const mood = hall ? { ...moodAt(t), dim: hall.dim } : moodAt(t), slash = t - slashAt, buried = underground && !splitWorldAt(t) && !risingAt(t), sword = swordArtFrame(arts, t);
  const s = foxStateAt(actionSec(t));
  const electric = sparkAt(t), held = foxGear(t).hold, blades = electric > 0 ? (['R', 'L'] as const).filter((h) => held === 'both' || held === h).map((h) => ({ ...foxBladeAt(s.loc, s.yaw, s.pose, h), color: h === 'R' ? purple : blue })) : [];
  const spark = blades.flatMap((e) => bladeSpark(e.root, e.tip, t, e.color, electric));
  const lights: FxLight[] = [
    ...bursts.flatMap((p) => (t >= p.sec && t < p.sec + 0.8 ? [{ at: p.light.at, color: p.light.color, intensity: p.light.peak * Math.exp(-(t - p.sec) / p.light.decaySec), distance: p.light.distance }] : [])),
    ...sword.lights, ...rockLights(rocks, t), ...burnLights(cageBurns, t), ...cageGlow(t), ...blades.flatMap((e) => sparkLights(e.root, e.tip, t, e.color, electric)), ...lightsAt(t), ...phantomLights(t), ...(hall?.lights(t) ?? []),
  ];
  const her = hall ? hall.her.at(t) : apollyonAt(t);
  // 世界劈开以后，场地、天、柱子都按南北两半画
  const torn = splitWorldAt(t) && world, rubble = torn ? torn.rubbleCarry(t) : undefined;
  // 托酒狐脸的灯架在朝镜头两格多的地方：亚波伦正好站在那儿时压暗，不然她的黑帽子、刘海被照成灰的
  const [toEyeX, toEyeY] = [rig.pos[0] - s.loc[0], rig.pos[1] - s.loc[1]], toEye = Math.hypot(toEyeX, toEyeY) || 1;
  const lampRoom = lerp(0.25, 1, smoothstep01((Math.hypot(s.loc[0] + (2.3 * toEyeX) / toEye - her[0], s.loc[1] + (2.3 * toEyeY) / toEye - her[1]) - 1.2) / 1.6));
  return (
    <AbsoluteFill>
      <ThreeCanvas width={page.width} height={page.height} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={dpr ?? canvasDpr(1)}>
        <FieldSky {...mood} dim={buried ? 0.9 : mood.dim} sec={t} air={still} dome={!torn} />
        <PlaceRig rig={rig} exposure={fieldExposure} near={hall?.near(t)} />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ShockDistortion sec={t} shocks={allShocks} drawsScene={false} />
        <SpaceShatter shatter={sword.shatter} />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          {/* 镜头钻到地下，地面上的场地整个不画，换成另搭的地下 */}
          {buried ? <Underground sec={t} /> : world && risingAt(t) ? <world.OpenGround t={t} eyeZ={rig.pos[2]} church={litChurch} /> : torn ? <torn.SplitWorld t={t} eye={rig.pos} church={litChurch} /> : <><ChurchField /><PinkChurch hide={doorHide} /><ChurchLamps power={hall ? 0 : 1} glass={!hall} /></>}
          {hall && <ChurchIndoor power={hall.indoor} />}
          {hall && <LyingSteve {...hall.steve(t)} />}
          <group visible={!buried}><PetalField sec={still} gusts={stillGusts} wind={petalWind} runs={(ago) => [foxAt(t - ago), apollyonAt(t - ago)]} marks={stillMarks} settledBy={t >= starts.brace ? stillSec(starts.brace) : undefined} adrift={t < opening.end ? 0.12 : 1} keepClear={[her, s.loc].flatMap((at) => [{ at: chest(at, 1.55), radius: 0.36 }, { at: chest(at, 1.1), radius: 0.34 }])} {...(torn ? torn.petals(t) : {})} /></group>
          {buried && t < pillarCut && <group position={[pillar.x, -pillar.z, pillar.y]}><Monolith sec={t} /></group>}
          {t >= starts.reveal && t < pillarCut && <MonolithLink from={[pillar.x, -pillar.z, pillar.y + pillar.height / 2]} to={[her[0], her[1], her[2] + 0.05]} sec={t} strength={underground || slash > 0 ? 1 : Math.max(footLink(t), tether(t))} />}
          {buried && <pointLight position={[rig.pos[0], rig.pos[1], rig.pos[2] + 0.3]} color="#d8b6ff" intensity={16 * smoothstep01(clamp01((groundY - rig.pos[2]) / 1.4))} distance={13} decay={1.4} />}
          {t < foxLeft && !foxGone(t) && <Fox t={t} />}
          <Apollyon t={t} hall={hall} />
          <Armor look={armorAt(t)} body={girlAt(t)} rig={rig} />
          <ActorLights {...mood} rig={rig} actors={[{ at: s.loc, front: faceLamp(t) * lampRoom }, { at: her, black: true }]} />
          {!buried && <Cage t={t} burns={cageBurns} />}
          {/* 法术自己的面片、弹体认 nearFadeContext，借来的原版粒子认 ParticleNearFade，两个都要给，不然贴着镜头的一团烟会糊满整屏 */}
          <ParticleNearFade.Provider value={spellFade}><nearFadeContext.Provider value={spellFade}><Spells t={t} /></nearFadeContext.Provider></ParticleNearFade.Provider>
          <SwordArtLayer frame={sword} /><PhantomBlades t={t} /><BlinkFx t={t} />
          <UnhurtHits items={stillUnhurt} sec={still} faces={[chest(her, 1.6), chest(s.loc, 1.5)]} />
          <ParticleNearFade.Provider value={[2.4, 4.6]}><HitBursts plans={bursts} sec={t} cam={rig} /><DustPuffs puffs={hall ? [...stillPuffs, ...hall.puffs] : stillPuffs} sec={still} /></ParticleNearFade.Provider>
          <GroundMarks items={marks} sec={t} carry={rubble} />
          <Pillars items={pillars} sec={t} to={[her[0], her[1], her[2] + 1]} link={linksAt(t)} carry={rubble} />
          <FireRocks items={rocks} sec={t} />
          <Whirls items={whirls} sec={t} />
          <StreamRibbons items={[...ribbonsAt(t), ...spark]} sec={still} />
          <Starbursts items={starbursts} sec={t} />
          <GlowQuads items={hall?.glows ? [...glowsAt(t), ...hall.glows(t)] : glowsAt(t)} />
          <FightExtras t={t} hall={hall} /><RevealExtra t={t} /><CatchExtra t={t} /><BraceExtra t={t} rig={rig} />{world && <world.Extra t={t} />}
          <FxLightPool lights={lights} />
        </group>
      </ThreeCanvas>
      <FightOverlays t={t} rig={rig} /><RevealOverlay t={t} rig={rig} /><BraceOverlay t={t} rig={rig} />{world && <world.Overlay t={t} rig={rig} />}
      {healthBarAt(t) > 0 && <YaBoLunHealthBar width={page.width} s={guiScale} healthRatio={healthAt(t)} opacity={healthBarAt(t)} />}
    </AbsoluteFill>
  );
};
/** 正门的门扇收起来，镜头和人能从门洞过 */
const doorHide = [[41.9, -75.1, 9.05, 45.1, -73.9, 12.2]];
/** 从外头看的教堂：窗里点着灯 */
const litChurch = <><PinkChurch hide={doorHide} /><ChurchLamps /></>;
