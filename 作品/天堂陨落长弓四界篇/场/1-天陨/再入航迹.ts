// 天境取材用游戏 XYZ 半开区间。把每个实物盒裁到 [from,to)，减去 pivot 后装入组。
// position 和 hit 都是林地中心下的局部 three 坐标。at 用林地场秒，重见天日首帧为 4.6 秒。
// 四处落点实查天陨主世界 e15d5e2e9a50 的 L0 草格顶，避开片尾全部挖框。
// 着地姿态以最低天境岩角接触格顶，center 是由该角与最终 XYZ 欧拉角反算的轴心。
import type { V3 } from '@engine/core/坐标.ts';

export type Reentry = {
  id: string; from: V3; to: V3; pivot: V3;
  at: number; hit: V3 | null;
  center: V3; speed: V3; tilt: V3; spin: V3;
};

function track(id: string, from: V3, to: V3, localFrame: number, hit: V3 | null,
  center: V3, speed: V3, tilt: V3, spin: V3): Reentry {
  const pivot: V3 = [(from[0]+to[0])/2, (from[1]+to[1])/2, (from[2]+to[2])/2];
  return { id, from, to, pivot, at: 4.6 + localFrame/60, hit, center, speed, tilt, spin };
}

export const reentries: Reentry[] = [
  track('silver', [-512,70,168], [-480,97,200], 49, [184,-32,691],
    [184.8782554579,-6.2565668214,685.4543426422], [319,-579,128], [2.1547,-.5681,1.8182], [-.58,.33,-.3]),
  track('copper', [-208,43,-120], [-176,88,-88], 79, [-242,32,-58],
    [-246.3076532638,63.4683912875,-61.0715587466], [31,-452,122], [-2.1032,.8371,1.4564], [.48,.64,-.54]),
  track('gold', [24,90,80], [48,136,104], 125, [-198,-33,844],
    [-205.9653040937,-5.8596047836,839.8826126985], [209,-333,96], [.9178,-.7578,1.517], [.3,-.66,.34]),
  track('grove', [-184,45,-288], [-152,78,-256], 153, [-246,29,-9],
    [-245.6555968184,57.0016962449,-9.1907717343], [-66,-416,92], [-.615,0,-.785], [-.22,.55,.42]),

  // 东侧银殿一整排柱廊和原云台先擦过近景。掠过项只设空中基准时刻，不触发地面效果。
  track('colonnade', [160,97,-520], [192,128,-488], 0, null,
    [119.4,224.1,-240.7], [10,-198,-160], [.14,2.69,-.29], [-.4,.54,-.75]),
  track('oak', [8,91,80], [24,136,104], 7, null,
    [216,239.1,-20.4], [107,-223,-44], [.2,-.66,.6], [.44,.56,-.67]),
  track('meadow', [-216,51,-256], [-184,94,-224], 41, null,
    [162.2,243.5,-86.7], [141,-285,-87], [.74,.57,-.26], [.34,-1.08,.62]),
  track('cloister', [-448,60,-520], [-416,92,-488], 84, null,
    [-180.9,329.1,-174.6], [-36,-335,-169], [.52,-.43,.58], [-.72,.72,-.28]),
  track('wall', [-224,42,-128], [-208,80,-96], 117, null,
    [53.9,206.3,-120.7], [132,-294,-126], [-.19,.21,-.48], [.83,.25,-.56]),
  track('ledge', [-176,50,-200], [-144,95,-168], 163, null,
    [230.6,212.6,1.1], [95,-323,-43], [.62,-.49,.4], [-.41,.88,.66]),
];

// 末速与自转都以秒为单位。撞后保留触地姿态和入射速度，供解体、扬尘和烟尾继续采样。
export function reentryPose(body: Reentry, sec: number) {
  const age = sec - body.at;
  const t = body.hit ? Math.min(0, age) : age;
  const [x,y,z] = body.center, [vx,vy,vz] = body.speed;
  const [rx,ry,rz] = body.tilt, [wx,wy,wz] = body.spin;
  const position: V3 = [x + vx*t, y + vy*t - 16*t*t, z + vz*t];
  const rotation: V3 = [rx + wx*t, ry + wy*t, rz + wz*t];
  const velocity: V3 = [vx, vy - 32*t, vz];
  return { position, rotation, velocity, age };
}
