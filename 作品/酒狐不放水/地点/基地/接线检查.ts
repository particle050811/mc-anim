// 接线检查：在搭好的网格上从源头往外走一遍，查每台机器是不是真接上了。
// AE 照 AE2 15.3.4 的 PathingCalculation 分频道：先走致密线缆、再走普通线缆、最后走设备，每个节点认最先走到它的那条路，
// 致密线缆过 32 个、普通线缆和设备过 8 个，路上有一处满了就分不到。合成 CPU、装配矩阵、量子计算机整座占一个。
// 电、水、气：从发电口、水泵、制气机器出发，沿线缆、管子、储能储罐往下传；pipez 要有抽取头才会从电池、储罐里抽。
import { type Builder, type Dir, directions, idOf, opposite, step } from './搭建.ts';
import { carries, type LineCell, Lines, lineName } from './线路.ts';
import { aeSide, type Device, deviceOf, type Need, type Resource } from './设备.ts';

type Spot = { key: string; x: number; y: number; z: number; state: string; dev: Device };
export type WiringReport = {
  problems: string[];
  /** 各项：接上的台数 / 要接的台数 */
  counts: Partial<Record<Need, [number, number]>>;
  /** 每种颜色的致密主干出控制器那一格走了几个频道 */
  trunks: { name: string; used: number }[];
  channels: number;
  machines: Record<string, number>;
};
const say: Record<Need, string> = { power: '没通电', water: '没通水', gas: '没通气', feed: '背后没有接上 AE 的进出料口', ae: '没接进 ME 网络（或没分到频道）', intake: '正下方不是水', sun: '头顶见不到天' };
const feeders = /^(ae2:interface|expatternprovider:ex_interface|ae2:pattern_provider|expatternprovider:ex_pattern_provider|advanced_ae:adv_pattern_provider|packagedauto:unpackager)$/;
const busParts = new Set(['import', 'export', 'io', 'storage', 'iface', 'provider']);

export const checkWiring = (b: Builder, lines: Lines): WiringReport => {
  const problems: string[] = [];
  const spots = new Map<string, Spot>();
  const [mx, my, mz] = b.min, [sx, sy, sz] = b.size;
  const devices = b.palette.map((s) => deviceOf(s));
  for (let o = 0; o < b.cells.length; o++) {
    const c = b.cells[o]!, dev = devices[c];
    if (!dev) continue;
    const x = (o % sx) + mx, z = Math.floor((o % (sx * sz)) / sx) + mz, y = Math.floor(o / (sx * sz)) + my, key = Lines.key(x, y, z);
    spots.set(key, { key, x, y, z, state: b.palette[c]!, dev });
  }
  const next = (p: { x: number; y: number; z: number }, d: Dir) => Lines.key(p.x + step[d][0], p.y + step[d][1], p.z + step[d][2]);

  // ---------- AE ----------
  type Node = { key: string; max: number; rank: 0 | 1 | 2; wants: boolean; cluster?: string; parent: Node | null; used: number; ok: boolean; cell?: LineCell; spot?: Spot };
  const nodes = new Map<string, Node>();
  const add = (key: string, n: Omit<Node, 'key' | 'parent' | 'used' | 'ok'>) => nodes.set(key, { key, parent: null, used: 0, ok: false, ...n });
  for (const [key, c] of lines.cells) {
    if (c.kind.family !== 'ae') continue;
    add(key, { max: c.kind.dense ? 32 : 8, rank: c.kind.dense ? 0 : 1, wants: false, cell: c });
    for (const d of directions) if (c.parts[d] && c.parts[d] !== 'anchor') add(`${key}|${d}`, { max: 8, rank: 2, wants: true, cell: c });
  }
  // 整座算一个的多方块：相连的同类格归到一组
  const clusterOf = new Map<string, string>();
  const family = (s: string) => (/^jiuhu_base:cpu_/.test(s) ? 'cpu' : /quantum_shell/.test(s) ? 'quantum' : 'matrix');
  for (const s of spots.values()) {
    if (s.dev.ae !== 'cluster' || clusterOf.has(s.key)) continue;
    const stack = [s];
    clusterOf.set(s.key, s.key);
    while (stack.length) {
      const p = stack.pop()!;
      for (const d of directions) {
        const q = spots.get(next(p, d));
        if (q?.dev.ae === 'cluster' && !clusterOf.has(q.key) && family(q.state) === family(p.state)) {
          clusterOf.set(q.key, s.key);
          stack.push(q);
        }
      }
    }
  }
  for (const s of spots.values()) {
    const ae = s.dev.ae;
    if (!ae) continue;
    add(s.key, { max: ae === 'source' ? Infinity : ae === 'bridge' ? 32 : 8, rank: ae === 'bridge' ? 0 : 2, wants: ae === 'channel' || ae === 'cluster', spot: s, ...(ae === 'cluster' ? { cluster: clusterOf.get(s.key)! } : {}) });
  }
  const neighbours = (n: Node): Node[] => {
    const out: Node[] = [];
    if (n.key.includes('|')) return out;
    for (const d of directions) {
      if (n.cell) {
        const l = n.cell.links[d];
        const m = l === 'line' || l === 'device' ? nodes.get(next(n.cell, d)) : l === 'part' ? nodes.get(`${n.key}|${d}`) : undefined;
        if (m) out.push(m);
      } else {
        const s = n.spot!, m = nodes.get(next(s, d));
        if (!m) continue;
        if (m.cell ? m.cell.links[opposite[d]] === 'device' : aeSide(s.state, d) && aeSide(m.spot!.state, opposite[d])) out.push(m);
      }
    }
    return out;
  };
  const sources = [...nodes.values()].filter((n) => n.spot?.dev.ae === 'source');
  const queues: Node[][] = [[], [], []], seen = new Set<Node>(sources), served = new Set<string>();
  const enqueue = (n: Node, from: number) => {
    seen.add(n);
    queues[Math.max(n.rank, from)]!.push(n);
  };
  const take = (n: Node) => {
    for (let p: Node | null = n; p; p = p.parent) if (p.used >= p.max) return false;
    for (let p: Node | null = n; p; p = p.parent) p.used++;
    return true;
  };
  let channels = 0;
  const visit = (n: Node, parent: Node | null, from: number) => {
    n.parent = parent;
    if (!n.wants) n.ok = true;
    else if (n.cluster && served.has(n.cluster)) n.ok = true;
    else if (take(n)) {
      n.ok = true;
      channels++;
      if (n.cluster) served.add(n.cluster);
    }
    enqueue(n, from);
  };
  const roots: Node[] = [];
  for (const s of sources) {
    s.ok = true;
    for (const n of neighbours(s)) if (!seen.has(n)) {
      visit(n, null, 0);
      roots.push(n);
    }
  }
  for (let q = 0; q < 3; q++) for (let i = 0; i < queues[q]!.length; i++) for (const n of neighbours(queues[q]![i]!)) if (!seen.has(n)) visit(n, queues[q]![i]!, q);
  const online = (key: string) => nodes.get(key)?.ok ?? false;
  // 控制器：连成一座，且没有哪块在两个方向上都是两头有邻居
  for (const s of sources) {
    const has = (d: Dir) => spots.get(next(s.spot!, d))?.dev.ae === 'source';
    const both = [has('east') && has('west'), has('up') && has('down'), has('north') && has('south')].filter(Boolean).length;
    if (both > 1) problems.push(`ME 控制器 (${s.key}) 在两个方向上都是两头有邻居，会罢工`);
  }
  for (const n of nodes.values()) if (n.cell && !n.ok && !n.key.includes('|')) problems.push(`AE 线缆 ${lineName(n.cell.kind)} (${n.key}) 没通到控制器`);
  for (const n of nodes.values()) if (n.key.includes('|') && !n.ok) problems.push(`AE 部件 ${n.cell!.parts[n.key.split('|')[1] as Dir]} (${n.key}) 没分到频道`);

  // ---------- 电、水、气 ----------
  // 同一张网：同家同种、互相接着的线算一张
  type Net = { cells: LineCell[]; ends: { dev: Spot; pull: boolean }[]; pipez: boolean };
  const nets: Net[] = [], netOf = new Map<string, Net>();
  for (const [key, c] of lines.cells) {
    if (c.kind.family === 'ae' || netOf.has(key)) continue;
    const net: Net = { cells: [], ends: [], pipez: c.kind.family === 'pipez' };
    const stack = [c];
    netOf.set(key, net);
    while (stack.length) {
      const p = stack.pop()!;
      net.cells.push(p);
      for (const d of directions) {
        const l = p.links[d], k = next(p, d);
        if (l === 'line') {
          const q = lines.cells.get(k);
          if (!q) continue; // 那一格被拆了
          if (!netOf.has(k)) {
            netOf.set(k, net);
            stack.push(q);
          }
        } else if (l === 'device' || l === 'extract') {
          const s = spots.get(k);
          if (s) net.ends.push({ dev: s, pull: l === 'extract' });
        }
      }
    }
    nets.push(net);
  }
  const bodyMates = (s: Spot): Spot[] => {
    if (!s.dev.body) return [s];
    const re = s.dev.body, out: Spot[] = [], stack = [[s.x, s.y, s.z] as const], had = new Set([s.key]);
    while (stack.length) {
      const [x, y, z] = stack.pop()!;
      const me = spots.get(Lines.key(x, y, z));
      if (me?.dev.body) out.push(me);
      for (const d of directions) {
        const q = [x + step[d][0], y + step[d][1], z + step[d][2]] as const, k = Lines.key(...q);
        if (!had.has(k) && re.test(idOf(b.get(...q)))) {
          had.add(k);
          stack.push(q);
        }
      }
    }
    return out;
  };
  const spread = (r: Resource, begin: (s: Spot) => boolean) => {
    const live = new Set<string>();
    const wake = (s: Spot) => {
      let any = false;
      for (const m of bodyMates(s)) if (!live.has(m.key)) {
        live.add(m.key);
        any = true;
      }
      return any;
    };
    for (const s of spots.values()) if (s.dev.ports?.[r] === 'out' && begin(s)) wake(s);
    // 制气机器、泵这类会自己吐到贴着的储罐里
    for (const s of spots.values()) if (s.dev.ports?.[r] === 'out' && live.has(s.key)) for (const d of directions) {
      const t = spots.get(next(s, d));
      if (t?.dev.ports?.[r] === 'store') wake(t);
    }
    for (let changed = true; changed; ) {
      changed = false;
      for (const net of nets) {
        if (!net.cells.some((c) => carries(c.kind).includes(r))) continue;
        const on = net.ends.some(({ dev, pull }) => live.has(dev.key) && ((dev.dev.ports?.[r] === 'out' && (!net.pipez || pull)) || (dev.dev.ports?.[r] === 'store' && (pull || (!net.pipez && dev.dev.body)))));
        if (!on) continue;
        for (const { dev, pull } of net.ends) if (!pull && dev.dev.ports?.[r] && dev.dev.ports[r] !== 'out' && wake(dev)) changed = true;
      }
    }
    return live;
  };
  const powered = spread('power', () => true);
  const watered = spread('fluid', (s) => powered.has(s.key) && (!s.dev.needs?.includes('intake') || idOf(b.get(s.x, s.y - 1, s.z)) === 'minecraft:water'));
  const gassed = spread('gas', (s) => (!s.dev.needs?.includes('power') || powered.has(s.key)) && (!s.dev.beside || directions.some((d) => { const t = spots.get(next(s, d)); return t !== undefined && s.dev.beside!.test(idOf(t.state)) && powered.has(t.key); })));
  // 控制器有一格通电，整座就有电
  if (sources.some((s) => powered.has(s.key))) for (const s of sources) powered.add(s.key);

  // ---------- 进出料 ----------
  /** 贴着这台机器、分到了频道的总线部件 */
  const partsAt = (s: Spot) => directions.flatMap((d) => { const k = next(s, d), p = lines.cells.get(k)?.parts[opposite[d]]; return p && online(`${k}|${opposite[d]}`) ? [p] : []; });
  const fed = (s: Spot) => {
    if (s.dev.passive) {
      const parts = partsAt(s);
      return parts.includes('io') || (parts.includes('import') && parts.includes('export'));
    }
    return directions.some((d) => {
      const k = next(s, d), t = spots.get(k);
      if (t && feeders.test(idOf(t.state)) && online(k)) return true;
      const c = lines.cells.get(k);
      if (!c) return false;
      if (c.kind.family === 'ae') return busParts.has(c.parts[opposite[d]] ?? '') && online(`${k}|${opposite[d]}`);
      return carries(c.kind).includes('item') && netOf.get(k)!.ends.some((e) => feeders.test(idOf(e.dev.state)) && online(e.dev.key));
    });
  };
  const seesSky = (s: Spot) => {
    for (let y = s.y + 1; y < my + sy; y++) {
      const over = b.get(s.x, y, s.z);
      if (over && !/glass|window/.test(idOf(over))) return false;
    }
    return true;
  };

  const counts: WiringReport['counts'] = {}, machines: Record<string, number> = {}, missing = new Map<string, string[]>();
  const test: Record<Need, (s: Spot) => boolean> = { power: (s) => powered.has(s.key), water: (s) => watered.has(s.key), gas: (s) => gassed.has(s.key), feed: fed, ae: (s) => bodyMates(s).some((t) => online(t.key)), intake: (s) => idOf(b.get(s.x, s.y - 1, s.z)) === 'minecraft:water', sun: seesSky };
  for (const s of spots.values()) {
    machines[s.dev.name] = (machines[s.dev.name] ?? 0) + 1;
    for (const n of s.dev.needs ?? []) {
      const ok = test[n](s), c = (counts[n] ??= [0, 0]);
      c[1]++;
      if (ok) c[0]++;
      else {
        const k = `${s.dev.name} ${say[n]}`;
        (missing.get(k) ?? missing.set(k, []).get(k)!).push(`(${s.key.replaceAll(',', ', ')})`);
      }
    }
  }
  for (const [k, at] of missing) problems.push(`${k}：${at.length} 台，如 ${at.slice(0, 4).join(' ')}`);
  // 断头的线、没接到任何机器的网
  for (const c of lines.cells.values()) if (Object.keys(c.links).length < 2 && !Object.values(c.links).some((l) => l !== 'line')) problems.push(`${lineName(c.kind)} 在 (${c.x}, ${c.y}, ${c.z}) 断头`);
  // 感应矩阵的进口和出口不能在同一张电网上
  for (const net of nets) {
    const ports = net.ends.filter((e) => idOf(e.dev.state) === 'mekanism:induction_port').map((e) => e.dev.state);
    if (new Set(ports).size > 1) problems.push('感应矩阵的进口和出口接在同一张电网上');
  }
  const trunks = roots.filter((n) => n.cell?.kind.family === 'ae').map((n) => ({ name: lineName(n.cell!.kind), used: n.used }));
  return { problems, counts, trunks, channels, machines };
};
