// 实测地面来自各地形包的第 0 级。外部脚点和镜头用局部 three 坐标，VoxelWorld 与加载计划在地形包坐标里对同一台相机选区段。
import { gameToScene, sceneToGame, type Origin, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lensToFov, rigSpline, type SplineKey } from '@engine/core/机位.ts';
import { hermite, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { terrainIds, type Realm } from './地形包.ts';

export { terrainIds, type Realm };

type Location = { center: V3; origin: Origin; heightRange: [number, number]; farM: number };
const zero: Origin = [0, 0, 0];

export const locations: Record<Realm, Location> = {
  nether: { center: [898.5, 50, -299.5], origin: zero, heightRange: [0, 128], farM: 184 },
  end: { center: [1268.5, 59, 190.5], origin: zero, heightRange: [0, 256], farM: 204 },
  sky: { center: [364.5, 169, 224.5], origin: zero, heightRange: [0, 256], farM: 204 },
  earth: { center: [7966.5, 110, -5495.5], origin: [24576, 64, -4096], heightRange: [-128, 256], farM: 272 },
};

const aspect = 1280 / 720;
const key = (sec: number, eye: V3, target: V3, fov: number, roll: number): SplineKey =>
  [sec, { pos: gameToScene(eye), tgt: gameToScene(target), lens: fovToLens(fov, aspect), roll }];

// 同在 1.4 秒触地。近地借横移交代柱子与怪物的距离，爆开时短退，碎块飞过前景后再抬升。
const tracks: Record<Realm, SplineKey[]> = {
  nether: [
    key(0, [37, 45, 7], [-5, 6, -4], 63, -10),
    key(0.60, [24, 28, 9], [-2, 5, -1], 56, -6),
    key(1.06, [13.1, 9, 7.2], [0, 4.7, 0], 51, 1.6),
    key(1.40, [7.25, 1.74, 5.8], [0, 3.95, 0], 58, 3.1),
    key(1.54, [7.3, 1.96, 7.2], [0, 3.4, 0], 62, 1.2),
    key(1.94, [6.7, 2.8, 9.4], [0, 3.9, 0], 57, -2.6),
    key(2.29, [11, 14, 20], [-5, 0, -8], 62, -4.5),
    key(2.56, [20, 52, 38], [-13, -11, -18], 65, -6),
    key(2.9, [39, 149, 53], [-18, -10, -23], 67, -3.1),
    key(3.27, [77, 242, 66], [-29, 2, -29], 62, -.6),
    key(3.60, [98, 285, 73], [-47, 12, -43], 57, 1.8),
  ],
  end: [
    // 先沿着落光向下追，冲击后再让横向旋转显出一圈碎块。
    key(0, [12, 97, -25], [0, 17, 0], 53, -4),
    key(.48, [7, 63, -18], [0, 14, 0], 43, -12),
    key(.92, [-2, 30, -12], [0, 8, 0], 47, -16),
    key(1.26, [-5.2, 13, -9.6], [0, 5, 0], 51, -6),
    key(1.43, [-3.2, 8.6, -9.4], [0, 3.84, 0], 58, 0),
    key(1.60, [1.3, 6.4, -11.2], [0, 3.36, 0], 55, 5),
    key(1.79, [5.2, 9.4, -14.1], [0, 3.3, 0], 58, 7),
  ],
  sky: [
    // 沿岛侧切入。岛缘爆散时不随地块一同抬升，留出下方的落差和云海。
    key(0, [-38, 24, 23], [0, 9, -4], 59, -5),
    key(.55, [-26, 16, 10], [0, 7, -2], 52, 1.3),
    key(1.03, [-13, 6.5, 8.2], [0, 4.9, 0], 46, 5),
    key(1.38, [-8, 4.3, 7.1], [0, 3.87, 0], 58, 2),
    key(1.66, [-9.4, 4.1, 6.2], [0, 3.3, -1], 58, -2),
    key(1.95, [-15, 9.6, 10.4], [0, 3.6, -2], 56, -7),
    key(2.25, [-33, 26, 18], [3, 1, -5], 60, -9),
    key(2.6, [-76, 81, 31], [6, -8, -16], 61, -5),
    key(2.96, [-108, 242, 48], [-11, -21, -15], 60, 2),
    key(3.30, [-114, 404, 72], [-67, -15, -1], 58, 4),
    key(3.6, [-109, 489, 98], [-90, -11, 5], 56, 2),
  ],
  earth: [
    key(0, [12, 4, -5], [1, 3.86, -1], 54, -4),
    key(.6, [9.6, 2.9, -6], [.55, 4.18, 0], 54, -3),
    key(1.06, [8.2, 2.3, -5.2], [0, 4.32, 0], 57, -1),
    key(1.40, [8.4, 1.8, -4.8], [0, 3.95, 0], 57, 2.5),
    key(1.54, [8.6, 2.1, -6.5], [0, 3.4, 0], 61, 1.5),
    key(1.73, [10.9, 4.1, -10.1], [0, 3.6, -1], 60, -2),
    key(1.95, [26, 19, -28], [0, 3, 0], 64, -5),
    key(2.22, [64, 85, -71], [-4, 0, 0], 63, -6),
    key(2.58, [115, 207, -132], [-23, -22, 14], 62, -3),
    key(2.98, [145, 333, -167], [-36, -47, 19], 61, -1.8),
    key(3.48, [166, 440, -189], [-59, -46, 37], 60, -.4),
    key(3.92, [233, 425, -247], [-88, -28, 68], 57, .6),
    key(4.23, [263, 304, -284], [-76, 17, 63], 59, .72),
    key(4.60, [258, 184, -302], [-76, 151, 46], 58, .35),
    key(5.10, [248, 158, -301], [-79, 159, 34], 57, 0),
  ],
};

// 末地俯冲从主岛和东侧外岛同框开始，负时刻属于上一段。按高度的对数插值，
// 在接近岛面时把下降速度连续收至 71 格/秒，和地面镜头过界时不换机位。
export const islandLead = 1.12;
export const islandArrowHeight = (local: number) => 29.1 - 19*local - 212*local**3;
export function diveRig(sec: number) {
  const u = (sec + islandLead) / islandLead;
  const h = Math.exp(hermite(Math.log(1340), -4.1*islandLead, Math.log(97), -.731*islandLead, u));
  const travel = 1 - smoothstep(-1.21, -.575, sec);
  const x = -409*travel, z = -37*travel;
  const angle = lerp(3.055, Math.atan2(12,-25), smoothstep(-1.15,.02,sec));
  const range = h*lerp(.051,Math.hypot(12,25)/97,smoothstep(-1.1,-.02,sec));
  return key(sec, [x+range*Math.sin(angle), h, z+range*Math.cos(angle)],
    [x,17-17*travel,z], lerp(47,53,smoothstep(-.98,-.11,sec)), -4+3*travel)[1];
}

const pose = (realm: Realm, sec: number) => {
  if (realm==='end' && sec<0) return diveRig(sec);
  if (realm==='end' && sec>1.79) {
    // 先跟飞溅的末地石同行，随后大幅拔升，让同一片岛的边界入画，给爆破范围一个参照。
    const u=Math.min(1,(sec-1.79)/1.81);
    const opening=smoothstep(0,.88,u);
    const ramp = Math.min(1,u/.63);
    const distance=Math.exp(hermite(Math.log(16.22),9.15,Math.log(1080),.38,ramp))*(1+.32*smoothstep(.51,1,u));
    const pitch=lerp(.386,1.387,smoothstep(-.017,.48,u));
    const yaw=.353+.46*Math.sin(u*Math.PI)-.22*u;
    const x=114*opening, y=lerp(3.3,0,opening), z=45*opening;
    const plane=distance*Math.cos(pitch);
    return key(sec,[x+plane*Math.sin(yaw),y+distance*Math.sin(pitch),z-plane*Math.cos(yaw)],
      [x,y,z],58-11*opening,7*(1-opening)-2*u)[1];
  }
  return rigSpline(tracks[realm], sec, { endMode: realm==='earth' ? '停' : '带速' });
};

export const shots = (realm: Realm, sec: number) => {
  const rig = pose(realm, sec);
  return { eye: sceneToGame(rig.pos), target: sceneToGame(rig.tgt), fov: lensToFov(rig.lens, aspect), roll: rad(rig.roll ?? 0) };
};

export const anchor = (realm: Realm): V3 => {
  const { center, origin } = locations[realm];
  return sceneToGame(gameToScene(center, origin));
};

export const domainView = (realm: Realm, sec: number): TerrainCanvasView => {
  const { farM: baseFar, heightRange } = locations[realm];
  const rig = pose(realm, sec);
  const overlook=realm==='earth'?810*smoothstep(1.7,3.23,sec)+1096*smoothstep(2.48,3.92,sec)
    : realm==='sky'?628*smoothstep(1.85,3.16,sec)
    : realm==='nether'?424*smoothstep(1.83,3.28,sec):0;
  const farM = Math.max(baseFar+overlook, Math.ceil(rig.pos[2]*1.94));
  const offset = anchor(realm);
  const absolute = (p: V3) => gameToScene(sceneToGame(p, offset));
  const pos = absolute(rig.pos), tgt = absolute(rig.tgt);
  return {
    canvas: '主',
    world: importedPlanWorld(terrainIds(realm)[0]),
    farM,
    heightRange,
    pixel: LevelParams.视频.pixel,
    place(camera, ratio) {
      placeCamera(camera, { ...rig, pos, tgt }, ratio, { near: Math.max(.075, rig.pos[2] / 2500), far: Math.max(520,farM*1.3) });
      return pos;
    },
  };
};

export const terrainPlan = (realm: Realm) =>
  defineTerrainView({ width: 1280, height: 720, at: (sec) => [domainView(realm, sec)] });

// 四个脚点均取整格顶面中心。横向 x 向东，逐行 z 向南，空格在 9 米半径外。
// 直接查询地形包 L0，取草、蘑菇脚下的方块。正中 5×5 同高，每个次级脚点 3×3 同高。
const level: Record<string, number> = { v: -2, '-': -1, '.': 0, '+': 1 };
const rows: Record<Realm, string[]> = {
  nether: [
    '         .         ',
    '     .........     ',
    '    ...........    ',
    '   .............   ',
    '  -..............  ',
    ' -................ ',
    ' -................ ',
    ' -................ ',
    ' -................ ',
    '--................-',
    ' -................ ',
    ' -................ ',
    ' --............... ',
    ' --............... ',
    '  -..............  ',
    '   -............   ',
    '    ...........    ',
    '     .........     ',
    '         .         ',
  ],
  end: [
    '         -         ',
    '     -----....     ',
    '    -----......    ',
    '   ------.......   ',
    '  v-----........+  ',
    ' v------........++ ',
    ' v-----........+++ ',
    ' v-----.......++++ ',
    ' -----........++++ ',
    'v-----.......++++++',
    ' -----.......+++++ ',
    ' ----.......++++++ ',
    ' ----.......++++++ ',
    ' ----.......++++++ ',
    '  --........+++++  ',
    '   -.......+++++   ',
    '    .......++++    ',
    '     ......+++     ',
    '         .         ',
  ],
  sky: [
    '         .         ',
    '     .........     ',
    '    ...........    ',
    '   .............   ',
    '  ...............  ',
    ' ................. ',
    ' ................. ',
    ' -................ ',
    ' --............... ',
    '----...............',
    ' ---.............. ',
    ' ---.............. ',
    ' ----............. ',
    ' v---............. ',
    '  ---............  ',
    '   --...........   ',
    '    --.........    ',
    '     -........     ',
    '         -         ',
  ],
  earth: [
    '         +         ',
    '     +...+++++     ',
    '    +..........    ',
    '   +............   ',
    '  ++.............  ',
    ' ..+.............. ',
    ' ..+.............. ',
    ' ................. ',
    ' ................. ',
    '+..................',
    ' +................ ',
    ' +................ ',
    ' +................ ',
    ' ++............-.. ',
    '  ++.............  ',
    '   +............   ',
    '    ...........    ',
    '     .........     ',
    '         .         ',
  ],
};
const spots: Record<Realm, V3[]> = {
  nether: [[-4, 0, 3], [3, 0, -3], [-5, 0, -2], [0, 0, 6], [6, 0, 0], [-2, 0, -7]],
  end: [[-4, -1, -3], [4, 1, 3], [-6, -1, 2], [1, 0, -6], [7, 1, 1], [-2, 0, 7]],
  sky: [[-3, 0, 2], [4, 0, 2], [-2, 0, -5], [-6, 0, -3], [6, 0, -3], [3, 0, 7]],
  earth: [[-4, 0, -3], [3, 0, 3], [-5, 0, 2], [0, 0, -6], [6, 0, 1], [-1, 0, 7]],
};

export const footholds = (realm: Realm): V3[] => spots[realm];
export const surface = (realm: Realm): V3[] =>
  rows[realm].flatMap((line, j) => Array.from(line).flatMap((cell, i): V3[] =>
    cell === ' ' ? [] : [[i - 9, level[cell]!, j - 9]],
  ));
