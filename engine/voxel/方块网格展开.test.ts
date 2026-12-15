import { expect, it } from 'vitest';
import * as THREE from 'three';
import { expandMeshes } from './方块网格展开.ts';
import type { ExtraFaces } from './方块网格补面.ts';

const sample = (quads: number, rect: number[], translucent = false, extra: ExtraFaces = { pos: [], uv: [], col: [], r: [] }) => {
  const data = new Uint8Array(quads * 4 * 28);
  const view = new DataView(data.buffer);
  for (let i = 0; i < quads * 4; i++) {
    const offset = i * 28;
    view.setFloat32(offset, (i % 3) * 10.01, true);
    view.setFloat32(offset + 4, -i * 0.02, true);
    view.setFloat32(offset + 8, (i % 5) - 1, true);
    view.setUint8(offset + 23, translucent ? 38 : 255);
    view.setUint32(offset + 24, 1, true);
  }
  const layers = [{ byteOffset: 0, name: translucent ? 'translucent' : 'solid', quads }];
  return expandMeshes({ vertexBytes: 28, rects: [rect], layers }, data, {
    keep: [null], extra: [extra], stats: {},
  }, {})[0]!;
};

it('图集矩形仅在能逐值还原时压窄，半透明顶点不丢透明度', () => {
  const values = [0.75, 0.125, 1 / 512, 1 / 256];
  const mesh = sample(3, values, true);
  expect(mesh.rect).toBeInstanceOf(Uint16Array);
  const attr = new THREE.Float16BufferAttribute(mesh.rect.buffer as ArrayBuffer, 4);
  expect(attr.array.buffer).toBe(mesh.rect.buffer);
  for (let i = 0; i < attr.count; i++) expect([attr.getX(i), attr.getY(i), attr.getZ(i), attr.getW(i)]).toEqual(values);
  expect(mesh.col[3]).toBe(Math.fround(38 / 255));
  const custom = sample(1, [0.12345, 0, 1, 1]);
  expect(custom.rect).toBeInstanceOf(Float32Array);
  expect(custom.rect[0]).toBe(Math.fround(0.12345));
});

it('混合半透明层保留原有补面通道，不把缺少透明度的补面改成实心', () => {
  const mesh = sample(1, [0, 0, 1, 1], true, {
    pos: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], uv: [0, 0, 1, 0, 1, 1, 0, 1],
    col: Array(12).fill(255), r: [1],
  });
  expect(mesh.cn).toBe(4);
  expect(mesh.col[3]).toBe(Math.fround(38 / 255));
  expect([...mesh.col.slice(16, 20)]).toEqual([1, 1, 1, 0]);
});

it('索引避开 WebGL2 的重启值，包围球与锁版 three 的计算相同', () => {
  for (const quads of [1, 16383, 16384]) {
    const mesh = sample(quads, [0, 0, 1, 1]);
    expect(mesh.idx.BYTES_PER_ELEMENT).toBe(quads < 16384 ? 2 : 4);
    expect(mesh.idx.at(-1)).toBe(quads * 4 - 1);
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
    geometry.computeBoundingSphere();
    expect(mesh.sphere).toEqual([...geometry.boundingSphere!.center.toArray(), geometry.boundingSphere!.radius]);
    geometry.dispose();
  }
});
