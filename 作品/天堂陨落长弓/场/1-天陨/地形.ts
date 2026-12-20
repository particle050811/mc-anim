// 实测地面来自各地形包的第 0 级。外部脚点和镜头用局部 three 坐标，VoxelWorld 与加载计划在地形包坐标里对同一台相机选区段。
import { gameToScene, sceneToGame, type Origin, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lensToFov, lerpRig, rigSpline, type SplineKey } from '@engine/core/机位.ts';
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
export const dawnBearing: V3 = [-.68,.34,.66];
// 地形相机是 Z 朝上的场景坐标。变焦只在天光占满画幅的几秒起作用。
const dawnAxis=gameToScene(dawnBearing).map(v=>v/Math.hypot(...dawnBearing));
const dawnZoom=(sec:number)=>Math.exp(Math.log(6.4)*smoothstep(4.79,5.98,sec)*(1-smoothstep(6.29,7.52,sec)));
const key = (sec: number, eye: V3, target: V3, fov: number, roll: number): SplineKey =>
  [sec, { pos: gameToScene(eye), tgt: gameToScene(target), lens: fovToLens(fov, aspect), roll }];

// 同在 1.4 秒触地。近地借横移交代柱子与怪物的距离，爆开时短退，碎块飞过前景后再抬升。
const tracks: Record<Realm, SplineKey[]> = {
  nether: [
    // 开场贴着岩浆海侧掠，朝冠顶仰起。入射前先停在地面等光线扫下来。
    key(0, [36.6,23,1.32], [-3.6,3.4,-6], 59,-13),
    key(.48,[23.88,14.9,6.1],[-3,4.9,-2.1],56,-6),
    key(.91,[16.1,5.2,7.7],[-1.7,5.3,-.7],53,2),
    key(1.15,[15.3,3.3,7.4],[-1,6.3,-1.7],59,-5),
    key(1.29,[14.7,2.4,7.9],[-.5,8.7,-.67],68,-9),
    key(1.348,[14.25,1.94,8.08],[-.17,7.6,-.22],68,-8.8),
    key(1.4,[13.96,1.76,8.22],[0,4.16,0],60,-5.2),
    key(1.52,[13.74,1.68,8.41],[0,4.,0],59,-3.2),
    key(1.92,[11.8,3.3,11.5],[0,3.03,0],61,3.5),
    key(2.29, [11, 14, 20], [-5, 0, -8], 62, -4.5),
    key(2.56, [20, 52, 38], [-13, -11, -18], 65, -6),
    key(2.9, [39, 149, 53], [-18, -10, -23], 67, -3.1),
    key(3.27, [77, 242, 66], [-29, 2, -29], 62, -.6),
    // 收束到五个破口的内部地层，岩顶包外沿不进入左上角。
    key(3.60, [98, 285, 73], [-39, 12, -36], 50, 1.8),
  ],
  end: [
    // 末地跟拍在 1.14 秒开始接入，保留箭下方的落区。触地以后俯角打开，侧向掠过飞散的方块。
    key(1.14, [-2.7, 14.8, -4.3], [0, 3.62, 0], 59, -10),
    key(1.33, [-2.85, 14.2, -5.7], [0, 4.1, 0], 58, -6),
    key(1.43, [-2.1, 11.55, -8.24], [0, 3.84, 0], 59, -1.2),
    key(1.60, [1.3, 6.4, -11.2], [0, 3.36, 0], 55, 5),
    key(1.79, [5.2, 9.4, -14.1], [0, 3.3, 0], 58, 7),
  ],
  sky: [
    // 天堂先从漂浮的岛侧切入。绕到伞冠的上方，光线穿透多层浮岛时维持侧俯角。
    key(0,[-40.2,28.8,21.4],[1,5.2,3],58,-7),
    key(.5,[-31,16,16],[0,6,1.7],51,3.2),
    key(.95,[-20.9,12,12.5],[0,5.3,.68],50,7),
    key(1.18,[-16.42,13.6,10.8],[0,7.7,0],60,9.5),
    key(1.309,[-15.3,15.8,10],[0,8.7,0],67,9.6),
    key(1.352,[-14.64,15.85,9.24],[0,7.68,0],66.5,9),
    key(1.40,[-13.8,15.86,8.9],[0,4.33,0],60,7.7),
    key(1.55,[-12.18,15.2,8.32],[0,2.5,-1],60,4.9),
    key(1.94,[-19,14,10.4],[0,2.74,-1],61,-5.9),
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
    // 抬眼时太阳由上缘升入画面，镜头贴近日面残片；日光铺过山脊，再带回远处的地平线。
    key(4.62,[257,193,-299],[-74,183,48],54,.31),
    key(5.02,[243,168,-288],[-83,280,43],43,-.6),
    key(5.72,[219,149,-271],[-93,304,35],22.8,-.85),
    key(6.26,[207,141,-260],[-101,294,39],19.3,-.15),
    key(6.91,[188,136,-245],[-120,284,50],24.8,.32),
    key(7.53,[170,132,-232],[-136,232,71],39,.52),
    key(8.31,[149,126,-213],[-158,149,90],57,.32),
    key(9.10,[143,124,-207],[-159,132,90],59,0),
  ],
};

// 外岛开头为零。在真实时间里匀加速走完 127 万格，以一次连续的高速摄影展开到 5 秒。
// 首末速度是试镜参数。落点高程、首次取景和撞击配乐时标沿用本段。
export const endRingRadius = 8 * Math.sqrt(2 ** 31);
export const endTerrainVisible = (sec: number) => sec >= -1.25;
const firstAltitude = 117.34 * endRingRadius / 10;
const initialHeight = 1_270_000;
const initialSpeed = 80_000_000;
const impactSpeed = 120_000_000;
const flightSec = 2*initialHeight/(initialSpeed+impactSpeed);
const acceleration = (impactSpeed-initialSpeed)/flightSec;
const contactSec = 1.4;

type LogKey = readonly [sec: number, value: number, logRate: number];
function logTrack(keys: readonly LogKey[], sec: number) {
  if(sec<=keys[0][0]) return keys[0][1];
  for(let i=1;i<keys.length;i++) {
    const [end,to,b]=keys[i];
    if(sec>end) continue;
    const [start,from,a]=keys[i-1];
    const span=end-start;
    return Math.exp(hermite(Math.log(from),a*span,Math.log(to),b*span,(sec-start)/span));
  }
  return keys[keys.length-1][1];
}

// 第二列是离撞地还剩的真实微秒，始终递减。末段和旧冠层的闪光、碎片时刻对齐。
// 在末端按剩余路程反求时间，避免从两个很大的数相减丢掉近地精度。
function remainingTime(height: number) {
  return 2*height/(impactSpeed+Math.sqrt(impactSpeed**2-2*acceleration*height));
}
// 冠顶到根部保留 8.91 格 / 26.206 毫秒的银幕时序，真实速度由上面的加速度公式决定。
const closeRate=340;
const closeSec=contactSec-8.91/closeRate;
const closeTime=remainingTime((contactSec-closeSec)*closeRate);
const shutter: readonly LogKey[] = [
  [-3.6,flightSec*1e6,-.46],[-2.90,8400,-1.22],[-2.18,1610,-3.25],
  [-1.50,152,-3.72],[-.84,16.1,-2.62],[0,4.16,-1.86],
  [.55,1.51,-1.89],[.94,.68,-2.30],[1.18,.322,-3.70],
  [1.31,.177,-7.0],[1.35,.126,-11.6],[closeSec,closeTime*1e6,-closeRate/(closeTime*(impactSpeed-acceleration*closeTime))],
];

export function islandArrowHeight(sec: number) {
  const left=sec<closeSec ? logTrack(shutter,sec)*1e-6 : remainingTime((contactSec-sec)*closeRate);
  return left*(impactSpeed-.5*acceleration*left);
}

const trailingDistance: readonly LogKey[] = [
  [-3.6,firstAltitude-initialHeight,.09],[-3.1,3170000,-.06],[-2.32,1320000,-2.59],
  [-1.69,97000,-5.05],[-1.34,16800,-5.12],[-.94,2150,-4.5],
  [-.49,433,-2.83],[0,118,-2.78],[.46,34,-2.12],[.86,22,-.19],[1.08,22,.02],
];

// 落区有固定参照后绕到侧前方。让落点先进入下半幅，再放箭尖贯穿画面。
// 1.40 秒回到既有爆点机位，最后一段的接合权重在端点速度为零。
const intercept: SplineKey[] = [
  key(0.7,[-14,153,-15],[1,130,0.4],58,3),
  key(0.86,[-16,116,-17],[2,94,1],58,-2),
  key(1.02,[-16.53,79.1,-19.27],[3.95,58.22,0.2],60.27,-6.73),
  key(1.135,[-13.82,54.01,-19.38],[2.28,37.84,-1.17],62.28,-9.05),
  key(1.205,[-10.54,41.77,-17.21],[1.01,27.86,-1.32],63.98,-9.26),
  key(1.275,[-6.89,31.61,-13.13],[-0.25,19.84,-1.23],66.03,-8.21),
  key(1.327,[-5.04,24.99,-10.68],[-0.87,14.17,-1.11],63.66,-5.95),
  key(1.355,[-3.96,21,-9.52],[-0.35,9.67,0.08],63.4,-4.11),
  key(1.378,[-2.85,15.32,-7.96],[-0.03,5.57,0.54],61.86,-2.72),
  key(1.4,[-2.4,12.4,-7.46],[0,3.96,0],59,-3),
];

export function diveRig(sec:number) {
  if(sec>=contactSec) return rigSpline(tracks.end,sec);
  const height=islandArrowHeight(sec);
  const follow=logTrack(trailingDistance,sec);
  const lock=smoothstep(-3.6,-2.04,sec);
  const bend=smoothstep(-2.35,-.75,sec);
  const orbit=smoothstep(-.84,.93,sec);
  const pitch=rad(.005+34*lock-21*bend+39*orbit);
  const yaw=rad(175-21*lock+31*bend+37*orbit);
  const horizontal=Math.sin(pitch),vertical=Math.cos(pitch);
  const east=Math.sin(yaw),south=Math.cos(yaw);
  const roll=-19*lock+29*bend-11*orbit;
  const fov=34+18*lock-7*bend+13*orbit;
  const [cx,,cz]=locations.end.center;
  const offset=1-smoothstep(-3.55,-2.01,sec);
  const across=follow*(-.167*lock+.302*bend-.241*orbit);
  const up=follow*(.081*lock-.23*bend+.203*orbit);
  const target:V3=[
    -cx*offset+south*across-east*vertical*up,
    height+horizontal*up,
    -cz*offset-east*across-south*vertical*up,
  ];
  const eye:V3=[target[0]+east*horizontal*follow,target[1]+vertical*follow,target[2]+south*horizontal*follow];
  const flight=key(sec,eye,target,fov,roll)[1];
  if(sec<=.74) return flight;
  const meet=lerpRig(flight,rigSpline(intercept,sec),smoothstep(.74,1.02,sec));
  if(sec<1.375) return meet;
  return lerpRig(meet,rigSpline(tracks.end,sec),smoothstep(1.375,contactSec,sec));
}


const followPath = (realm: Realm, sec: number) => {
  if (realm==='end' && sec<1.4) return diveRig(sec);
  if (realm==='end' && sec>1.79) {
    // 先随飞溅的末地石同行，再抬升交代整个外岛的贯穿范围。
    const u=Math.min(1,(sec-1.79)/1.81);
    const opening=smoothstep(0,.88,u);
    // 原始指数推进在 u=.63 到顶。前后各留 0.08 秒收住其速度，远端仍按原曲线升高。
    const progress=u/.63;
    const span=.08/(1.81*.63);
    const ramp=progress<=1-span ? progress : progress>=1+span ? 1
      : hermite(1-span,2*span,1,0,(progress-1+span)/(2*span));
    const distance=Math.exp(hermite(Math.log(16.22),9.15,Math.log(1080),.38,ramp))*(1+.32*smoothstep(.51,1,u));
    const pitch=lerp(.386,1.387,smoothstep(-.017,.48,u));
    const yaw=.353+.46*Math.sin(u*Math.PI)-.22*u;
    const x=114*opening, y=lerp(3.3,0,opening), z=45*opening;
    const plane=distance*Math.cos(pitch);
    const retreat=key(sec,[x+plane*Math.sin(yaw),y+distance*Math.sin(pitch),z-plane*Math.cos(yaw)],
      [x,y,z],58-11*opening,7*(1-opening)-2*u)[1];
    // 近景样条末端按最后一段的割线带速退出，焦距在对数域里插值。
    // 延长这条切线，按零端速权重交给回拉，位置、视线、滚转和视场在两端共用原速度。
    const end=1.95;
    if(sec>=end)return retreat;
    const [a,prior]=tracks.end[tracks.end.length-2];
    const [b,last]=tracks.end[tracks.end.length-1];
    const tangent=lerpRig(prior,last,(sec-a)/(b-a),{lensMode:'对数'});
    // 权重导数为 12t(1−t)²。把速度变化留在前半程，避免收尾时再冲过原曲线。
    const t=(sec-b)/(end-b);
    return lerpRig(tangent,retreat,1-(1-t)**3*(1+3*t),{lensMode:'对数'});
  }
  return rigSpline(tracks[realm], sec, { endMode: realm==='earth' ? '停' : '带速' });
};

// 机身在冲击后的首两个画格横移、沉头，随后沿主冲击的反方向作衰减反弹。
// 反冲同时作用在地形拾取和最终投影，主箭在着地那一刻的落点不动。
const pose=(realm:Realm,sec:number)=>{
  const rig=followPath(realm,sec);
  const t=sec-1.4;
  if(realm==='earth'){
    const zoom=dawnZoom(sec);
    if(zoom===1)return rig;
    // 只收短视线偏离日心的横向分量，焦距按相反比例放大。日心不跟随机位移动。
    const depth=dawnAxis.reduce((d,v,i)=>d+v*(rig.tgt[i]!-rig.pos[i]!),0);
    const tgt=rig.tgt.map((v,i)=>lerp(rig.pos[i]!+depth*dawnAxis[i]!,v,1/zoom)) as V3;
    return {...rig,tgt,lens:rig.lens*zoom,roll:(rig.roll??0)/zoom};
  }
  if(t<=0||t>.63)return rig;
  const power=realm==='nether'?1.13:realm==='end'?.81:.94;
  const amplitude=power*smoothstep(0,.022,t)*Math.exp(-t*8.86)*(1-smoothstep(.44,.63,t));
  const dip=amplitude*(Math.sin(59*t)*.81+.31*Math.sin(131*t));
  const sideways=amplitude*(.77*Math.sin(47*t+.15)+.23*Math.sin(118*t));
  const u=realm==='sky'?-1:1;
  const pos:V3=[rig.pos[0]+u*.18*sideways,rig.pos[1]-.14*sideways,rig.pos[2]-.24*dip];
  const tgt:V3=[rig.tgt[0]-u*.24*sideways,rig.tgt[1]+.12*sideways,rig.tgt[2]+.38*dip];
  return {pos,tgt,lens:rig.lens*(1-.083*amplitude),roll:(rig.roll??0)+u*2.32*sideways};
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
  // 远平面跟随镜头高度，区段检索只覆盖实景附近。更远处的着色器读取同一包的岛岸投影。
  const diving=realm==='end' && sec<0;
  const farM = Math.min(diving?3700:Infinity, Math.max(baseFar+overlook, Math.ceil(rig.pos[2]*1.94)));
  const offset = anchor(realm);
  const absolute = (p: V3) => gameToScene(sceneToGame(p, offset));
  const pos = absolute(rig.pos), tgt = absolute(rig.tgt);
  return {
    canvas: '主',
    world: importedPlanWorld(terrainIds(realm)[0]),
    farM,
    heightRange,
    // 回望林地时抬高山脊的采样精度，避免镜头收住的瞬间把树冠换成整片土色。
    pixel: LevelParams.视频.pixel*(realm==='earth'?1-.34*smoothstep(6.26,7.32,sec):1),
    place(camera, ratio) {
      placeCamera(camera, { ...rig, pos, tgt }, ratio, { near: Math.max(.075,rig.pos[2]/2500,realm==='earth'?2*dawnZoom(sec)*smoothstep(4.05,4.46,sec):0), far: Math.max(realm==='earth'&&sec>4?3400:520,farM*1.3,realm==='end'?rig.pos[2]*3.82*(1-smoothstep(.03,.37,sec)):0) });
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
