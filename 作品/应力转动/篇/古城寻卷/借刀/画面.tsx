// 古城借刀 14 段共用的画面：故事秒 t 这一刻，照那一段的戏（戏/<段>.ts）在古城4x 画布上摆人、怪、投射物、羊毛、箱子，镜头取那一段当下的镜，
// 再叠打中效果（扭曲、火花、震屏、爆炸、刀光、残影）和画面上的字（箱子界面、古卷提示）。各段的 画面.tsx 只传故事秒进来。
// 时钟：人、镜头、刀光、残影按动作秒（打击停顿里不走）；扭曲、火花、震屏、粒子按故事秒（停顿那几帧照走，定格里看得见冲击在扩）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg, type SoundUrl } from '@engine/段/段画面.tsx';
import type { SegmentDef } from '@engine/段/段定义.ts';
import type { Cam } from '@engine/core/机位.ts';
import { trialParams } from '@engine/core/试看.ts';
import { rad } from '@engine/core/数学.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../古城戏台/古城画面.tsx';
import { HuangPan, LiuXinzhong } from '../../../角色/追兵.tsx';
import { sentenceLip, sentenceNod } from '@库/角色/句口型.ts';
import type { LineCue as SentenceCue, LineSentence } from '@engine/audio/台词句.ts';
import { Warden } from '@库/生物/监守者.tsx';
import { Vex } from '@库/生物/恼鬼.tsx';
import { Arrow } from '@库/物品/箭.tsx';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { MaceInHand } from '@库/物品/重锤.tsx';
import { HeldWarpStone, teleportParticles, WARP, warpStoneUseParticles } from '@库/物品/传送石.tsx';
import { GlintItem, HeldItem } from '@库/物品/附魔物品.tsx';
import { DISPLAY } from '@engine/model/物品贴图.tsx';
import { png } from '@engine/model/贴图.ts';
import ancientTomePng from 'asset:贴图/界面/古卷';
import { CreeperHead } from '@库/特效/苦力怕迫击炮.tsx';
import { MagicShield } from '@库/特效/护盾术.tsx';
import { ShriekRings } from '@库/特效/尖啸声波.tsx';
import { VibrationSignal, vibrationTravelTicks } from '@库/特效/振动粒子.tsx';
import { SculkSensor } from '@库/特效/幽匿感测体.tsx';
import { ChestScreen, chestWindowOverLid } from '@库/界面/箱子界面.tsx';
import { subtitleBoxTopPx } from '@engine/段/字幕框.ts';
import { PonderCallout } from '@库/界面/思索.tsx';
import { chestScreenSize, slotPos } from '@库/界面/箱子格子.ts';
import { CHEST } from '@库/物品/箱子.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstImpacts, hitBurstLights, hitBurstShocks, invertFrameAt } from '@库/特效/打中计划.ts';
import { deflectedArrowAt } from '@库/特效/交锋.ts';
import { ShieldDamageFx, shieldFlash } from '@库/特效/护盾术.tsx';
import { shieldDamageLights, shieldShatteredAt } from '@库/特效/护盾裂纹.ts';
import { HomingMortarFx } from '@库/特效/追踪迫击炮.tsx';
import { mortarLights } from '@库/特效/追踪迫击炮计划.ts';
import { scrapeMarksAt, slideFx, type SlideFx } from '@库/特效/受击位移.ts';
import { ScrapeMarks } from '@库/特效/擦痕.tsx';
import { sparksGlows } from '@库/特效/火星.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { BloomGlowQuads } from '@库/特效/泛光光片.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { ScreenCracks } from '@库/特效/屏幕裂纹叠层.tsx';
import type { FxLight } from '@库/特效/动态光.tsx';
import { explosionLights } from '@库/特效/爆炸计划.ts';
import { ExplosionFx } from '@库/特效/爆炸.tsx';
import { Afterimage } from '@库/特效/残影.tsx';
import { BoostShockRingFx, boostRingLights, boostRingShocks, HIGH_SPEED_AFTERIMAGE, WindConeFx, type BoostShockRingSpec } from '@库/特效/高速观感.tsx';
import { BladeTrail, NightfallBloom, NightfallParry, liYingTrailPts, type BladePos } from '@库/特效/夜幕刀光.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { bladeInHand, handMatrix, hipMatrix } from '@库/角色/骨架.tsx';
import { bladeCenterY } from '@库/物品/拔刀剑.tsx';
import { SHEATH_MOUNT, sheathConstraint } from '@库/物品/拔刀剑收刀.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../地点/古城4x/古城4x坐标.ts';
import { hitFxAt } from './打击.ts';
import { darknessAt } from './黑暗.ts';
import { allEnvFx, envImpactsAt, envShocksAt } from './环境.ts';
import { EnvFxLayer } from '@库/特效/环境交互.tsx';
import { allSwordArts, swordArtShocksAt } from './剑技.ts';
import { swordArtFrame, type SwordArtFrame } from '@库/特效/拔刀剑剑技/剑技.ts';
import { SwordArtLayer } from '@库/特效/拔刀剑剑技/剑技层.tsx';
import { SpaceShatter } from '@库/特效/拔刀剑剑技/画面后期.tsx';
import { DarknessEffect, darknessLighting } from '@库/特效/黑暗效果.tsx';
import { FOG_4X } from '../../../地点/古城4x/古城4x.tsx';
import { allShieldFx, shieldFxAt } from './护盾.ts';
import { boomFxAt } from './音爆.ts';
import { SonicBoomFx, wardenChest } from '@库/特效/监守者音爆过程.tsx';
import { sonicBoomLights, sonicBoomShocksAt } from '@库/特效/监守者音爆过程计划.ts';
import type { WardenFrame } from '@库/生物/监守者.tsx';
import { storyBreakPlan, woolBreakPlans } from './崩碎.ts';
import { BlockBreaks } from '@库/特效/方块崩碎.tsx';
import { storyPressedHideAt, storyPressedPlan } from './受压方块.ts';
import { PressedBlocks } from '@库/特效/受压方块.tsx';
import { segmentAt, segmentSpans, storyAt, type SegKey } from './时钟.ts';
import { cellFloor, cellMid } from './地点.ts';
import { actionTime, cameraTime, type Beat, type BlockPos, type BowFanSpec, type HandItem, type KnockbackDef, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type WardenState } from './戏/类型.ts';
import { BowFans, bowFanLights, bowFanShocks } from './弓前风扇.tsx';
import { maceAngleOf } from './动作/姿势库.ts';
import { tameShakeImpacts } from './动作/镜头.ts';
import { allCrumbs, allDamage, allDeaths, allPulses, allShrieks, allWarps, beats, chestsAt, woolAt, allLines, storyOf } from './戏/全场.ts';
import { deathPoof, VanillaParticles } from '@库/特效/原版粒子.tsx';
import { BlockCrumbs } from '@库/特效/方块碎屑.tsx';
import { DamageNumberLayer, makePerspectiveCamera } from '@库/界面/伤害数字.tsx';
import { JadeLeaderLine, JadeTooltip, jadeBoxHeight, jadeLineScalePerWidth, jadeScalePerWidth } from '@库/界面/Jade.tsx';
import { sceneToThree } from '@engine/core/three换算.ts';
import { chestUiAt, showJadeHud } from './界面.ts';

/** 试看「封面机位」：整个换掉这一镜的镜头（不晃），出封面、挑角度用（用户 12-05：正片没有合适角度就自由挪镜头拍封面） */
const coverCam = (c: Cam): Cam => {
  const o = trialParams<{ '位': V3; '看': V3; '镜'?: number }>('封面机位');
  return o ? { pos: o['位'], tgt: o['看'], lens: o['镜'] ?? c.lens } : c;
};
/** 这一段、动作秒 a 用哪一镜 */
export const shotAt = (beat: Beat, a: number) => beat.shots.find((s) => a >= s.t0 && a < s.t1) ?? beat.shots[beat.shots.length - 1];
/** 故事秒 t 的镜头（各段画面和地形视图都用这一份） */
export const camAt = (t: number): Cam => {
  const { key, local } = segmentAt(t);
  const beat = beats[key];
  const a = actionTime(local, beat.stops);
  return coverCam(shotAt(beat, a).cam(cameraTime(local, beat.stops)));
};

// 重锤的锤头在握持点坐标里沿 +Z（顺着手臂指回肩膀），要用 bladeInHand 转成顺着前臂往外伸（重锤.tsx 文件头的约定）
const handItem = (item: HandItem | undefined, sec: number, pose: LiYingState['pose'], maceAngle?: number, left = false, scale = 1) => {
  if (item === 'mace')
    return (
      <group quaternion={bladeInHand(pose, maceAngle ?? maceAngleOf(pose))}>
        <MaceInHand />
      </group>
    );
  if (item === 'warp') return <HeldWarpStone sec={sec} left={left} />;
  // 古卷（Quark 古卷，原版平面物品的拿法）带附魔光泽：原来 handItem 不画它，7-趁乱取卷 拿出来、收进怀里手里是空的（看片丙复看 L-6）
  if (item === 'tome')
    return (
      <HeldItem t={DISPLAY.generated.thirdperson_righthand} left={left}>
        <group scale={scale}>
          <GlintItem layers={[{ tex: png(ancientTomePng) }]} sec={sec} />
        </group>
      </HeldItem>
    );
  return undefined;
};

/** 这一段说的几句（各段 画面.tsx 只引自己那几句的句模块，换一句配音只让那一段过期）：开口帧 = 故事秒 × 24（句口型.ts 的帧是 1/24 秒一格；声音由 段.ts 的 说 在同一个开口秒放） */
const lineStory = new Map(allLines.map((l) => [l.id, l.story]));
const talkCues = (sentences: readonly LineSentence[]): SentenceCue[] => sentences.map((x) => ({ 句: x, frame: lineStory.get(x.id)! * 24 }));

type ResolvedLiYing = { st: LiYingState; sheath?: THREE.Matrix4; sheathBlade?: THREE.Matrix4 };
const resolveLiYing = (beat: Beat, a: number): ResolvedLiYing => {
  const raw = beat.liYing(a);
  if (!raw.sheathing) return { st: raw };
  const pose = { ...raw.pose };
  const c = sheathConstraint(
    pose,
    a,
    raw.sheathing,
    (sec) => {
      const r = beat.liYing(sec);
      return [r.pose, r.blade.angle, r.blade.side];
    },
    1,
  );
  return {
    st: { ...raw, pose, blade: { ...raw.blade, drawn: c.bladeOut ?? raw.blade.drawn } },
    sheath: c.sheath,
    sheathBlade: c.blade,
  };
};

const LiYingFigure: React.FC<{ resolved: ResolvedLiYing; t: number; talk?: readonly SentenceCue[] }> = ({ resolved, t, talk }) => {
  const { st, sheath, sheathBlade } = resolved;
  return (
    <LiYingWithBlade
      mouth={(talk?.length ? sentenceLip(talk, '李樱', t * 24, 24) : undefined) ?? st.mouth}
      pose={st.pose}
      bladeOn={st.blade.drawn}
      blade={st.blade.angle}
      bladeSide={st.blade.side}
      saya={st.saya}
      sheath={sheath}
      sheathBlade={sheathBlade}
      handR={st.blade.drawn ? undefined : handItem(st.handR, t, st.pose, st.maceAngle)}
      handL={handItem(st.handL, t, st.pose, undefined, true, st.handLScale)}
    />
  );
};
// 两个追兵四肢弯膝弯肘（追兵.tsx 的 jointed）：古城第三版疾跑、出招都要弯（用户 12-02 嫌跑得像竞走）
const HuangPanFigure: React.FC<{ st: HuangPanState; t?: number; talk?: readonly SentenceCue[] }> = ({ st, t, talk }) => <HuangPan pose={talk?.length && t !== undefined ? sentenceNod(st.pose, talk, '黄叛', t * 24, 24) : st.pose} bow={bowTextureFor((st.bowPull ?? 0) > 0, st.bowPull ?? 0)} jointed />;
const LiuFigure: React.FC<{ st: LiuState; t?: number; talk?: readonly SentenceCue[] }> = ({ st, t, talk }) => <LiuXinzhong pose={talk?.length && t !== undefined ? sentenceNod(st.pose, talk, '刘心忠', t * 24, 24) : st.pose} staffSide={st.staffSide} hurt={st.hurt} jointed />;
const locOf = (st: { pose: { loc: readonly number[] } }) => st.pose.loc;
// 粒子离镜头多近就不画（格，库/特效/粒子面片.tsx 的 nearFade）：这几段机位贴着打斗，碎格冒的原版 poof、爆炸烟飘到镜头前会放大成整块白底、透出黑窟窿的像素团（7-撤 撞穿拱墙那几帧）
const PARTICLE_NEAR_FADE = [0.6, 1.6] as const;
/** 爆山级镜头推荐的碎块占屏上限（ShotDef.debrisCap）：大碎块对角线超过画高 22% 时绕中心平滑缩没，杜绝贴镜头爆闪 */
export const MOUNTAIN_DEBRIS_SCREEN_CAP = 0.22;
// 残影 3 个、淡一点：正对镜头跑时 5 个叠在一起像一团雾，挡住人。叠色只叠一成：暗场里受光后的颜色近乎黑，照默认叠三成半淡青白，贴图就洗成一张平涂灰纸（12-03 看片甲）
const GHOST = { lags: [2 / 60, 4 / 60, 7 / 60], opacity: 0.32, tintMix: 0.1 };
const ghostOpts = (mode: boolean | 'highSpeed' | undefined) => (mode === 'highSpeed' ? HIGH_SPEED_AFTERIMAGE : GHOST);

// 刀上两点（刀光的根、尖）在动作秒 x 的场景坐标，同 6-4-3 的算法（握持点 → 出鞘的刀身）；按段的戏各建一个，BladeTrail 按函数缓存
const bladeAtCache = new WeakMap<Beat, (x: number) => BladePos>();
const bladeAtFor = (beat: Beat) => {
  const hit = bladeAtCache.get(beat);
  if (hit) return hit;
  const fn = (x: number): BladePos => {
    const resolved = resolveLiYing(beat, x);
    const { st, sheath, sheathBlade } = resolved;
    const m =
      sheath && sheathBlade
        ? hipMatrix(st.pose, 1.875)
            .multiply(new THREE.Matrix4().makeTranslation(SHEATH_MOUNT[0], SHEATH_MOUNT[1], SHEATH_MOUNT[2]))
            .multiply(sheath)
            .multiply(sheathBlade)
        : handMatrix(st.pose, 1.875, 'R').multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(st.pose, st.blade.angle, st.blade.side)));
    const at = (z: number): V3 => {
      const q = new THREE.Vector3(0, bladeCenterY(z), z).applyMatrix4(m);
      return [q.x, q.y, q.z];
    };
    return { root: at(liYingTrailPts.root), tip: at(liYingTrailPts.tip) };
  };
  bladeAtCache.set(beat, fn);
  return fn;
};

const Actors: React.FC<{ beat: Beat; a: number; t: number; talk: readonly SentenceCue[] }> = ({ beat, a, t, talk }) => {
  const ly = resolveLiYing(beat, a);
  const hp = beat.huangPan(a);
  const liu = beat.liuXinzhong(a);
  const warden = beat.warden?.(a);
  return (
    <>
      {!ly.st.hidden && <LiYingFigure resolved={ly} t={t} talk={talk} />}
      {!ly.st.hidden && ly.st.afterimage && <Afterimage {...ghostOpts(ly.st.afterimage)} sec={a} position={(x) => locOf(beat.liYing(x))} render={(x) => <LiYingFigure resolved={resolveLiYing(beat, x)} t={t} />} />}
      {!ly.st.hidden && ly.st.trail?.map((w, i) => <BladeTrail key={`trail${i}`} bladeAt={bladeAtFor(beat)} startSec={w.start} endSec={w.end} sec={a} />)}
      {!hp.hidden && <HuangPanFigure st={hp} t={t} talk={talk} />}
      {!hp.hidden && hp.afterimage && <Afterimage {...ghostOpts(hp.afterimage)} sec={a} position={(x) => locOf(beat.huangPan(x))} render={(x) => <HuangPanFigure st={beat.huangPan(x)} />} />}
      {!liu.hidden && <LiuFigure st={liu} t={t} talk={talk} />}
      {!liu.hidden && liu.afterimage && <Afterimage {...ghostOpts(liu.afterimage)} sec={a} position={(x) => locOf(beat.liuXinzhong(x))} render={(x) => <LiuFigure st={beat.liuXinzhong(x)} />} />}
      {warden && !warden.hidden && (
        <group position={warden.p} rotation={[0, 0, rad(warden.yaw)]}>
          {/* 模型正面朝 −Y：绕 X 正转是头往 −Y（往前）栽。sceneLight：本体吃场景的灯（原版监守者照常受光），黑暗压暗、爆炸音爆刀光的动态光才照得到它 */}
          <group rotation={[rad(warden.lean ?? 0), 0, 0]}>
            <Warden sec={warden.sec} {...warden.anims} walkCycle={warden.walkCycle} headYaw={warden.headYaw} headPitch={warden.headPitch} tendril={warden.tendril} hurt={warden.hurt} heartbeatTicks={warden.heartbeatTicks} layer={warden.layer} animGain={warden.animGain} sceneLight />
          </group>
        </group>
      )}
      {beat.vexes?.(a).map((v, i) => (
        <group key={i} position={v.p} rotation={[0, 0, rad(v.yaw)]}>
          <Vex sec={t} charging={v.charging} secSinceDeath={v.secSinceDeath} hurt={v.hurt} headPitch={v.headPitch} />
        </group>
      ))}
      {beat.arrows?.(a).map((ar, i) => <Arrow key={i} p={ar.p} dir={ar.dir} spin={ar.spin} />)}
      {beat.mortars?.(a).map((m, i) => <CreeperHead key={i} at={m.at} vel={m.vel} />)}
      {(() => {
        const sh = beat.shield?.(a);
        const dmg = allShieldFx.find((f) => f.seg === beat.key)?.plan;
        if (!sh || (dmg && shieldShatteredAt(dmg, t))) return null;
        return <MagicShield at={sh.at} dir={sh.dir} sec={sh.sec} fade={sh.fade} flash={dmg ? shieldFlash(dmg, t) : 0} />;
      })()}
    </>
  );
};

// 生物死后 1 秒冒白烟（原版 makePoofParticles）：按故事秒的刻放，前后 3 秒里的才算
const allPoofs = allDeaths.flatMap((d, i) => deathPoof(d.at, d.width, d.height, d.story * 20, 77 + i).map((p) => ({ ...p, story: d.story })));
const Poofs: React.FC<{ t: number }> = ({ t }) => {
  const spawns = allPoofs.filter((p) => p.story <= t && t < p.story + 3);
  return spawns.length ? <VanillaParticles spawns={spawns} sec={t} /> : null;
};

// 传送石：按住 32 刻里手边、身边的粒子，按满那一刻脚下那一格放 128 个 portal（库/物品/传送石.tsx）。按故事刻放，前后 3 秒里的才算
const allWarpSpawns = allWarps.flatMap((w) => {
  const t0 = w.story * 20;
  return [...warpStoneUseParticles(() => w.feet, w.look, t0, w.seed, WARP.holdTicks, { show: w.useParticles }), ...teleportParticles(w.feet, t0 + WARP.holdTicks, w.seed + 1)];
});
const WarpParticles: React.FC<{ t: number }> = ({ t }) => {
  const spawns = allWarpSpawns.filter((p) => p.刻 / 20 <= t && t < p.刻 / 20 + 3);
  return spawns.length ? <VanillaParticles spawns={spawns} sec={t} /> : null;
};

// 监守者钻出的碎屑：粒子最长活 40 刻，冒完 2 秒后就没了。近景每刻 15 个（游戏 30 个糊成一片）
const Crumbs: React.FC<{ t: number }> = ({ t }) => (
  <>
    {allCrumbs.map((c, i) => (t >= c.story && t < c.story + c.durationSec + 2.1 ? <BlockCrumbs key={i} center={c.at} sec={t - c.story} perTick={c.perTick ?? 15} durationSec={c.durationSec} seed={31 + i} shade={c.shade} /> : null))}
  </>
);

// 刀磕飞的箭画多久（飞出镜头、落地前就收掉；箭弹飞 ≈ 10 格/秒，1.2 秒外早出了打斗的机位）
const DEFLECTED_ARROW_SEC = 1.2;

/** 打中效果：打中那一下（闪光、火星、碎屑）、磕飞的箭、爆炸、刀磕上那一下的夜幕招架闪光；扭曲在画布最后一遍，灯并进画布的 fxLights（fxLightsAt）。
 *  cut：这一镜开头的故事秒。招架闪光、火星只画这一镜里的：上一镜磕的那下，火星老了发红，换了机位满画面散着纯红方片（12-03 看片甲，6-风矢借道「甩刀」） */
const HitLayer: React.FC<{ t: number; fx: ReturnType<typeof hitFxAt>; cam: Cam; cut: number }> = ({ t, fx, cam, cut }) => (
  <>
    {/* 不画打中档自带的原版 poof：暗场里是纯白像素块（看片丁 12-03），落地、撞墙的尘环境.ts 走烟尘计划另出 */}
    <HitBursts plans={fx.flatMap((f) => (f.burst ? [f.burst] : []))} sec={t} cam={cam} smoke={false} />
    {fx.map((f, i) => (f.explosion ? <ExplosionFx key={`x${i}`} plan={f.explosion} sec={t} /> : null))}
    {fx.map((f, i) => {
      const ar = f.deflected && t - f.deflected.sec < DEFLECTED_ARROW_SEC ? deflectedArrowAt(f.deflected, t) : null;
      return ar ? <Arrow key={`d${i}`} p={ar.p} dir={ar.dir} spin={ar.spin} /> : null;
    })}
    {/* 招架闪光不抖、正落在刀碰到的那一点（用户 10-17 定）；火星按年龄淡掉（招架.tsx 的 ageFade） */}
    {fx.map((f, i) => (f.hit.kind === 'parry' && f.hit.story >= cut - 1 / 120 ? <NightfallParry key={`p${i}`} center={f.hit.at} sec={t - f.hit.story} seed={641 + i} exact ageFade scale={f.hit.parryScale} /> : null))}
  </>
);

// 感测体收到振动后亮触角、冒粉尘（库/特效/幽匿感测体.tsx 按 secSinceActive 走原版时序）。网格里原来那块整段藏掉、整段改画这只活的，
// 免得两块叠着闪；藏的格同一段里不变，网格不用每帧重建。一格只画一只，按这一刻之前最近一次亮起算。
const SENSOR_LIVE_SEC = 4;
type LiveSensor = { cell: BlockPos; ats: number[]; seed: number };
const sensorsFor = (key: SegKey): LiveSensor[] => {
  const span = segmentSpans[key];
  const byCell = new Map<string, LiveSensor>();
  allPulses.forEach((p, i) => {
    if (p.story - 1 >= span.end || p.story + SENSOR_LIVE_SEC <= span.start) return;
    const k = p.sensor.join(',');
    const e = byCell.get(k) ?? { cell: p.sensor, ats: [], seed: i + 1 };
    e.ats.push(p.story);
    byCell.set(k, e);
  });
  return [...byCell.values()];
};
const lastActive = (ats: readonly number[], t: number) => ats.filter((a) => a <= t).pop() ?? ats[0];
// 按方块藏（hideBlocks，看面心往里退 0.01 那点），盒子每边只收 0.002：原来按面心藏、收 0.02，感测体贴着格边的四个侧面藏不掉，
// 和活的那只侧面叠在同一平面上（12-03 查）
const hideCell = ([x, y, z]: BlockPos) => [x + 720 + 0.002, 239 - z + 0.002, y + 50 + 0.002, x + 721 - 0.002, 240 - z - 0.002, y + 51 - 0.002];
/** 尖啸：振动粒子飞到感测体、感测体亮、尖啸体喷声波环（原版 shriek 粒子，叫后约 3.75 秒画完） */
const Shrieks: React.FC<{ t: number; sensors: readonly LiveSensor[] }> = ({ t, sensors }) => (
  <>
    {sensors.map((s, i) => (
      <SculkSensor key={`s${i}`} p={cellFloor(s.cell)} sec={t} secSinceActive={t - lastActive(s.ats, t)} seed={s.seed} />
    ))}
    {allPulses.map((p, i) => {
      const to = cellMid(p.sensor);
      const emit = p.story - vibrationTravelTicks(p.source, to) / 20;
      return t >= emit && t < p.story ? <VibrationSignal key={`v${i}`} from={p.source} to={to} sec={t - emit} /> : null;
    })}
    {allShrieks.map((s, i) => (t >= s.story && t < s.story + 4 ? <ShriekRings key={`r${i}`} p={cellFloor(s.shrieker)} sec={t - s.story} scale={s.ringScale} rise={s.ringRise} glow={s.ringGlow} /> : null))}
  </>
);

// 挨打飞出去落地滑行：火星、扬尘、地上的擦痕（库/特效/受击位移.ts 的 slideFx），按动作秒（人怎么滑由戏按 path.at 摆，两边同一个钟）
const slideCache = new WeakMap<KnockbackDef, SlideFx>();
const slideOf = (k: KnockbackDef) => {
  let fx = slideCache.get(k);
  if (!fx) {
    const base = slideFx(k.path, k.seed, k.sparksPerMeter);
    const sparks = base.sparks.map((e) => ({ ...e, ...(k.sparkWidth !== undefined ? { width: k.sparkWidth } : {}), ...(k.sparkIntensity !== undefined ? { intensity: k.sparkIntensity } : {}) }));
    slideCache.set(k, (fx = { ...base, sparks }));
  }
  return fx;
};
const Knockbacks: React.FC<{ defs: readonly KnockbackDef[]; a: number }> = ({ defs, a }) => (
  <>
    {defs.map((k, i) => {
      // slideFx 扬起的尘是原版 poof，不受光、暗场里是纯白像素块（看片丁 12-03），这里不画；滑行的尘、火星由戏里另配
      const fx = slideOf(k);
      return (
        <React.Fragment key={i}>
          <GlowQuads items={sparksGlows(fx.sparks, a)} nearFade={PARTICLE_NEAR_FADE} />
          <ScrapeMarks marks={scrapeMarksAt(fx, a)} />
        </React.Fragment>
      );
    })}
  </>
);

const ChestUiLayer: React.FC<{ t: number; cam: Cam; width: number; height: number }> = ({ t, cam, width, height }) => {
  const ui = chestUiAt(t);
  if (!ui || ui.visibility <= 0) return null;
  const lidTop = G4(ui.block[0] + 0.5, ui.block[1] + CHEST.lidOpenRimHeight, ui.block[2] + 0.5);
  // 开箱那句台词（「……不是保护。」「保护……找到了。」）说的时候窗口还开着：窗口底边不进字幕框
  const bottom = subtitleBoxTopPx(height);
  const lid = chestWindowOverLid(lidTop, cam, ui.anchorX, width, height, bottom);
  const s = lid.s;
  // 说明框（boxAbove）在窗口上头 12 格：镜头低、箱盖投得高，窗口贴着画顶时框出了画（看片丙 M10）。窗口往下挪到框整个在画里，字幕框那条下限照旧优先。
  // 框高照 思索.tsx 的排版：上下内边距 3.5 + 3、每行 8.6 号字 × 行高 1.25、行间 1.5；画顶留白同窗口的 8
  const calloutRoom = (8 + 12 + 6.5 + ui.callout.length * 8.6 * 1.25 + (ui.callout.length - 1) * 1.5) * s;
  const win = { ...lid, y: Math.max(lid.y, Math.min(calloutRoom, bottom - (chestScreenSize.height + 8) * s)) };
  const [tx, ty] = slotPos(ui.tomeSlot);
  const lineStart: [number, number] = [win.x + (tx + 8) * s, win.y + (ty - 1) * s];
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <ChestScreen s={s} x={win.x} y={win.y} title="箱子" visibility={ui.visibility} chest={ui.items} hovered={ui.hovered} t={t} />
      <div style={{ opacity: ui.visibility }}>
        <PonderCallout s={s} lineStart={lineStart} boxPos={[lineStart[0] - 24 * s, win.y - 12 * s]} boxAbove slotOutline={[win.x + (tx - 1.5) * s, win.y + (ty - 1.5) * s, 19 * s]} lines={ui.callout} progress={ui.calloutProgress} />
      </div>
    </AbsoluteFill>
  );
};

// 画面上的字：伤害数字（汇流来世，定在世界里，30 刻）、Jade 信息框（屏幕顶边正中，引线从监守者身上连上去）。用画布同一个机位（含震屏）投
const HudLayer: React.FC<{ beat: Beat; a: number; t: number; cam: Cam; width: number; height: number }> = ({ beat, a, t, cam, width, height }) => {
  const nums = allDamage.filter((d) => t >= d.story && t < d.story + 1.5);
  const jade = showJadeHud(beat.key) ? beat.hud?.(a)?.jade : undefined;
  if (!nums.length && !(jade && jade.visibility > 0)) return null;
  const camera = makePerspectiveCamera(cam.lens, sceneToThree(cam.pos), sceneToThree(cam.tgt), width, height);
  const s = jadeScalePerWidth * width;
  let from: [number, number] | undefined;
  if (jade) {
    const ndc = sceneToThree(jade.anchor).project(camera);
    from = [((ndc.x + 1) / 2) * width, ((1 - ndc.y) / 2) * height];
  }
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {nums.length > 0 && <DamageNumberLayer camera={camera} width={width} height={height} numbers={nums.map((d) => ({ damage: d.amount, crit: d.crit ?? false, anchor: sceneToThree(d.at), ticks: (t - d.story) * 20 }))} />}
      {jade && from && jade.visibility > 0 && (
        <div style={{ opacity: jade.visibility }}>
          <JadeLeaderLine from={from} toY={jadeBoxHeight * s} s={jadeLineScalePerWidth * width} progress={jade.line} />
          <JadeTooltip entity={{ name: '监守者', health: jade.hp, maxHealth: jade.maxHp, mod: 'Minecraft' }} s={s} cx={width / 2} visibility={1} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// 监守者这一刻的身子（给音爆跟着胸口走）
const wardenFrameOf = (w: WardenState): WardenFrame => ({
  p: w.p,
  entityYaw: w.yaw,
  forwardLean: w.lean ?? 0,
  props: { sec: w.sec, ...w.anims, walkCycle: w.walkCycle, headYaw: w.headYaw, headPitch: w.headPitch, tendril: w.tendril, hurt: w.hurt, heartbeatTicks: w.heartbeatTicks, layer: w.layer, animGain: w.animGain },
});
/** 音爆：蓄力的光和往里收的环跟着胸口走；被打断的到那一刻收掉、不出手 */
const boomLayersAt = (t: number, warden: WardenState | undefined) =>
  boomFxAt(t).map((f) => {
    const chest = warden ? wardenChest(wardenFrameOf(warden)) : f.plan.origin;
    const cut = f.boom.cutStory;
    const shocks = sonicBoomShocksAt(f.plan, chest).filter((s) => cut === undefined || s.sec < cut);
    return { f, chest, shocks, tubes: cut === undefined ? [f.plan.tube] : [], impacts: cut === undefined ? f.plan.impacts : [] };
  });

/** 特效照亮周围的灯：打中、爆炸、音爆、弓前风矢、气爆推冲环各给各的，并成一份交给画布（画布固定挂 6 盏、按亮度挑，库/特效/动态光.tsx） */
const fxLightsAt = (
  t: number,
  a: number,
  beat: Beat,
  fx: ReturnType<typeof hitFxAt>,
  booms: ReturnType<typeof boomLayersAt>,
  fans: readonly BowFanSpec[],
  shields: ReturnType<typeof shieldFxAt>,
  sword: SwordArtFrame,
  own: ScreenFx | undefined,
  boostRings: readonly BoostShockRingSpec[],
): FxLight[] => [
  ...(own?.lights ?? []),
  ...sword.lights,
  ...bowFanLights(fans, t),
  ...shields.flatMap((s) => shieldDamageLights(s.plan, t)),
  ...(beat.homingMortars ?? []).flatMap((v) => mortarLights(v.paths, a, v.cuts)),
  ...fx.flatMap((f) => (f.burst ? hitBurstLights(f.burst, t) : [])),
  ...fx.flatMap((f) => (f.explosion ? explosionLights(f.explosion, t) : [])),
  ...booms.flatMap((b) => sonicBoomLights(b.f.plan, t, b.chest)),
  ...boostRingLights(boostRings, t),
];

export const StoryPicture: React.FC<{ t: number; width: number; height: number; talk?: readonly SentenceCue[] }> = ({ t, width, height, talk = [] }) => {
  const { key, local } = segmentAt(t);
  const beat = beats[key];
  const a = actionTime(local, beat.stops);
  const fx = hitFxAt(t);
  const booms = boomLayersAt(t, beat.warden?.(a));
  const fans = beat.bowFans?.(a) ?? [];
  const fanShocks = bowFanShocks(fans);
  const shields = shieldFxAt(t);
  const shieldBursts = shields.flatMap((s) => s.plan.bursts);
  const bursts = [...fx.flatMap((f) => (f.burst ? [f.burst] : [])), ...shieldBursts];
  const dark = darknessAt(t);
  const sword = swordArtFrame(allSwordArts, t);
  const own = beat.fx?.(t);
  // 段内手配的起爆推冲环（换故事秒）+ 迫击炮火箭跳自动挂出的推冲环
  const beatBoostRings: BoostShockRingSpec[] = (beat.boostRings ?? []).map(({ t: bt, ...rest }) => ({ ...rest, sec: storyOf(key, bt) }));
  const hitBoostRings: BoostShockRingSpec[] = fx.flatMap((f) => (f.boostRing ? [f.boostRing] : []));
  const allBoostRings: BoostShockRingSpec[] = [...hitBoostRings, ...beatBoostRings];
  const darkLight = dark && darknessLighting(dark.sec, dark.durationSec, { normalFogNear: FOG_4X.near, normalFogFar: FOG_4X.far });
  const cam = coverCam(shakeCam(shotAt(beat, a).cam(cameraTime(local, beat.stops)), t, tameShakeImpacts([...fx.flatMap((f) => f.impacts), ...booms.flatMap((b) => b.impacts), ...hitBurstImpacts(shieldBursts), ...envImpactsAt(t)]), width / height));
  const wool = woolAt(t);
  const chests = chestsAt(t);
  const sensors = useMemo(() => sensorsFor(key), [key]);
  const pressedHide = storyPressedHideAt(t);
  const hide = useMemo(() => {
    const sensorBoxes = sensors.map((s) => hideCell(s.cell));
    return pressedHide.length ? [...sensorBoxes, ...pressedHide] : sensorBoxes;
  }, [sensors, pressedHide]);
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas
        cam={cam}
        width={width}
        height={height}
        segment="6-4-1"
        hideBlocks={hide.length ? hide : undefined}
        wool={wool.placed}
        growingWool={wool.growing}
        openedChests={chests.opened}
        breaks={{ plan: storyBreakPlan, sec: t }}
        fxLights={fxLightsAt(t, a, beat, fx, booms, fans, shields, sword, own, allBoostRings)}
        lightLevel={darkLight ? darkLight.light : 1}
        particleNearFade={PARTICLE_NEAR_FADE}
        // 碎块乘原版面明暗（复看丙 12-03：羊毛整块乘了，炸开、撞碎的碎块还是平白方片）
        debrisFaceShade
        debrisScreenCap={shotAt(beat, a).debrisCap ?? 0}
        chestOpening={chests.current && { chestId: chests.current.chestId, 开: chests.current.open, closeSec: chests.current.close, sec: t }}
      >
        {dark && <DarknessEffect sec={dark.sec} durationSec={dark.durationSec} overlay={false} minFogDist={48} fogColor={FOG_4X.color} normalFogNear={FOG_4X.near} normalFogFar={FOG_4X.far} />}
        <Actors beat={beat} a={a} t={t} talk={talk} />
        <Shrieks t={t} sensors={sensors} />
        {fans.length > 0 && <BowFans t={t} fans={fans} />}
        <HitLayer t={t} fx={fx} cam={cam} cut={storyOf(key, shotAt(beat, a).t0)} />
        {shields.map((s, i) => (
          <ShieldDamageFx key={`sh${i}`} plan={s.plan} sec={t} cam={cam} />
        ))}
        {beat.homingMortars?.map((v, i) => <HomingMortarFx key={`hm${i}`} paths={v.paths} sec={a} cuts={v.cuts} />)}
        {beat.knockbacks && <Knockbacks defs={beat.knockbacks} a={a} />}
        {beat.speedDashes && beat.speedDashes.length > 0 && <WindConeFx specs={beat.speedDashes} sec={a} nearFade={PARTICLE_NEAR_FADE} />}
        {allBoostRings.length > 0 && <BoostShockRingFx specs={allBoostRings} sec={t} nearFade={PARTICLE_NEAR_FADE} />}
        <EnvFxLayer fx={allEnvFx} sec={t} />
        {storyPressedPlan.pieces.length > 0 && <PressedBlocks plan={storyPressedPlan} sec={t} />}
        {woolBreakPlans.map((p, i) => (
          <BlockBreaks key={`wb${i}`} plan={p} sec={t} />
        ))}
        <SwordArtLayer frame={sword} />
        <Poofs t={t} />
        <WarpParticles t={t} />
        <Crumbs t={t} />
        {own?.puffs && own.puffs.length > 0 && <DustPuffs puffs={own.puffs} sec={t} />}
        {own?.glows && own.glows.length > 0 && <GlowQuads items={own.glows} />}
        {own?.bloom && own.bloom.length > 0 && <BloomGlowQuads items={own.bloom} />}
        {/* 刀光、招架闪光的泛光（夜幕的 bloom 管线）由它画场景；扭曲在它画完以后扭（冲击扭曲.tsx 的挂法） */}
        <NightfallBloom />
        {booms.map((b, i) => (
          <SonicBoomFx key={`b${i}`} plan={b.f.plan} sec={t} chest={b.chest} />
        ))}
        <ShockDistortion sec={t} shocks={[...fx.flatMap((f) => f.shocks), ...booms.flatMap((b) => b.shocks), ...fanShocks.shocks, ...hitBurstShocks(shieldBursts), ...envShocksAt(t), ...swordArtShocksAt(t), ...boostRingShocks(beatBoostRings)]} tubes={[...booms.flatMap((b) => b.tubes), ...fanShocks.tubes]} drawsScene={false} />
        {/* 次元斩乙的屏幕碎裂、反色在泛光、扭曲之后画；它自己在反色的那两帧，打中的反色帧让开（两次反色会抵消） */}
        <SpaceShatter shatter={sword.shatter} />
        <InvertFlash state={sword.shatter && sword.shatter.invert > 0 ? null : invertFrameAt(bursts, t)} />
      </AncientCity4xCanvas>
      <ScreenCracks plans={bursts} sec={t} cam={cam} width={width} height={height} />
      <ChestUiLayer t={t} cam={cam} width={width} height={height} />
      <HudLayer beat={beat} a={a} t={t} cam={cam} width={width} height={height} />
    </AbsoluteFill>
  );
};

/** 各段 画面.tsx 用：段内秒换成故事秒交给 StoryPicture（14 段的画面都是这一份）。clock：这一段的画面钟（段内画面秒 → 段内故事秒，慢放、快进用，两头要恒等；6-风矢借道 放箭慢放） */
export const storySegPicture = (key: SegKey, seg: SegmentDef, soundUrl: SoundUrl, sentences: readonly LineSentence[] = [], clock?: (sec: number) => number) => {
  const talk = talkCues(sentences);
  return definePicture(seg, soundUrl, () => {
    const { sec } = useSeg(seg);
    return <StoryPicture t={storyAt(key, clock ? clock(sec) : sec)} width={seg.width} height={seg.height} talk={talk} />;
  });
};
