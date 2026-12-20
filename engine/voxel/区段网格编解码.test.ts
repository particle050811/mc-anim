import { describe, expect, it } from 'vitest';
import { decodeCachedSection, encodeCachedSection, type CachedSectionPayload } from './区段网格编解码.ts';
import { groupCount, type EdgeStrip, type FaceGroup, type SectionMesh } from './网格.ts';

const emptyGroup = (): FaceGroup => ({
  n: 0,
  pos: new Int16Array(0),
  uv: new Int16Array(0),
  tex: new Uint16Array(0),
  col: new Uint8Array(0),
  segment: Array(groupCount + 1).fill(0),
});

describe('区段网格二进制编解码', () => {
  it('空区段编码紧凑且往返一致', () => {
    const ab = encodeCachedSection({ V: null, mesh: null, edges: null });
    expect(ab.byteLength).toBe(8);
    expect(decodeCachedSection(ab)).toEqual({ V: null, mesh: null, edges: null });
  });

  it('混合逐面和逐顶点属性的非空区段（含 7 组面、game 与 4 条边列）往返逐字节一致', () => {
    const solid: FaceGroup = {
      n: 2,
      perFace: true,
      pos: Int16Array.from({ length: 24 }, (_, i) => i * 3 - 20),
      uv: Int16Array.from({ length: 16 }, (_, i) => i * 2),
      tex: Uint16Array.from({ length: 8 }, (_, i) => 100 + i),
      col: Uint8Array.from({ length: 8 }, (_, i) => (i * 17) & 255),
      segment: [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    };
    const water: FaceGroup = {
      n: 1,
      pos: Int16Array.from({ length: 12 }, (_, i) => i + 10),
      uv: Int16Array.from({ length: 8 }, (_, i) => i),
      tex: Uint16Array.from({ length: 16 }, (_, i) => 500 + i),
      col: Uint8Array.from({ length: 16 }, (_, i) => 200 - i),
      segment: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
    };
    const mesh: SectionMesh = {
      实心: solid,
      镂空: emptyGroup(),
      实心树叶: emptyGroup(),
      水: water,
      花草: emptyGroup(),
      半透明: emptyGroup(),
      shadowPlanes: emptyGroup(),
      faceCount: 3,
      game: [-128, 64, 512],
    };
    const palette = [
      { v: 0, c: [255, 255, 255] as [number, number, number] },
      { v: 42, c: [123, 210, 88] as [number, number, number] },
    ];
    const origin: [number, number, number] = [128, -256, 32];
    const edges: EdgeStrip[] = [0, 1, 2, 3].map((d) => ({
      origin,
      cell: 2,
      nz: 3,
      len: 4,
      at: d === 0 || d === 2 ? 63 : 0,
      palette,
      vox: Uint16Array.from({ length: 12 }, (_, i) => (i + d) % 2),
      inner: Uint16Array.from({ length: 12 }, (_, i) => (i + d + 1) % 2),
      raise: d % 2 === 0 ? Uint8Array.from([0, 3, 7, 15]) : null,
      gameOrigin: [100, -32, 200],
    }));

    const input: CachedSectionPayload = { V: { origin, cell: 2, nz: 3 }, mesh, edges };
    const encoded = encodeCachedSection(input);
    const decoded = decodeCachedSection(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.V).toEqual(input.V);
    expect(decoded!.mesh).toEqual(input.mesh);
    expect(decoded!.edges).toEqual(input.edges);
  });

  it('截断或坏魔数缓冲安全返回 null', () => {
    expect(decodeCachedSection(new ArrayBuffer(4))).toBeNull();
    const bad = new ArrayBuffer(16);
    expect(decodeCachedSection(bad)).toBeNull();
  });
});
