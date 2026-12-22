// 双刀的挂饰：绳、珠、穗，和鞘上的坠子（泪之华是星空方牌，閻魔刀是净玻璃镜）。都按「从原点往 −Y 垂下去」建，单位 MC 像素；挂到哪由 双刀.tsx 的 Hang 管，朝哪垂在最后的 hangDown。
import * as THREE from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import type { DualBladeKey } from './刀位.ts';
import { pattern } from './刀材质.ts';
import { flameJewel, flower, mirror, palette, tearGem, type Parts } from './柄造型.ts';
import { arcPoints, bandProfile, hash, linear, matrixFrame, oval, tau, type V2, type V3 } from './造型.ts';

/** 绳和穗的颜色：泪之华深紫压银，閻魔刀宝蓝压白 */
const cordColor: Record<DualBladeKey, { cord: string; thread: string; threadTip: string }> = {
  hundredCurses: { cord: '#a98be0', thread: '#6b3fc0', threadTip: '#cdb4f2' },
  vergil: { cord: '#2458b8', thread: '#1f56bd', threadTip: '#7fb2f2' },
};

/** 沿 +Z 建的东西转成沿 −Y 往下，从 y = −from 开始 */
const downward = (from: number) => matrixFrame(new THREE.Matrix4().makeTranslation(0, -from, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));

const circle = (r: number, n = 40) => oval(r, r, 2, n);

/** 一段编绳，过这些点（y 朝下为负） */
const cord = (parts: Parts, key: DualBladeKey, points: readonly V3[], r = 0.045) => parts.of('silk').tube(points, r, { color: cordColor[key].cord, pattern: pattern.braidRound, sides: 14, steps: points.length * 14 });

/** 金珠：两头各一道细箍、中间一圈鼓的珠子，绳从里面穿过去。中心在 y */
const goldBead = (parts: Parts, key: DualBladeKey, y: number, r: number) => {
  const { gold, paleGold } = palette[key];
  parts.within(downward(-y), () => {
    parts.of('gold').collar(circle(0.02), [[0.02, -r * 0.92], ...arcPoints(0, 0, r, -66, 66, 16), [0.02, r * 0.92]], { color: gold, pattern: pattern.hammer });
    for (const z of [-r * 0.86, r * 0.86]) parts.of('gold').collar(circle(0.03), bandProfile(z - 0.022, z + 0.022, 0.04, 0.014), { color: paleGold });
    parts.of('gold').collar(circle(r * 0.99), bandProfile(-0.02, 0.02, 0.016, 0.01), { color: paleGold, pattern: pattern.rope });
  });
};

/** 穗：金帽下面一把丝线，往下略张开，线头颜色浅一档。top 是帽顶的 y，length 是丝线长 */
const tassel = (parts: Parts, key: DualBladeKey, top: number, length: number, r: number, count: number, x = 0) => {
  const { gold, paleGold } = palette[key];
  const { thread, threadTip } = cordColor[key];
  const cap = r * 1.9;
  parts.within(matrixFrame(new THREE.Matrix4().makeTranslation(x, 0, 0)), () => {
    parts.within(downward(-top), () => {
      parts.of('gold').collar(circle(0.012), [[0, 0], ...arcPoints(r * 0.42, r * 0.45, r * 0.45, -80, 20, 8), [r * 0.92, cap * 0.62], [r * 1.02, cap]], { color: gold, pattern: pattern.hammer });
      parts.of('gold').collar(circle(r * 0.94), bandProfile(cap - 0.05, cap, 0.035, 0.014), { color: paleGold, pattern: pattern.rope });
      parts.of('gold').collar(circle(r * 0.86), bandProfile(cap * 0.56, cap * 0.56 + 0.03, 0.03, 0.01), { color: paleGold });
    });
    const [dark, light] = [linear(thread), linear(threadTip)];
    const y0 = top - cap + 0.03;
    for (let i = 0; i < count; i++) {
      const seed = i * 13 + (key === 'vergil' ? 4001 : 0) + Math.round(x * 100);
      const a = i * 2.399963;
      const ring = Math.sqrt((i + 0.5) / count);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const spread = r * ring;
      const len = length * (0.93 + 0.1 * hash(seed));
      const curl = 0.035 * (hash(seed + 1) - 0.5);
      const wide = 1 + 0.62 * hash(seed + 2);
      const points = [0, 0.18, 0.42, 0.7, 1].map((t): V3 => {
        // 出了帽口先鼓一点，再收拢着垂下去，末梢散开
        const k = 0.88 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 2.4)) * (1 - t) + 0.34 * t * t * wide;
        return [c * spread * k + curl * Math.sin(t * 5 + seed) * t, y0 - len * t, s * spread * k + curl * Math.cos(t * 4 + seed) * t];
      });
      const shade = 0.8 + 0.4 * hash(seed + 3);
      parts.of('silk').tube(points, (t) => 0.0135 * (1 - 0.35 * t), {
        color: (u) => {
          const k = smoothstep(0.55, 1, u) * 0.85;
          return [0, 1, 2].map((n) => (dark[n]! + (light[n]! - dark[n]!) * k) * shade) as unknown as V3;
        },
        pattern: pattern.threads,
        ao: 0.35 + 0.65 * ring ** 1.5,
        sides: 5,
        steps: 12,
        caps: 0,
      });
    }
  });
};

/** 柄头的挂饰：双股绳、金珠、一颗宝石（泪滴 / 圆镜）、穗。全长约 2.7 */
export const buildHiltCharm = (parts: Parts, key: DualBladeKey) => {
  const { paleGold } = palette[key];
  for (const side of [1, -1]) cord(parts, key, [[side * 0.05, 0.05, 0], [side * 0.085, -0.12, 0.01 * side], [side * 0.05, -0.36, 0], [side * 0.03, -0.5, 0]], 0.034);
  goldBead(parts, key, -0.58, 0.115);
  if (key === 'hundredCurses') {
    // 一滴紫晶，尖朝上，外面一圈金边
    const place = (z: 1 | -1) => (x: number, y: number, h: number): V3 => [x, y, z * h];
    for (const z of [1, -1] as const) tearGem(parts, [0, -0.98], Math.PI / 2, 0.5, 0.33, 0.12, place(z));
    parts.of('gold').tube(tearRing([0, -0.98], 0.54, 0.38), 0.03, { color: paleGold, closed: true, sides: 10, steps: 90 });
  } else {
    // 一颗火焔宝珠：小圆镜，火从两侧收到顶上
    for (const z of [1, -1] as const) {
      const place = (x: number, y: number, h: number): V3 => [x, y, z * h];
      mirror(parts, [0, -1.1], 0.16, place, paleGold, 0.1);
      flameJewel(parts, [0, -1.1], 0.12, Math.PI / 2, place, { side: 4, reach: 0.39, width: 0.068, height: 0.035, colors: [palette[key].gold, paleGold], enamel: 0.012, n: [24, 8] });
    }
  }
  cord(parts, key, [[0, -1.22, 0], [0, -1.3, 0], [0, -1.38, 0]], 0.03);
  tassel(parts, key, -1.34, 1.15, 0.12, 120);
};
/** 泪滴形的一圈点（尖朝上） */
const tearRing = (center: V2, length: number, width: number): V3[] =>
  Array.from({ length: 36 }, (_, i): V3 => {
    const t = (i / 36) * tau;
    return [center[0] + Math.sin(t) * Math.sin(t / 2) ** 1.35 * (width / 2) * 1.12, center[1] + Math.cos(t) * (length / 2), 0];
  });

/** 鞘上的坠子：一根绳吊着，下面还带一把小穗。泪之华是星空方牌，閻魔刀是净玻璃镜 */
export const buildSheathCharm = (parts: Parts, key: DualBladeKey) => {
  const { gold, paleGold } = palette[key];
  for (const side of [1, -1]) cord(parts, key, [[side * 0.04, 0.02, 0], [side * 0.11, -0.25, 0], [side * 0.05, -0.62, 0], [side * 0.03, -0.8, 0]], 0.036);
  goldBead(parts, key, -0.86, 0.11);
  if (key === 'hundredCurses') {
    // 方牌斜着挂，一角朝上。金框、里面一块两面磨斜的水晶，封着星空
    const half = 0.78;
    const center = -1.02 - half * Math.SQRT2;
    const turn = matrixFrame(new THREE.Matrix4().makeTranslation(0, center, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)));
    parts.within(turn, () => {
      const square = (h: number, corner: number): V2[] =>
        [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => arcPoints(sx! * (h - corner), sy! * (h - corner), corner, q * 90, q * 90 + 90, 8));
      parts.of('gold').plate(square(half, 0.1), [square(half - 0.1, 0.06)], -0.085, 0.085, { bevel: 0.035, segments: 5, color: gold, crease: 50 });
      for (const z of [1, -1] as const) {
        parts.of('gold').tube(square(half - 0.1, 0.06).map(([x, y]): V3 => [x, y, z * 0.082]), 0.018, { color: paleGold, closed: true, sides: 8, steps: 160, pattern: pattern.beads });
        // 水晶面：四边磨斜，中间平
        const inner = half - 0.1;
        parts.of('stars').grid(
          24,
          24,
          (u, v) => {
            const [x, y] = [(u * 2 - 1) * inner, (v * 2 - 1) * inner];
            const edge = inner - Math.max(Math.abs(x), Math.abs(y));
            return [x, y, z * (0.045 + 0.05 * smoothstep(0, 0.14, edge))];
          },
          { color: '#ffffff', aux: (u, v) => [(u * 2 - 1) * inner * z, (v * 2 - 1) * inner, 1, 0], from: [0, 0, 0] },
        );
        // 四角的花
        for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) flower(parts, [sx * (half - 0.1), sy * (half - 0.1)], 0.16, 0.05, (x, y, h) => [x, y, z * (0.085 + h)], { color: paleGold, turn: Math.PI / 4, heart: 'gem', n: [12, 6] });
      }
    });
    const bottom = center - half * Math.SQRT2;
    cord(parts, key, [[0, bottom + 0.05, 0], [0, bottom - 0.08, 0], [0, bottom - 0.16, 0]], 0.03);
    tassel(parts, key, bottom - 0.12, 0.85, 0.1, 80);
  } else {
    // 净玻璃镜：黑铁圆框，镜面是两面鼓的蓝晶，业火从框的两侧窜上去，在顶上收成一个尖
    const [r, center] = [0.6, -2.42];
    for (const z of [1, -1] as const) {
      const place = (x: number, y: number, h: number): V3 => [x, y + center, z * h];
      mirror(parts, [0, 0], r * 0.76, place, paleGold, 0.13);
      flameJewel(parts, [0, 0], r * 0.8, Math.PI / 2, place, { side: 5, reach: 1.02, width: 0.16, height: 0.06, colors: [gold, paleGold], enamel: 0.022, n: [40, 10] });
    }
    const loop = (radius: number): V2[] => Array.from({ length: 96 }, (_, i): V2 => [radius * Math.cos((i / 96) * tau), radius * Math.sin((i / 96) * tau)]);
    parts.within(matrixFrame(new THREE.Matrix4().makeTranslation(0, center, 0)), () => {
      parts.of('dark').plate(loop(r), [loop(r * 0.76)], -0.09, 0.09, { bevel: 0.04, segments: 5, color: palette[key].iron, pattern: pattern.nanako });
    });
    const bottom = center - r;
    cord(parts, key, [[0, bottom + 0.05, 0], [0, bottom - 0.06, 0], [0, bottom - 0.14, 0]], 0.03);
    tassel(parts, key, bottom - 0.1, 0.85, 0.1, 80);
  }
};

/** 下绪的两根绳头：从结那里垂下来，一长一短，各带一把小穗 */
export const buildSheathTail = (parts: Parts, key: DualBladeKey) => {
  for (const [x, length] of [[0.13, 1.5], [-0.13, 1.95]] as const) {
    cord(parts, key, [[0, 0.06, 0], [x * 0.5, -0.12, 0.02], [x, -0.42, 0.02], [x * 1.25, -length * 0.62, 0], [x * 1.15, -length, 0]], 0.05);
    parts.within(matrixFrame(new THREE.Matrix4().makeTranslation(x * 1.15, 0, 0)), () => goldBead(parts, key, -length - 0.02, 0.085));
    tassel(parts, key, -length - 0.1, 0.72, 0.085, 60, x * 1.15);
  }
};

// ── 垂 ──
const [worldTurn, fall, facing, side, up] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const basis = new THREE.Matrix4();
/**
 * 把挂饰转到垂下去：里面的东西按「从原点往 −Y 垂、正面朝 +Z」建，这里按父级此刻的世界朝向把 −Y 转到真正的下方（three 的世界坐标 Y 朝上）。
 * front 是正面尽量朝哪（父级坐标），sway 是额外的加速度（场景坐标、Z 朝上，重力 = 1），keep 拿到算出来的方向，改到不穿进刀柄、鞘里
 */
export const hangDown = (hang: THREE.Object3D, front: V3, sway: V3, keep: (down: THREE.Vector3) => void) => {
  if (!hang.parent) return;
  // 链上有 matrixAutoUpdate = false 的组（手上的挂点、半出鞘的刀）时，three 的 updateWorldMatrix 不会因为上级动了就重算它；不标脏，刚挂上去的那一帧会按旧朝向斜着
  for (let p: THREE.Object3D | null = hang.parent; p; p = p.parent) p.matrixWorldNeedsUpdate = true;
  hang.parent.updateWorldMatrix(true, false);
  hang.parent.matrixWorld.decompose(facing, worldTurn, side);
  fall.set(sway[0], sway[2] - 1, -sway[1]).applyQuaternion(worldTurn.invert()).normalize();
  keep(fall);
  fall.normalize();
  up.copy(fall).negate();
  facing.set(...front).addScaledVector(up, -up.dot(facing.set(...front)));
  if (facing.lengthSq() < 1e-4) facing.set(0, 1, 0).addScaledVector(up, -up.y);
  facing.normalize();
  side.crossVectors(up, facing);
  hang.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, facing));
};
