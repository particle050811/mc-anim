// 世界声明的 [flesh]：在一处真实地形上种血肉重铸（Biomancy）的温床，长成肉山，烘成区段包；再给它盖上雪，烘成第二个包。
// 命令 anim world grow，做法见 .agents/memory/取材/世界.md「血肉生长」。
import type { Cradle } from './形状.ts';

type Rect = [number, number, number, number];
/** 一批零星脉络（同模组里血肉生物死掉、浆果落地留下的脉络）：以 (x, z) 为心，在 inner～outer 的圆环里撒 count 处，越靠外越稀（按 (1 − t)^falloff 留） */
export type Spill = {
  x: number; z: number; inner: number; outer: number; count: number;
  falloff: number;
  /** 每处的电荷，占满格 15 的比例。大于 1 时撒在已有脉络上直接长成整块 */
  charge: number;
  /** 落在树冠上的比例，其余落在树下的地面、树干顶 */
  canopy: number;
  /** 从第 round 轮起，每 every 轮撒一次，共 times 次 */
  round: number; every: number; times: number;
};
/** 酸液：全部长完后在圆里落 count 滴 */
export type Pool = { x: number; z: number; radius: number; count: number };
/** 封山（封雪.ts）：crown 是主峰顶那圈雪峰的位置，seed 管雪面起伏 */
export type SnowDecl = { seed: number; depth: number };
export type FleshDecl = {
  pack: string;
  /** 盖上雪的那个包，不写就不烘 */
  buriedPack?: string;
  /** SeedGen 取远处地表的两角（两端都含） */
  far: Rect;
  /** 近处用真实区块、真长血肉的两角 */
  near: Rect;
  rounds: number;
  randomSeed: number;
  cradles: Cradle[];
  spills: Spill[];
  pools: Pool[];
  snow: SnowDecl;
};

const tile = 64;
type Raw = Record<string, unknown>;

/** 声明里写米数和胖瘦，换成模组的形状参数：气温先定一部分尖瘦，差多少由 height 补，再用 maxBuildHeight 凑出山高 */
export const cradleOf = (c: { x: number; z: number; y?: number; lift: number; seed: number; radius: number; tall: number; spike: number; spires: number; temperature: number; humidity: number; start: number }): Cradle => {
  const heat = ((c.temperature + 0.7) / 2.7) * 0.5 + c.temperature / 4;
  const height = Math.round((c.spike - heat) * 100);
  return {
    x: c.x, z: c.z, ...(c.y === undefined ? {} : { y: c.y }), lift: c.lift, seed: c.seed, radius: c.radius, height, subSpires: c.spires,
    maxBuildHeight: Math.round(c.tall / (height / 100 + heat)), seaLevel: 0, temperature: c.temperature, humidity: c.humidity, startRound: c.start,
  };
};

export const parseFlesh = (raw: unknown, packs: readonly string[]): FleshDecl | undefined => {
  if (raw === undefined) return undefined;
  const d = raw as Raw;
  const num = (o: Raw, key: string, where: string, fallback?: number): number => {
    const v = o[key] ?? fallback;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${where} 要写 ${key}（数）`);
    return v;
  };
  const int = (o: Raw, key: string, where: string, fallback?: number, lo = -Infinity, hi = Infinity): number => {
    const v = num(o, key, where, fallback);
    if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${where} 的 ${key} 要是${Number.isFinite(lo) || Number.isFinite(hi) ? ` ${lo}～${hi} 的` : ''}整数，给的是 ${v}`);
    return v;
  };
  const rect = (key: string): Rect => {
    const v = d[key];
    if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isInteger)) throw new Error(`flesh.${key} 要写两角 [x0, z0, x1, z1]，两端都含`);
    const r = v as Rect;
    if (r[0] > r[2] || r[1] > r[3] || r[0] % tile || r[1] % tile || (r[2] + 1) % tile || (r[3] + 1) % tile) throw new Error(`flesh.${key} 要小的在前、对齐 ${tile} 格：${r.join(', ')}`);
    return r;
  };
  const list = (key: string): Raw[] => {
    const v = d[key] ?? [];
    if (!Array.isArray(v)) throw new Error(`flesh.${key} 要是一列表`);
    return v as Raw[];
  };
  const pack = d.pack, buried = d.buriedPack;
  if (typeof pack !== 'string' || !packs.includes(pack)) throw new Error('flesh.pack 要写 [[bake.pack]] 里声明过的包名');
  if (buried !== undefined && (typeof buried !== 'string' || !packs.includes(buried) || buried === pack)) throw new Error('flesh.buriedPack 要写 [[bake.pack]] 里声明过的另一个包名');
  const far = rect('far'), near = rect('near');
  if (near[0] < far[0] || near[1] < far[1] || near[2] > far[2] || near[3] > far[3]) throw new Error('flesh.near 要在 flesh.far 里面');
  const inside = (o: { x: number; z: number }, where: string) => {
    if (o.x < near[0] || o.x > near[2] || o.z < near[1] || o.z > near[3]) throw new Error(`${where} (${o.x}, ${o.z}) 不在 flesh.near 里`);
  };
  const cradles = list('cradle').map((c, i) => {
    const where = `flesh.cradle 第 ${i + 1} 座`;
    const spike = num(c, 'spike', where, 0.1);
    if (spike < 0.05 || spike > 1) throw new Error(`${where} 的 spike 要在 0.05（矮胖）～1（尖瘦）里`);
    const cradle = cradleOf({
      x: int(c, 'x', where), z: int(c, 'z', where), ...(c.y === undefined ? {} : { y: int(c, 'y', where) }), lift: int(c, 'lift', where, 0),
      seed: int(c, 'seed', where), radius: int(c, 'radius', where, undefined, -50, 127), tall: num(c, 'tall', where), spike, spires: int(c, 'spires', where, 0, 0, 6),
      temperature: num(c, 'temperature', where, -0.35), humidity: num(c, 'humidity', where, 1), start: int(c, 'start', where, 0, 0),
    });
    inside(cradle, where);
    return cradle;
  });
  if (!cradles.length) throw new Error('flesh.cradle 至少要有一座');
  const spills = list('spill').map((s, i): Spill => {
    const where = `flesh.spill 第 ${i + 1} 批`;
    const spill = {
      x: int(s, 'x', where), z: int(s, 'z', where), inner: int(s, 'inner', where, 0, 0), outer: int(s, 'outer', where, undefined, 1), count: int(s, 'count', where, undefined, 1),
      falloff: num(s, 'falloff', where, 0), charge: num(s, 'charge', where, 1), canopy: num(s, 'canopy', where, 0),
      round: int(s, 'round', where, 0, 0), every: int(s, 'every', where, 1, 1), times: int(s, 'times', where, 1, 1),
    };
    if (spill.inner >= spill.outer) throw new Error(`${where} 的 inner 要小于 outer`);
    inside(spill, where);
    return spill;
  });
  const pools = list('pool').map((p, i): Pool => {
    const where = `flesh.pool 第 ${i + 1} 滩`;
    const pool = { x: int(p, 'x', where), z: int(p, 'z', where), radius: int(p, 'radius', where, undefined, 0), count: int(p, 'count', where, undefined, 1) };
    inside(pool, where);
    return pool;
  });
  const snow = (d.snow ?? {}) as Raw;
  return {
    pack, ...(buried === undefined ? {} : { buriedPack: buried as string }), far, near,
    rounds: int(d, 'rounds', 'flesh', undefined, 1), randomSeed: int(d, 'randomSeed', 'flesh', 1), cradles, spills, pools,
    snow: { seed: int(snow, 'seed', 'flesh.snow', 1), depth: num(snow, 'depth', 'flesh.snow', 8) },
  };
};

/** 适配器读的 flesh/job.json（sourcing/flesh/Job.java 照这个字段名） */
export const fleshJob = (f: FleshDecl, threads: number) => ({ near: f.near, threads, randomSeed: f.randomSeed, rounds: f.rounds, cradles: f.cradles, spills: f.spills, pools: f.pools });
