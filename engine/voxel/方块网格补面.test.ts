// 方块网格按时刻隐藏（timedHideBlocks）与展开顶点快速读取的单元测试。
import { describe, expect, it } from 'vitest';
import { arrangeFaces, dedupeTimedHideGroups, partitionTimedHideGroups, sortedTimedHideTimes, type TimedHideGroup } from './方块网格补面.ts';
import { expandMeshes } from './方块网格展开.ts';

const buildQuadBin = (quads: { verts: [number, number, number][]; col?: [number, number, number, number]; rect?: number }[]) => {
  const stride = 28;
  const buf = new ArrayBuffer(quads.length * 4 * stride);
  const dv = new DataView(buf);
  quads.forEach((q, qi) => {
    const c = q.col ?? [200, 180, 160, 255];
    const r = q.rect ?? 1;
    q.verts.forEach((v, vi) => {
      const at = (qi * 4 + vi) * stride;
      dv.setFloat32(at, v[0], true);
      dv.setFloat32(at + 4, v[1], true);
      dv.setFloat32(at + 8, v[2], true);
      dv.setFloat32(at + 12, vi === 1 || vi === 2 ? 1 : 0, true);
      dv.setFloat32(at + 16, vi >= 2 ? 1 : 0, true);
      dv.setUint8(at + 20, c[0]);
      dv.setUint8(at + 21, c[1]);
      dv.setUint8(at + 22, c[2]);
      dv.setUint8(at + 23, c[3]);
      dv.setUint32(at + 24, r, true);
    });
  });
  return { dv, data: new Uint8Array(buf), stride };
};

describe('timedHideBlocks 与顶点展开', () => {
  it('累积 hideGroups 去重保留最早时刻，跨界合并大面按格切开并打分组号', () => {
    // 2×1 合并顶面（bin x∈[0,2], y=1, z∈[0,1]，法向 +y；对应两格 (0,0,0) 与 (1,0,0)）
    // 以及另一块独立顶面 (3,0,0)
    const { dv, data, stride } = buildQuadBin([
      { verts: [[0, 1, 0], [0, 1, 1], [2, 1, 1], [2, 1, 0]] },
      { verts: [[3, 1, 0], [3, 1, 1], [4, 1, 1], [4, 1, 0]] },
    ]);
    const info = {
      from: [0, 0, 0] as [number, number, number],
      to: [4, 1, 1] as [number, number, number],
      origin: [0, 0, 0] as [number, number, number],
      vertexBytes: stride,
      atlas: [256, 256] as [number, number],
      layers: [{ name: 'solid', quads: 2, byteOffset: 0, doubleSide: false }],
      rects: [[0, 0, 0.0625, 0.0625]],
    };
    // 参考模型坐标 [x0, y0, z0, x1, y1, z1] → bin [x0, z0, -y1, x1, z1, -y0]
    // 格 (1,0,0) 的 bin 盒 [1,0,0,2,1,1] 对应参考模型 [1, -1, 0, 2, 0, 1]
    // 格 (3,0,0) 的 bin 盒 [3,0,0,4,1,1] 对应参考模型 [3, -1, 0, 4, 0, 1]
    const box1 = [1, -1, 0, 2, 0, 1];
    const box3 = [3, -1, 0, 4, 0, 1];
    const groups: TimedHideGroup[] = [
      { sec: 2.5, boxes: [box1] },
      { sec: 5.0, boxes: [box1, box3] },
    ];
    expect(sortedTimedHideTimes(groups)).toEqual([2.5, 5.0]);
    expect(dedupeTimedHideGroups(groups)).toEqual([
      { sec: 2.5, boxes: [box1] },
      { sec: 5.0, boxes: [box3] },
    ]);
    expect(partitionTimedHideGroups(groups, 2.5, 4.0)).toEqual({
      staticBoxes: [box1],
      timedGroups: [],
    });
    expect(partitionTimedHideGroups(groups, 1.0, 5.0)).toEqual({
      staticBoxes: [],
      timedGroups: [
        { sec: 2.5, boxes: [box1] },
        { sec: 5.0, boxes: [box3] },
      ],
    });

    const arranged = arrangeFaces(info, dv, { timedHideBlocks: groups });
    // 第 0 面被切开进 extra（两格：一格组号 0，一格组号 1）；第 1 面整面留着，组号 2
    expect(arranged.keep[0]).toEqual([1]);
    expect([...arranged.keepHideGroup![0]!]).toEqual([2]);
    expect(arranged.extra[0]!.r).toHaveLength(2);
    expect(arranged.extra[0]!.hideGroup!.slice().sort()).toEqual([0, 1]);

    const expanded = expandMeshes(info, data, arranged, {});
    expect(expanded).toHaveLength(1);
    const m = expanded[0]!;
    expect(m.hideGroup).toBeDefined();
    expect(m.hideGroup!.length).toBe(12); // 3 个面 × 4 顶点
    // 第一个面（原第 1 面）四个顶点组号均为 2
    expect([...m.hideGroup!.subarray(0, 4)]).toEqual([2, 2, 2, 2]);
    // 切出的两个子面各自 4 顶点组号一致，分别为 0 与 1
    const gA = [...m.hideGroup!.subarray(4, 8)];
    const gB = [...m.hideGroup!.subarray(8, 12)];
    expect(new Set(gA).size).toBe(1);
    expect(new Set(gB).size).toBe(1);
    expect([gA[0], gB[0]].sort()).toEqual([0, 1]);
  });

  it('非对齐偏移下（退回 DataView 路径）与对齐快速路径展开的顶点数组逐位一致', () => {
    const { data, stride } = buildQuadBin([
      { verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], col: [123, 45, 200, 255], rect: 1 },
    ]);
    const padded = new Uint8Array(data.length + 2);
    padded.set(data, 2);
    const unaligned = padded.subarray(2);
    const info = {
      layers: [{ name: 'solid', quads: 1, byteOffset: 0, doubleSide: false }],
      vertexBytes: stride,
      rects: [[0.125, 0.25, 0.0625, 0.0625]],
    };
    const arranged = { keep: [null], extra: [{ pos: [], uv: [], col: [], r: [] }], stats: {} };
    const fast = expandMeshes(info, data, arranged, {})[0]!;
    const slow = expandMeshes(info, unaligned, arranged, {})[0]!;
    expect(fast.pos).toEqual(slow.pos);
    expect(fast.nor).toEqual(slow.nor);
    expect(fast.uv).toEqual(slow.uv);
    expect(fast.col).toEqual(slow.col);
    expect(fast.rect).toEqual(slow.rect);
    expect(fast.idx).toEqual(slow.idx);
  });
});
