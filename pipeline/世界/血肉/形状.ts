// 血肉重铸（Biomancy 2.8.19）肉山的外形球，照模组 MoundGenerator.genShape 逐步复刻：一串球沿主峰、副峰往上堆，脉络只在球里有能量。
// 不开服就能算：挑种子看剪影、算山顶、封雪都用它。真长时模组自己算的那份写在 spheres.tsv，形状.test.ts 拿它对过。
export type Cradle = {
  x: number;
  z: number;
  /** 温床那一格的 y；不写 = 落在当地地面上 */
  y?: number;
  /** 落地后再抬几格 */
  lift: number;
  seed: number;
  /** 半径加成，百分数，−50～127（模组里是 byte）；外形球底半径 = 8 ×（1 + radius / 100）再加一半（越干越粗）、再加壁厚 */
  radius: number;
  /** 尖瘦程度，百分数；和气温一起决定 spikiness（0 矮胖、1 尖瘦），山高 = maxBuildHeight × spikiness，封顶 maxBuildHeight − seaLevel */
  height: number;
  subSpires: number;
  maxBuildHeight: number;
  seaLevel: number;
  temperature: number;
  humidity: number;
  /** 第几轮种下（0 = 一开始） */
  startRound: number;
};
export type Sphere = { cradle: number; x: number; y: number; z: number; r: number };

// java.util.Random 那套（LegacyRandomSource）；chamber 的装饰只消耗随机数，不影响外形，也得照样消耗
class LegacyRandom {
  private state: bigint;
  constructor(seed: number) {
    this.state = (BigInt(seed) ^ 0x5deece66dn) & 0xffffffffffffn;
  }
  private next(bits: number) {
    this.state = (this.state * 0x5deece66dn + 0xbn) & 0xffffffffffffn;
    return Number(BigInt.asIntN(32, this.state >> BigInt(48 - bits)));
  }
  float() {
    return this.next(24) / 0x1000000;
  }
  skip() {
    this.next(32);
  }
  /** nextInt(bound)，bound 不是 2 的幂 */
  int(bound: number) {
    for (;;) {
      const v = this.next(31);
      const r = v % bound;
      if (v - r + (bound - 1) <= 0x7fffffff) return r;
    }
  }
}

const f = Math.fround;
const lerp = (t: number, a: number, b: number) => f(a + f(t * f(b - a)));
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
// Mth.sin / cos 查 65536 格的表
const sin = (v: number) => f(Math.sin(((Math.trunc(f(v * f(10430.378))) & 65535) * Math.PI * 2) / 65536));
const cos = (v: number) => f(Math.sin(((Math.trunc(f(f(v * f(10430.378)) + 16384)) & 65535) * Math.PI * 2) / 65536));

/** ChamberFactory.RANDOM_DEFAULT 的权重（累加）和各自的腔数 */
const chamberKinds: readonly [upTo: number, chambers: number][] = [[5, 1], [25, 5], [45, 5], [55, 2], [115, 8]];

export type MoundNumbers = { spikiness: number; height: number; wall: number; minRadius: number; baseRadius: number; topRadius: number };
/** 形状参数换成实际米数：主峰高、壁厚、底半径和山顶半径（都含壁厚） */
export const moundNumbers = (c: Cradle): MoundNumbers => {
  const radius = 8 * (1 + clamp(c.radius / 100, -0.5, 1.5));
  const heat = ((c.temperature + 0.7) / 2.7) * 0.5 + (c.temperature / 2) * 0.5;
  const erosion = 0.1 + c.humidity * (c.temperature < 0.15 ? 0.1 : 1);
  const spikiness = clamp(c.height / 100 + heat, 0, 1);
  const wall = clamp((1 - heat) * 8, 2.25, 8);
  const minRadius = 3 + erosion * 3;
  const base = radius + (radius / 2) * (1 - erosion);
  return { spikiness, wall, minRadius, height: clamp(c.maxBuildHeight * spikiness, 0, c.maxBuildHeight - c.seaLevel), baseRadius: base + wall, topRadius: minRadius + wall };
};

/** 一座肉山的外形球，y 是温床那一格的 y。副峰数取小数是模组原样（它拿这个数算夹角） */
export const moundSpheres = (c: Cradle, y: number, index = 0): Sphere[] => {
  const random = new LegacyRandom(c.seed);
  const radius = f(8 * f(1 + clamp(f(c.radius / 100), -0.5, 1.5)));
  const heat = f(f(f(f(c.temperature + f(0.7)) / f(2.7)) * 0.5) + f(f(c.temperature / 2) * 0.5));
  const erosion = f(f(0.1) + f(c.humidity * (c.temperature < 0.15 ? f(0.1) : 1)));
  const spikiness = clamp(f(f(c.height / 100) + heat), 0, 1);
  const slant = f(f(f(0.1) + random.float()) + f(heat * 2));
  const wall = clamp(f(f(1 - heat) * 8), 2.25, 8);
  const minRadius = f(3 + f(erosion * 3));
  const baseRadius = f(radius + f((radius / 2) * f(1 - erosion)));
  const maxRadius = f(minRadius + baseRadius);
  const subSpireRadius = f(maxRadius / 2);
  // countCirclesOnCircumference：半径正好一半，总是 6
  const subSpires = clamp(c.subSpires, 0, f(f(Math.PI) / f(Math.asin(f(subSpireRadius / maxRadius)))));
  const maxHeight = clamp(f(c.maxBuildHeight * spikiness), 0, c.maxBuildHeight - c.seaLevel);
  const lx = random.float() - random.float();
  const lz = random.float() - random.float();
  const len = Math.sqrt(lx * lx + lz * lz);
  const lean = len < 1e-4 ? { x: 0, z: 0 } : { x: lx / len, z: lz / len };
  const maxLean = { x: lean.x * 2, z: lean.z * 2 };
  const out: Sphere[] = [];

  const sphere = (x: number, sy: number, z: number, r: number, chamber: number, kind: 'cradle' | 'default' | 'cap') => {
    out.push({ cradle: index, x, y: sy, z, r });
    if (kind === 'cradle') for (let i = 0; i < 4; i++) random.skip();
    else if (chamber >= 8) {
      if (kind === 'cap') random.float();
      else {
        const pick = random.int(115);
        const n = chamberKinds.find(([upTo]) => pick < upTo)![1];
        for (let i = 0; i < n; i++) {
          random.int(79);
          random.skip();
        }
      }
    }
  };
  const spire = (x: number, oy: number, z: number, height: number, base: number, main: boolean) => {
    let prev = { x: 0, z: 0 };
    let prevRadius = f(base + wall);
    let total = 0;
    if (main) prevRadius = Math.max(14, prevRadius);
    sphere(x, oy, z, prevRadius, main ? Math.max(12, prevRadius - wall / 2) : f(prevRadius - wall / 2), main ? 'cradle' : 'default');
    while (total < height) {
      const t = f(total / height);
      const cold = lerp(f(t * t), base, minRadius);
      const warm = lerp(f(1 - f(f(1 - t) * f(1 - t))), base, minRadius);
      const r = f(clamp(lerp(spikiness, cold, warm), minRadius, maxRadius) + wall);
      const h = f(f(total + f(r / 2)) + lerp(t, 0, f(r / 2.5)));
      if (h >= height) break;
      const k = f(f(random.float() - 1) * slant);
      const dx = lean.x * k;
      const dz = lean.z * k;
      // maxLean 带着方向的符号：方向为负时这个条件恒真，模组原样如此
      const leanX = Math.abs(prev.x + dx) >= maxLean.x ? prev.x - dz : prev.x + dx;
      const leanZ = Math.abs(prev.z + dz) >= maxLean.z ? prev.z - dz : prev.z + dz;
      sphere(x + leanX, oy + h, z + leanZ, r, f(r - wall / 2), 'default');
      prev = { x: leanX, z: leanZ };
      prevRadius = r;
      total = h;
    }
    sphere(x + prev.x, oy + total + (prevRadius / 2) * 1.5, z + prev.z, prevRadius / 2, prevRadius / 2, 'cap');
  };

  const ox = c.x + 0.5;
  const oy = y + 0.5;
  const oz = c.z + 0.5;
  spire(ox, oy, oz, maxHeight, baseRadius, true);
  const subRadius = f(f(baseRadius + wall) * sin(f(Math.PI) / subSpires));
  const ring = f(lerp(spikiness, subSpireRadius, baseRadius) + wall);
  const start = f(random.float() * f(Math.PI * 2));
  const step = f(f(Math.PI * 2) / subSpires);
  for (let n = 0; n < subSpires; n++) {
    const arc = f(start + f(step * n));
    spire(ox + f(sin(arc) * ring), oy, oz + f(cos(arc) * ring), f(maxHeight / f(1.5 + f(random.float() * 1.5))), subRadius, false);
  }
  return out;
};
