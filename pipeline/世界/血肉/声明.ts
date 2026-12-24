// 世界声明的 [flesh]：在一处真实地形上种血肉重铸（Biomancy）的温床，长成肉山，烘成区段包；再给它盖上雪，烘成第二个包。
// 命令 anim world grow，做法见 .agents/memory/取材/种子地形和血肉.md「血肉生长」。
import type { Crown } from './封雪.ts';
import type { Cradle } from './形状.ts';

type Rect = [number, number, number, number];
type V3 = [number, number, number];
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
/** 一处真实区块：在这里真长血肉。几处各开各的服、各存各的结果，改一处不用重长别处，所以范围不能重叠 */
export type Site = { name: string; near: Rect; rounds: number; randomSeed: number; cradles: Cradle[]; spills: Spill[]; pools: Pool[]; focus?: Focus };
/** 从第 round 轮起只有以 (x, z) 为心、radius 以内、y 以上的脉络还长，别处停住：高塔封顶要几千轮，不用陪着把整片地也跑几千轮 */
export type Focus = { x: number; z: number; radius: number; y: number; round: number };
/** 封山（封雪.ts）：盖哪一处的肉山、积雪多厚、雪面起伏的种子，和雪里埋着的头 */
export type SnowDecl = { pack: string; site: string; depth: number; seed: number; crown: Crown };
/** 烘之前清成空气的一小块（两端都含）：地形生成器留下的悬空石头、取样块边上切断的半棵树 */
export type ClearBox = { from: V3; to: V3 };
export type FleshDecl = {
  pack: string;
  /** SeedGen 取远处地表的两角（两端都含），各处真实区块都在里面 */
  far: Rect;
  sites: Site[];
  clear: ClearBox[];
  /** 不写就只烘肉山包 */
  snow?: SnowDecl;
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
  const rect = (o: Raw, key: string, where: string): Rect => {
    const v = o[key];
    if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isInteger)) throw new Error(`${where}.${key} 要写两角 [x0, z0, x1, z1]，两端都含`);
    const r = v as Rect;
    if (r[0] > r[2] || r[1] > r[3] || r[0] % tile || r[1] % tile || (r[2] + 1) % tile || (r[3] + 1) % tile) throw new Error(`${where}.${key} 要小的在前、对齐 ${tile} 格：${r.join(', ')}`);
    return r;
  };
  const list = (o: Raw, key: string, where: string): Raw[] => {
    const v = o[key] ?? [];
    if (!Array.isArray(v)) throw new Error(`${where}.${key} 要是一列表`);
    return v as Raw[];
  };
  const packName = (o: Raw, where: string): string => {
    if (typeof o.pack !== 'string' || !packs.includes(o.pack)) throw new Error(`${where}.pack 要写 [[bake.pack]] 里声明过的包名`);
    return o.pack;
  };
  const far = rect(d, 'far', 'flesh');
  const sites = list(d, 'site', 'flesh').map((raw, n): Site => {
    if (typeof raw.name !== 'string' || !/^[\p{L}\d_-]+$/u.test(raw.name)) throw new Error(`flesh.site 第 ${n + 1} 处要写 name（文字、数字、下划线、短横线）`);
    const site = `flesh.site「${raw.name}」`;
    const near = rect(raw, 'near', site);
    if (near[0] < far[0] || near[1] < far[1] || near[2] > far[2] || near[3] > far[3]) throw new Error(`${site} 的 near 要在 flesh.far 里面`);
    const inside = (o: { x: number; z: number }, where: string) => {
      if (o.x < near[0] || o.x > near[2] || o.z < near[1] || o.z > near[3]) throw new Error(`${where} (${o.x}, ${o.z}) 不在 near 里`);
    };
    const cradles = list(raw, 'cradle', site).map((c, i) => {
      const where = `${site} 的 cradle 第 ${i + 1} 座`;
      const spike = num(c, 'spike', where, 0.12);
      if (spike < 0.05 || spike > 1) throw new Error(`${where} 的 spike 要在 0.05（矮胖）～1（尖瘦）里`);
      const cradle = cradleOf({
        x: int(c, 'x', where), z: int(c, 'z', where), ...(c.y === undefined ? {} : { y: int(c, 'y', where) }), lift: int(c, 'lift', where, 0),
        seed: int(c, 'seed', where), radius: int(c, 'radius', where, undefined, -50, 127), tall: num(c, 'tall', where), spike, spires: int(c, 'spires', where, 0, 0, 6),
        temperature: num(c, 'temperature', where, -0.35), humidity: num(c, 'humidity', where, 1), start: int(c, 'start', where, 0, 0),
      });
      inside(cradle, where);
      return cradle;
    });
    const spills = list(raw, 'spill', site).map((s, i): Spill => {
      const where = `${site} 的 spill 第 ${i + 1} 批`;
      const spill = {
        x: int(s, 'x', where), z: int(s, 'z', where), inner: int(s, 'inner', where, 0, 0), outer: int(s, 'outer', where, undefined, 1), count: int(s, 'count', where, undefined, 1),
        falloff: num(s, 'falloff', where, 0), charge: num(s, 'charge', where, 1), canopy: num(s, 'canopy', where, 0),
        round: int(s, 'round', where, 0, 0), every: int(s, 'every', where, 1, 1), times: int(s, 'times', where, 1, 1),
      };
      if (spill.inner >= spill.outer) throw new Error(`${where} 的 inner 要小于 outer`);
      inside(spill, where);
      return spill;
    });
    const pools = list(raw, 'pool', site).map((p, i): Pool => {
      const where = `${site} 的 pool 第 ${i + 1} 滩`;
      const pool = { x: int(p, 'x', where), z: int(p, 'z', where), radius: int(p, 'radius', where, undefined, 0), count: int(p, 'count', where, undefined, 1) };
      inside(pool, where);
      return pool;
    });
    let focus: Focus | undefined;
    if (raw.focus !== undefined) {
      const f = raw.focus as Raw, where = `${site} 的 focus`;
      focus = { x: int(f, 'x', where), z: int(f, 'z', where), radius: int(f, 'radius', where, undefined, 1), y: int(f, 'y', where), round: int(f, 'round', where, undefined, 1) };
      inside(focus, where);
    }
    return { name: raw.name, near, rounds: int(raw, 'rounds', site, undefined, 0), randomSeed: int(raw, 'randomSeed', site, 1), cradles, spills, pools, ...(focus ? { focus } : {}) };
  });
  if (!sites.length) throw new Error('flesh.site 至少要有一处');
  sites.forEach((a, i) => {
    for (const b of sites.slice(i + 1)) {
      if (a.name === b.name) throw new Error(`flesh.site 重名：${a.name}`);
      if (a.near[0] <= b.near[2] && b.near[0] <= a.near[2] && a.near[1] <= b.near[3] && b.near[1] <= a.near[3]) throw new Error(`flesh.site「${a.name}」和「${b.name}」的 near 重叠了`);
    }
  });
  const clear = list(d, 'clear', 'flesh').map((raw, i): ClearBox => {
    const { from, to } = raw as ClearBox;
    if (![from, to].every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isInteger)) || from.some((v, k) => v > to[k]!)) throw new Error(`flesh.clear 第 ${i + 1} 块要写 from、to 两角 [x, y, z]，小的在前`);
    if (from[0] < far[0] || from[2] < far[1] || to[0] > far[2] || to[2] > far[3]) throw new Error(`flesh.clear 第 ${i + 1} 块不在 flesh.far 里面`);
    return { from, to };
  });
  const pack = packName(d, 'flesh');
  if (d.snow === undefined) return { pack, far, sites, clear };
  const s = d.snow as Raw, w = 'flesh.snow', c = (s.crown ?? {}) as Raw, cw = 'flesh.snow.crown';
  const snow: SnowDecl = {
    pack: packName(s, w), site: String(s.site), depth: num(s, 'depth', w, 7), seed: int(s, 'seed', w, 1),
    crown: { x: int(c, 'x', cw), z: int(c, 'z', cw), y: int(c, 'y', cw), half: num(c, 'half', cw), tall: num(c, 'tall', cw), spikes: int(c, 'spikes', cw, 11, 0), spikeTall: num(c, 'spikeTall', cw, 11) },
  };
  if (snow.pack === pack) throw new Error('flesh.snow.pack 要是另一个包');
  if (!sites.some((x) => x.name === snow.site)) throw new Error(`flesh.snow.site 没有这一处：${snow.site}`);
  return { pack, far, sites, clear, snow };
};

/** 适配器读的 flesh/job.json（sourcing/flesh/Job.java 照这个字段名） */
export const fleshJob = (s: Site, threads: number) => ({ near: s.near, threads, randomSeed: s.randomSeed, rounds: s.rounds, cradles: s.cradles, spills: s.spills, pools: s.pools, ...(s.focus ? { focus: s.focus } : {}) });
