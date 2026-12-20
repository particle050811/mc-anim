import { expect, it } from 'vitest';
import * as T from 'three';
import { islandBatch } from '../../场/1-天陨/天境断面.ts';
import { fractureField } from './岩层切分.ts';
import { islandRig } from './板块运动.ts';
import { faultMask } from './裂隙.ts';

const field = islandBatch();
const { unbroken, debris, pieces } = fractureField(field);

it('实地五个贯穿口保留每种方块和地牢的体积，表土横排和岩柱都不再整条飞出', () => {
  type Shape = Pick<typeof unbroken, 'site' | 'extent' | 'skin'>;
  const volume = new Map<number, number>();
  function add({ site, extent, skin }: Shape, sign: number) {
    for (let j = 0; j < site.length; j += 4) {
      const key = 1024 * site[j + 3] + skin[j + 3];
      const mass = extent[j] * extent[j + 1] * extent[j + 2];
      volume.set(key, (volume.get(key) ?? 0) + mass * sign);
    }
  }
  add(field, 1);
  add(unbroken, -1);
  add(debris, -1);
  expect([...volume.values()].every(n => Math.abs(n) < .00001)).toBe(true);
  expect(unbroken.burst.every((v, i) => i % 4 !== 3 || !v)).toBe(true);
  const { site, extent, parcel } = debris;
  // 42.05 秒右下的八格草皮和 42.317 秒左下的二十二格石柱，按原始坐标定位。
  const row = new Set<number>(), column = new Set<number>();
  let rowLength = 0, height = 0;
  for (let j = 0; j < site.length; j += 4) {
    const x = site[j], y = site[j + 1], z = site[j + 2], h = extent[j + 1];
    if (y === -.5 && z === 0 && x >= -2 && x <= 5) {
      row.add(parcel[j]);
      rowLength += extent[j];
    }
    if (x === -4 && z === 17 && y >= -28 && y < -6) {
      column.add(parcel[j]);
      height += h;
    }
  }
  expect(rowLength).toBe(8);
  expect(height).toBe(22);
  expect(row.size).toBeGreaterThan(1);
  expect(column.size).toBeGreaterThan(1);
});

it('破口内的实体薄脊没有沿取材方向整排飞出，保留跨材质的厚块', () => {
  const { site, extent, parcel } = debris;
  const bounds = pieces.map(() => new T.Box3());
  const cap = new Set<number>(), materials = new Set<number>();
  const box = new T.Box3(), p = new T.Vector3(), size = new T.Vector3();
  for (let i = 0; i < site.length; i += 4) {
    if (extent[i + 3] === 5) continue;
    const id = parcel[i];
    bounds[id].union(box.setFromCenterAndSize(p.fromArray(site, i), size.fromArray(extent, i)));
    // 第 2539 帧右上方原先只有薄薄一层草皮。对应格内的表皮、土和岩层要一起翻开。
    if (site[i] === 2 && site[i + 2] === -8 && site[i + 1] > -5) {
      cap.add(id);
      materials.add(debris.skin[i + 3]);
    }
  }
  const rods = bounds.filter(b => {
    const [length, width] = b.getSize(size).toArray().sort((a, b) => b - a);
    return length >= 4 && length >= 4 * width;
  });
  expect(rods).toHaveLength(0);
  expect(cap.size).toBe(1);
  expect(materials.size).toBe(3);
});

it('岩体从表层向下贯穿，入口贯通后不会重新堵住，跳帧时重心和旋转一致', () => {
  const { site, extent, parcel } = debris;
  const rig = islandRig(pieces);
  const boxes: { offset: number; box: T.Box3 }[] = [];
  for (let j = 0; j < site.length; j += 4) {
    if (Math.hypot(site[j], site[j + 2]) > 60) continue;
    const box = new T.Box3().setFromCenterAndSize(new T.Vector3().fromArray(site, j), new T.Vector3().fromArray(extent, j));
    boxes.push({ offset: parcel[j] * 12, box });
  }
  const ray = new T.Ray(), q = new T.Quaternion(), hit = new T.Vector3(), shift = new T.Vector3();
  // 把真实箭路逆变换到岩块的静止姿态，按渲染器的盒体测量，不用断裂时钟代替贯通。
  function depth(frame: number) {
    rig.update(frame / 60);
    let nearest = Infinity;
    for (const { offset, box } of boxes) {
      const size = rig.data[offset + 7];
      if (!size) continue;
      q.fromArray(rig.data, offset).invert();
      shift.fromArray(rig.data, offset + 4);
      ray.origin.set(0, 15, 0).sub(shift).applyQuaternion(q).divideScalar(size);
      ray.direction.set(0, -1, 0).applyQuaternion(q);
      if (ray.intersectBox(box, hit)) nearest = Math.min(nearest, ray.origin.distanceTo(hit) * size - 15);
    }
    return nearest;
  }
  expect(depth(84)).toBeCloseTo(0, 6);
  const halfway = depth(90);
  expect(halfway).toBeGreaterThan(0);
  expect(halfway).toBeLessThan(38);
  for (let frame = 95; frame <= 126; frame++) expect(depth(frame)).toBe(Infinity);
  rig.update(112 / 60);
  const state = rig.data.slice();
  rig.update(4.95);
  rig.update(112 / 60);
  expect(rig.data.every((v, i) => v === state[i])).toBe(true);
  rig.poses.dispose();
});

it('断口只画在不同岩块的共用面上，跨材质而未破裂的格边和外缘不发光', () => {
  const tex = faultMask({
    site: Float32Array.of(-1, -.5, 0, 0, 0, -.5, 0, 0, 1, -.5, 0, 0),
    extent: Float32Array.of(1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 2),
    parcel: Float32Array.of(0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    skin: new Float32Array(12),
  });
  const marked = (tex.image.data as Uint8Array).filter(v => v !== 0);
  expect(Array.from(marked)).toEqual([1, 2]);
  tex.dispose();
});
