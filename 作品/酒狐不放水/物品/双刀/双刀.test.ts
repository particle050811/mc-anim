// 双刀：锚点要正好落在画出来的刀上（刀光、拖尾靠它接），刀在鞘里装得下、沿圆弧拔得出来，网格没有坏数
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bladeAnchors, bladeSpecs, dualBladeCenterY, dualBladeKeys, sheathLength } from './刀位.ts';
import type { Cloth } from './刀材质.ts';
import { bladeFrame, buildBlade } from './刀身造型.ts';
import { buildHiltCharm, buildSheathCharm, buildSheathTail, hangDown } from './挂饰.ts';
import { buildHilt, type Parts } from './柄造型.ts';
import { slidMatrix } from './双刀.tsx';
import { foxBladeMount, foxBladePoints, foxHandBlade } from './握刀.tsx';
import { buildSheath } from './鞘造型.ts';
import { buildTsuba } from './镡造型.ts';
import { Bins, oval } from './造型.ts';

const fresh = (): Parts => new Bins<Cloth>();
const points = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
};

for (const key of dualBladeKeys)
  describe(bladeSpecs[key].name, () => {
    const blade = fresh();
    blade.within(bladeFrame(key), () => buildBlade(blade.of('steel'), key));
    const steel = points(blade.build()[0]!.geometry);
    const { grip, root, tip, trailRoot } = bladeAnchors(key);

    it('刀尖锚点就是刀身最前面那个点，刀根、握点在中心线上', () => {
      const front = steel.reduce((a, b) => (b.z > a.z ? b : a));
      tip.forEach((v, i) => expect(v).toBeCloseTo(front.toArray()[i]!, 2));
      expect(grip).toEqual([0, 0, 0]);
      for (const p of [root, trailRoot]) expect(p[1]).toBeCloseTo(dualBladeCenterY(key, p[2]), 9);
      expect(tip[1]).toBeGreaterThan(1);
    });

    it('刀尖往刀背（+Y）弯，刃口在 −Y 那侧', () => {
      const near = steel.filter((p) => Math.abs(p.z - 8) < 0.1);
      const center = dualBladeCenterY(key, 8);
      const thick = (y0: number, y1: number) => Math.max(...near.filter((p) => p.y - center > y0 && p.y - center < y1).map((p) => Math.abs(p.x)));
      expect(thick(0.25, 0.45)).toBeGreaterThan(2 * thick(-0.52, -0.46));
    });

    it('插在鞘里和拔到一半，刀身都在漆壳以内', () => {
      // 鞘面往里缩半个绳宽当内壁；鞘的截面见 鞘造型.ts（鞘口 0.47 × 0.76，到鞘尾收到 0.84）
      const r = bladeSpecs[key].arcR;
      const shell = oval(0.47, 0.76, 2.25, 180);
      for (const out of [0, 4, 11]) {
        const m = slidMatrix(key, out);
        for (const p of steel) {
          const q = p.clone().applyMatrix4(m);
          // 换回没弯的坐标：站位、离中心线多高
          const s = r * Math.atan2(q.z, r - q.y);
          if (s < 0) continue;
          const y = r - Math.hypot(q.z, r - q.y);
          const k = 1 - 0.16 * Math.min(1, s / sheathLength(key)) ** 1.15;
          expect(s).toBeLessThan(sheathLength(key) - 0.4);
          const limit = shell.reduce((best, { p: [x0, y0] }) => (Math.abs(y0 * k - y) < 0.02 ? Math.max(best, Math.abs(x0) * k) : best), 0);
          expect(Math.abs(q.x)).toBeLessThan(limit + 0.02);
        }
      }
    });

    it('网格：没有坏数，法线是单位长', () => {
      for (const build of [(p: Parts) => { buildHilt(p, key); buildTsuba(p, key); }, (p: Parts) => buildHiltCharm(p, key), (p: Parts) => buildSheath(p, key), (p: Parts) => buildSheathCharm(p, key), (p: Parts) => buildSheathTail(p, key)]) {
        const parts = fresh();
        build(parts);
        for (const { cloth, geometry, triangles } of parts.build()) {
          expect(triangles, cloth).toBeGreaterThan(0);
          for (const name of ['position', 'normal', 'color', 'aux']) expect((geometry.getAttribute(name).array as Float32Array).every(Number.isFinite), `${cloth} ${name}`).toBe(true);
          const n = geometry.getAttribute('normal');
          let bad = 0;
          for (let i = 0; i < n.count; i++) if (Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) > 1e-3) bad++;
          expect(bad / n.count, `${cloth} 坏法线`).toBeLessThan(0.002);
          const index = geometry.index!;
          expect(Math.max(...Array.from({ length: Math.ceil(index.count / 1000) }, (_, i) => index.getX(i * 1000)))).toBeLessThan(n.count);
        }
      }
    });
  });

describe('挂饰', () => {
  it('刚挂上去的头一帧就垂向正下方，中间隔着手动矩阵的组也一样', () => {
    const [scene, mount, hang] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    scene.rotation.set(-Math.PI / 2, 0.3, 0);
    mount.matrixAutoUpdate = false;
    mount.matrix.makeRotationFromEuler(new THREE.Euler(0.7, -1.1, 0.4));
    scene.add(mount);
    mount.add(hang);
    hangDown(hang, [-1, 0, 0], [0, 0, 0], () => {});
    scene.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0).transformDirection(hang.matrixWorld);
    [0, -1, 0].forEach((v, i) => expect(down.toArray()[i]!).toBeCloseTo(v, 6));
  });
});

describe('拿在酒狐手上', () => {
  it('刀指向给的方向，刀尖、刀根的场景坐标跟着她的站位和朝向走', () => {
    const bones = { RightArm: { rot: [-52, 0, -8] as [number, number, number] }, RightForeArm: { rot: [-38, 0, 0] as [number, number, number] } };
    const mount = foxBladeMount('R', { aim: { tip: [0.8, 0.3, -0.4], edge: [0, 0, -1] }, bones });
    const p = foxBladePoints({ loc: [3, -2, 1], yaw: 90 }, bones, 'R', mount);
    const q = foxBladePoints({ loc: [0, 0, 0] }, bones, 'R', mount);
    // 出鞘坐标的 +Z 是柄指向刀尖的方向；转 90 度朝向：身体的 +X 变成场景的 +Y
    const axis = new THREE.Vector3(...q.bladeRoot).sub(new THREE.Vector3(...q.grip)).normalize();
    const want = new THREE.Vector3(0.8, 0.3, -0.4).normalize();
    expect(axis.dot(want)).toBeGreaterThan(0.999);
    for (const k of ['root', 'tip', 'grip'] as const) [3 - q[k][1], -2 + q[k][0], 1 + q[k][2]].forEach((v, i) => expect(p[k][i]!).toBeCloseTo(v, 6));
    expect(foxHandBlade).toEqual({ R: 'hundredCurses', L: 'vergil' });
  });
});
