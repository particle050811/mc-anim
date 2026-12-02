// 古城借刀 14 段共用的画面：故事秒 t 这一刻，照那一段的戏（戏/<段>.ts）在古城4x 画布上摆人、怪、投射物、羊毛、箱子，镜头取那一段当下的镜，
// 再叠画面上的字（箱子界面、古卷提示）。各段的 画面.tsx 只传故事秒进来。
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg, type SoundUrl } from '@engine/段/段画面.tsx';
import type { SegmentDef } from '@engine/段/段定义.ts';
import type { Cam } from '@engine/core/机位.ts';
import { rad } from '@engine/core/数学.ts';
import { AncientCity4xCanvas, LiYingWithBlade } from '../古城戏台/古城画面.tsx';
import { HuangPan, LiuXinzhong } from '../../../角色/追兵.tsx';
import { Warden } from '@库/生物/监守者.tsx';
import { Vex } from '@库/生物/恼鬼.tsx';
import { Arrow } from '@库/物品/箭.tsx';
import { bowTextureFor } from '@库/物品/弓.tsx';
import { MaceInHand } from '@库/物品/重锤.tsx';
import { HeldWarpStone } from '@库/物品/传送石.tsx';
import { CreeperHead } from '@库/特效/苦力怕迫击炮.tsx';
import { MagicShield } from '@库/特效/护盾术.tsx';
import { ShriekRings } from '@库/特效/尖啸声波.tsx';
import { VibrationSignal, vibrationTravelTicks } from '@库/特效/振动粒子.tsx';
import { SculkSensor } from '@库/特效/幽匿感测体.tsx';
import { ChestScreen, chestWindowOverLid } from '@库/界面/箱子界面.tsx';
import { PonderCallout } from '@库/界面/思索.tsx';
import { slotPos } from '@库/界面/箱子格子.ts';
import { CHEST } from '@库/物品/箱子.tsx';
import { G4 } from '../../../地点/古城4x/古城4x坐标.ts';
import { segmentAt, segmentSpans, storyAt, type SegKey } from './时钟.ts';
import { cellFloor, cellMid } from './地点.ts';
import { actionTime, type Beat, type BlockPos, type BowFanSpec, type HandItem } from './戏/类型.ts';
import { BowFans, type BowWindFan } from '../古城战局/弓前风扇.tsx';
import { add3, scale3 } from './动作/关键帧.ts';
import { allPulses, allShrieks, beats, chestsAt, woolAt } from './戏/全场.ts';
import { chestUiAt } from './界面.ts';

/** 这一段、动作秒 a 用哪一镜 */
export const shotAt = (beat: Beat, a: number) => beat.shots.find((s) => a >= s.t0 && a < s.t1) ?? beat.shots[beat.shots.length - 1];
/** 故事秒 t 的镜头（各段画面和地形视图都用这一份） */
export const camAt = (t: number): Cam => {
  const { key, local } = segmentAt(t);
  const beat = beats[key];
  const a = actionTime(local, beat.stops);
  return shotAt(beat, a).cam(a);
};

const handItem = (item: HandItem | undefined, sec: number) => {
  if (item === 'mace') return <MaceInHand />;
  if (item === 'warp') return <HeldWarpStone sec={sec} />;
  return undefined;
};

const Actors: React.FC<{ beat: Beat; a: number; t: number }> = ({ beat, a, t }) => {
  const ly = beat.liYing(a);
  const hp = beat.huangPan(a);
  const liu = beat.liuXinzhong(a);
  const warden = beat.warden?.(a);
  return (
    <>
      {!ly.hidden && <LiYingWithBlade pose={ly.pose} bladeOn={ly.blade.drawn} blade={ly.blade.angle} bladeSide={ly.blade.side} handR={ly.blade.drawn ? undefined : handItem(ly.handR, t)} />}
      {!hp.hidden && <HuangPan pose={hp.pose} bow={bowTextureFor((hp.bowPull ?? 0) > 0, hp.bowPull ?? 0)} />}
      {!liu.hidden && <LiuXinzhong pose={liu.pose} staffSide={liu.staffSide} hurt={liu.hurt} />}
      {warden && !warden.hidden && (
        <group position={warden.p} rotation={[0, 0, rad(warden.yaw)]}>
          <group rotation={[rad(-(warden.lean ?? 0)), 0, 0]}>
            <Warden sec={warden.sec} {...warden.anims} walkCycle={warden.walkCycle} headYaw={warden.headYaw} headPitch={warden.headPitch} tendril={warden.tendril} hurt={warden.hurt} heartbeatTicks={warden.heartbeatTicks} />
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
        return sh ? <MagicShield at={sh.at} dir={sh.dir} sec={sh.sec} fade={sh.fade} /> : null;
      })()}
    </>
  );
};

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
const hideCell = ([x, y, z]: BlockPos) => [x + 720 + 0.02, 239 - z + 0.02, y + 50 + 0.001, x + 721 - 0.02, 240 - z - 0.02, y + 51 - 0.02];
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
    {allShrieks.map((s, i) => (t >= s.story && t < s.story + 4 ? <ShriekRings key={`r${i}`} p={cellFloor(s.shrieker)} sec={t - s.story} /> : null))}
  </>
);

// 弓前鼓风机：大小、转速同旧古城的满风（古城战局/戏/黄叛.ts 的 fullWind）
const FAN_SIZE = 0.3;
const toFan = (f: BowFanSpec): BowWindFan => {
  const center = add3(f.tip, scale3(f.dir, 0.04 + FAN_SIZE / 2));
  return { visibility: f.visibility, dir: f.dir, 心: center, mouth: add3(center, scale3(f.dir, FAN_SIZE / 2)), sideLength: FAN_SIZE, spinStart: f.spinStart, windStop: f.windStop, rotSpeedRpm: 256, fastForward: 880, seed: f.seed };
};

const ChestUiLayer: React.FC<{ t: number; cam: Cam; width: number; height: number }> = ({ t, cam, width, height }) => {
  const ui = chestUiAt(t);
  if (!ui || ui.visibility <= 0) return null;
  const lidTop = G4(ui.block[0] + 0.5, ui.block[1] + CHEST.lidOpenRimHeight, ui.block[2] + 0.5);
  const win = chestWindowOverLid(lidTop, cam, ui.anchorX, width, height);
  const s = win.s;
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

export const StoryPicture: React.FC<{ t: number; width: number; height: number }> = ({ t, width, height }) => {
  const { key, local } = segmentAt(t);
  const beat = beats[key];
  const a = actionTime(local, beat.stops);
  const cam = shotAt(beat, a).cam(a);
  const wool = woolAt(t);
  const chests = chestsAt(t);
  const sensors = useMemo(() => sensorsFor(key), [key]);
  const hide = useMemo(() => sensors.map((s) => hideCell(s.cell)), [sensors]);
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas
        cam={cam}
        width={width}
        height={height}
        segment="6-4-1"
        hide={hide.length ? hide : undefined}
        wool={wool.placed}
        growingWool={wool.growing}
        openedChests={chests.opened}
        chestOpening={chests.current && { chestId: chests.current.chestId, 开: chests.current.open, closeSec: chests.current.close, sec: t }}
      >
        <Actors beat={beat} a={a} t={t} />
        <Shrieks t={t} sensors={sensors} />
        {beat.bowFans && <BowFans t={t} fans={beat.bowFans(a).map(toFan)} />}
      </AncientCity4xCanvas>
      <ChestUiLayer t={t} cam={cam} width={width} height={height} />
    </AbsoluteFill>
  );
};

/** 各段 画面.tsx 用：段内秒换成故事秒交给 StoryPicture（14 段的画面都是这一份） */
export const storySegPicture = (key: SegKey, seg: SegmentDef, soundUrl: SoundUrl) =>
  definePicture(seg, soundUrl, () => {
    const { sec } = useSeg(seg);
    return <StoryPicture t={storyAt(key, sec)} width={seg.width} height={seg.height} />;
  });
