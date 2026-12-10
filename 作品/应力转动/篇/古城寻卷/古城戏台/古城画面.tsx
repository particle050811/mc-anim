// 古城各段（第 6 章第 4 场、第 7 章）共用的画布 `AncientCity4xCanvas`：放大 4 倍的新城网格（模型/场景/古城4x.tsx，夜视光照同 模型/场景/古城.tsx，雾和视距照游戏最大视距）、
// 机位、地上的羊毛、换成战利品箱的箱子；还有带刀鞘和刀的李樱。羊毛、箱子号、哪段开过哪只箱子从 ../古城4x布局.ts 取。
import { ThreeCanvas } from '@remotion/three';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/model/parts.tsx';
import { LiYing } from '@库/角色/李樱.tsx';
import type { Mouth } from '@库/角色/口型.ts';
import { type FigurePose, bladeInHand } from '@库/角色/骨架.tsx';
import { DrawnKatana, KATANA_DIMS, Sheath, WornSheath } from '@库/物品/拔刀剑.tsx';
import { Chest, chestState, lootrTex, type Toggle, type ChestFacing } from '@库/物品/箱子.tsx';
import { WoolBlocks } from '@库/物品/羊毛.tsx';
import { GuchengLight } from '../../../地点/古城4x/古城.tsx';
import { FOG_4X, Gucheng4x, partAt, tilesInView, VIEW_DISTANCE_4X } from '../../../地点/古城4x/古城4x.tsx';
import { SlamGround, slamHideBlocks } from '../边城砸地/震地.tsx';
import { AncientCityLightTrial } from '../../../地点/古城4x/光体试看.tsx';
import { BlockBreaks, cellBrokenAt, DebrisFaceShade, DebrisScreenCap, type BreakPlan } from '@库/特效/方块崩碎.tsx';
import type { TimedHideGroup } from '@engine/voxel/方块网格.tsx';
import { partitionTimedHideGroups } from '@engine/voxel/方块网格补面.ts';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { SelfLightLayer } from '@engine/light/环境部件.tsx';
import { overworldMix } from '@engine/light/光照配比.ts';
import chestTable4x from 'asset:数据/场景/古城4x箱子';
import { allWool, woolBlockAt, woolOrder, openedBefore, checkChestEvent, type BlockPos, type WoolName, type AncientCitySegment } from '../../../地点/古城4x/布局.ts';
import { rad } from '@engine/core/数学.ts';
import { sceneToThree } from '@engine/core/three换算.ts';
import { lensToFov, type Cam } from '@engine/core/机位.ts';
// 场景坐标 (x, y, z) Z 朝上 → three.js (x, z, -y) Y 朝上
// 把 three 相机摆到机位：焦距按 36mm 横向画幅换算，three.js 用竖向视角
const aimCamera = (cam: THREE.PerspectiveCamera, camSpec: Cam, aspect: number, far: number) => {
  cam.fov = lensToFov(camSpec.lens, aspect);
  cam.aspect = aspect;
  cam.near = 0.05;
  cam.far = far;
  cam.position.copy(sceneToThree(camSpec.pos));
  cam.up.set(0, 1, 0);
  cam.lookAt(sceneToThree(camSpec.tgt));
  if (camSpec.roll) cam.rotateZ(rad(camSpec.roll));
  cam.updateProjectionMatrix();
};
const Rig: React.FC<{ c: Cam; far?: number }> = ({ c: camSpec, far = 900 }) => {
  const { camera, size, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = 1.0;
  aimCamera(camera as THREE.PerspectiveCamera, camSpec, size.width / size.height, far);
  return null;
};

// 箱子方块 [x, y, z]（游戏坐标）在网格里的那一格，用来把网格里画死的箱子藏掉
const chestHideBox = ([x, y, z]: number[]) => [x + 720 + 0.02, 239 - z + 0.02, y + 50 + 0.001, x + 721 - 0.02, 240 - z - 0.02, y + 51 - 0.02];

// 地上的羊毛：placed 是已放下的（底面中心）；刚放下的一块用 pop（0～1）从小长到整块（各段 1/12～1/8 秒长满）。
export const PlacedWool: React.FC<{ blocks: V3[]; popping?: { p: V3; k: number }[] }> = ({ blocks, popping = [] }) => (
  <>
    {blocks.length > 0 && <WoolBlocks blocks={blocks} />}
    {/* 绕方块中心长：WoolBlocks 只认整格（底面中心 x、y 是 .5、z 是整数），画 (0,0,0) 那一格再挪回半格。原来写 [0, 0, −0.5]，取整落到 (0,0,0)，
        长的那 0.1 秒整块往东、北、上各偏半格，长满才跳回原位（12-03 起组查的，看片甲 #10 垫羊毛那一下白片闪 2 帧） */}
    {popping.map((b, i) => (
      <group key={i} position={[b.p[0], b.p[1], b.p[2] + 0.5]} scale={Math.max(0.01, b.k)}>
        <group position={[-0.5, -0.5, -0.5]}>
          <WoolBlocks blocks={[[0.5, 0.5, 0]]} />
        </group>
      </group>
    ))}
  </>
);

const groupTransform = (mat?: THREE.Matrix4) => {
  if (!mat) return {};
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  mat.decompose(position, quaternion, new THREE.Vector3());
  return { position, quaternion };
};

// 李樱：左腰挂刀鞘（刀在鞘里时露刀柄）；bladeOn 时右手握出鞘的刀，刀的方向按 骨架.tsx 的 bladeInHand（身体坐标里的角度）
// handR：刀没出鞘时右手里拿的别的东西（6-4-1 开头还握着 6-3-6 的重锤）；handL：左手拿的（背在身后按传送石）；嘴：说话的口型（src/lib/口型.ts）
// saya：刀连鞘整把握在右手（连鞘横抽）：方向照 blade、bladeSide，鞘口贴着护手、柄还在拳头里；腰上不挂鞘。不给 = 原样
// sheath / sheathBlade：收刀约束（库/物品/拔刀剑收刀.ts）算出来的鞘相对左腰挂点变换、刀相对鞘变换；收刀那几帧刀由鞘带着画，确保刀尖精准入鞘不穿模
export const LiYingWithBlade: React.FC<{ pose: FigurePose; bladeOn?: boolean; blade?: number; bladeSide?: number; saya?: boolean; sheath?: THREE.Matrix4; sheathBlade?: THREE.Matrix4; handR?: React.ReactNode; handL?: React.ReactNode; mouth?: Mouth }> = ({ pose, bladeOn = false, blade = 0, bladeSide = 0, saya = false, sheath, sheathBlade, handR, handL, mouth: mouth }) => (
  <LiYing
    pose={pose}
    mouth={mouth}
    handL={handL}
    hipL={
      saya ? undefined : sheath ? (
        <group {...groupTransform(sheath)}>
          <Sheath sheathed={!bladeOn} />
          {bladeOn && sheathBlade && (
            <group {...groupTransform(sheathBlade)}>
              <DrawnKatana />
            </group>
          )}
        </group>
      ) : (
        <WornSheath sheathed={!bladeOn} />
      )
    }
    handR={
      saya ? (
        <group quaternion={bladeInHand(pose, blade, bladeSide)}>
          <group position={[0, 0, KATANA_DIMS.tsubaZ]}>
            <Sheath sheathed />
          </group>
        </group>
      ) : bladeOn && !sheathBlade ? (
        <group quaternion={bladeInHand(pose, blade, bladeSide)}>
          <DrawnKatana />
        </group>
      ) : bladeOn ? (
        undefined
      ) : (
        handR
      )
    }
  />
);

// ======================= 古城4x 画布（放大 4 倍的新城） =======================
// 城里的箱子：401 只 quark:ancient_chest（夸克换掉了结构里的原版箱子），镜头里一律画成 Lootr 战利品箱（用户 10-02：小说第 1 章点名 Lootr）：
//   网格里那只用 hide 藏掉，原位放 模型/物品/箱子.tsx 的共用箱子（开盖、已开贴图都在那里）。
// 朝向（facing = 锁扣那面朝哪）从片场存档 片场-古城4x 的 region 文件离线读方块属性：工具/游戏取材/古城4x/读箱子朝向.py → 模型/场景/古城4x箱子.json
//   （全是单箱；号 = 工具/游戏取材/古城4x/out/量测.json 的编号，即 00-说明.md、古城4x布局.ts 里的 #210 等）。
export type AncientCity4xChest = { chestId: number; block: V3; facing: ChestFacing; tile: string };
export const chests4x: AncientCity4xChest[] = (chestTable4x as unknown as { 号: number; block: number[]; facing: string }[]).map((c) => ({
  chestId: c.号,
  block: c.block as V3,
  facing: c.facing as ChestFacing,
  tile: partAt(c.block[0], c.block[2]) ?? '',
}));
const CHEST_HIDE_4X = chests4x.map((c) => chestHideBox(c.block));
// 这一段里开关的那只箱子：箱子号 + 几秒开、几秒关、这一帧几秒（按这一段自己的钟）
export type ChestOpening = { chestId: number } & Toggle;
// 挑块用的相机（不是画布里那台）
const pickCamera = new THREE.PerspectiveCamera();
const viewCamera = (cam: Cam, aspect: number) => {
  aimCamera(pickCamera, cam, aspect, VIEW_DISTANCE_4X);
  return pickCamera;
};

// 羊毛：名字（古城4x布局.ts 的 全部羊毛，如 'P1'、'F1'、'C'）或羊毛条目 [方块 x, 站立面 y, 方块 z]（同布局文件的写法）
export type AncientCity4xWool = WoolName | BlockPos;
const woolCell = (w: AncientCity4xWool): BlockPos => (typeof w === 'string' ? allWool[w] : w);
// 按 羊毛顺序 垫到第几块为止（含）：已垫羊毛('B') = 6-4-1 一路垫下来的 P1～B
export const placedWoolThrough = (last: WoolName): WoolName[] => woolOrder.slice(0, woolOrder.indexOf(last) + 1);

// 视距、雾照游戏最大视距（模型/场景/古城4x.tsx 的 `FOG_4X`），网格块按视锥挑（`tilesInView`），各段不另给（用户 10-19 定：远处不露底，新段默认就是满视距）。
// 黑暗之类要改雾的，在画布里放 模型/特效/黑暗效果.tsx 的 `DarknessEffect`（平时的雾传 `FOG_4X`）。
// 羊毛：已经放下的；长羊毛：正在放的那几块（k 0～1，同 羊毛们 的 popping）。
// 段：剧情走到哪一段（../古城4x布局/箱子.ts 的 古城段序），这一段以前开过的箱子画已开贴图。
// 开箱：这一段里开关的那只箱子，号 + 几秒开、几秒关、这一帧几秒（模型/物品/箱子.tsx 的 开关），开度和已开贴图都按它算。
// hide / hideBlocks：镜头自己要藏的（参考模型坐标的盒子，同 BlockMesh），城里全部箱子的藏匿盒已经自动加在前面。
// breaks：方块崩碎（库/特效/方块崩碎计划.ts 的 planBreaks 算的计划 + 同一个钟的这一刻）：碎格并进网格的按方块藏（只给碰到的块）、碎掉的箱子不画、画洞壁碎块粒子烟尘。不给就和原来一样。
// lightLevel：夜视灯的亮度倍数（黑暗效果压暗时 < 1，库/特效/黑暗效果.tsx 的 darknessLighting），方块自发光一起乘；不给就和原来一样。
// fxLights：特效照亮周围的灯（库/特效/动态光.tsx，爆炸、刀光、音爆各自给的 FxLight 并起来）；给了（哪怕空数组）就固定挂 6 盏，不给不挂（灯数一变受光材质要重编着色器）。
// particleNearFade：画布里没自己给 nearFade 的粒子离镜头多近就淡掉（库/特效/粒子面片.tsx 的 ParticleNearFade）；不给就和原来一样。
export const AncientCity4xCanvas: React.FC<{
  cam: Cam;
  width: number;
  height: number;
  segment: AncientCitySegment;
  wool?: AncientCity4xWool[];
  growingWool?: { w: AncientCity4xWool; k: number }[];
  chestOpening?: ChestOpening;
  hide?: number[][];
  hideBlocks?: number[][];
  /** 随同一时钟分批藏格（如受压方块计划的 hideGroups）：经着色器按时刻隐藏，不重建网格 */
  timedHideBlocks?: readonly TimedHideGroup[];
  timedHideSec?: number;
  /** 本段在定时藏格时钟上的 [起, 止] 秒：段前已藏的并进静态 hideBlocks，段后才藏的跳过，避免切开本段用不到的合并大面 */
  timedHideWindow?: readonly [number, number];
  /** 开过的箱子号（给了就不按 段 查老的开箱账本，也不核对 开箱 登没登记：古城借刀那几段自己记账，见 篇/古城寻卷/借刀/戏/全场.ts） */
  openedChests?: readonly number[];
  breaks?: { plan: BreakPlan; sec: number };
  lightLevel?: number;
  fxLights?: readonly FxLight[];
  particleNearFade?: readonly [number, number];
  /** 方块崩碎的碎块乘原版面明暗（库/特效/方块崩碎.tsx 的 DebrisFaceShade）；不给就和原来一样 */
  debrisFaceShade?: boolean;
  /** 碎块在画面上超过画高几成就缩没（库/特效/方块崩碎.tsx 的 DebrisScreenCap）；不给就和原来一样 */
  debrisScreenCap?: number;
  children?: React.ReactNode;
}> = ({ cam, width, height, segment: segment, wool: wool = [], growingWool = [], chestOpening: chestOpening, hide, hideBlocks, timedHideBlocks, timedHideSec, timedHideWindow, openedChests, breaks, lightLevel, fxLights, particleNearFade, debrisFaceShade, debrisScreenCap, children }) => {
  // 每帧按视锥重挑；块名没变就用同一个数组（Gucheng4x 不重挂网格）
  const inView = tilesInView(viewCamera(cam, width / height)).join();
  const drawParts = useMemo(() => inView.split(','), [inView]);
  const drawnSet = useMemo(() => new Set(drawParts), [drawParts]);
  const hideBoxes = useMemo(() => (hide?.length ? [...CHEST_HIDE_4X, ...hide] : CHEST_HIDE_4X), [hide]);
  // 6-3-6 砸地震飞的方块是真挪走的（../6-3-6/震地.tsx）：Gucheng4x 已按块筛盒子，固定并进 hideBlockBoxes 不再因「中」进出视锥重建整城
  const slamShown = drawnSet.has('中');
  const breakHideGroups = breaks?.plan.hideGroups;
  const winStart = timedHideWindow?.[0];
  const winEnd = timedHideWindow?.[1];
  const { staticHideBlocks, activeTimedHides } = useMemo(() => {
    const merged: TimedHideGroup[] = [];
    if (timedHideBlocks?.length) merged.push(...timedHideBlocks);
    if (breakHideGroups?.length) merged.push(...breakHideGroups);
    const base = hideBlocks?.length ? [...slamHideBlocks, ...hideBlocks] : slamHideBlocks;
    if (!merged.length) return { staticHideBlocks: base, activeTimedHides: undefined };
    if (winStart !== undefined && winEnd !== undefined) {
      const { staticBoxes, timedGroups } = partitionTimedHideGroups(merged, winStart, winEnd);
      return {
        staticHideBlocks: staticBoxes.length ? [...base, ...staticBoxes] : base,
        activeTimedHides: timedGroups.length ? timedGroups : undefined,
      };
    }
    return { staticHideBlocks: base, activeTimedHides: merged };
  }, [hideBlocks, timedHideBlocks, breakHideGroups, winStart, winEnd]);
  const hideTimeSec = breaks?.sec ?? timedHideSec;
  if (chestOpening && !openedChests) checkChestEvent(segment, chestOpening.chestId);
  const openedIds = openedChests ?? openedBefore(segment);
  const own = chestOpening && { chestId: chestOpening.chestId, ...chestState(chestOpening) };
  const woolPositions4x = wool.map((w) => woolBlockAt(woolCell(w)));
  return (
    <ThreeCanvas width={width} height={height} gl={{ antialias: true }} dpr={canvasDpr(1)}>
      <color attach="background" args={[FOG_4X.color]} />
      <fog attach="fog" args={[FOG_4X.color, FOG_4X.near, FOG_4X.far]} />
      <Rig c={cam} far={VIEW_DISTANCE_4X} />
      {lightLevel !== undefined && <SelfLightLayer k={overworldMix.selfLight * lightLevel} />}
      <ParticleNearFade.Provider value={particleNearFade}>
      <DebrisFaceShade.Provider value={debrisFaceShade ?? false}>
      <DebrisScreenCap.Provider value={debrisScreenCap ?? 0}>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <GuchengLight brightness={lightLevel ?? 1} />
        {fxLights && <FxLightPool lights={fxLights} />}
        <Gucheng4x parts={drawParts} hide={hideBoxes} hideBlocks={staticHideBlocks} timedHideBlocks={activeTimedHides} timeSec={hideTimeSec} />
        <AncientCityLightTrial camPos={cam.pos} />
        {slamShown && <SlamGround />}
        {chests4x
          .filter((c) => drawnSet.has(c.tile) && !(breaks && cellBrokenAt(breaks.plan, c.block, breaks.sec)))
          .map((c) => {
            const mine = own?.chestId === c.chestId ? own : undefined;
            return (
              <Chest
                key={c.chestId}
                p={[c.block[0] + 720.5, 239.5 - c.block[2], c.block[1] + 50]}
                facing={c.facing}
                openness={mine?.openness ?? 0}
                贴图={lootrTex(openedIds.includes(c.chestId) || !!mine?.opened)}
                selfLight={0.4}
              />
            );
          })}
        <PlacedWool blocks={woolPositions4x} popping={growingWool.map(({ w: woolId, k }) => ({ p: woolBlockAt(woolCell(woolId)), k }))} />
        {breaks && <BlockBreaks plan={breaks.plan} sec={breaks.sec} />}
        {children}
      </group>
      </DebrisScreenCap.Provider>
      </DebrisFaceShade.Provider>
      </ParticleNearFade.Provider>
    </ThreeCanvas>
  );
};
