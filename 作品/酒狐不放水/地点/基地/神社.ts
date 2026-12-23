// 崖顶的神社：湖里的大鸟居、清水舞台、庭院和尖啸方尖碑、本殿、三重塔、千本鸟居的石阶。住处、锻冶场这些在 屋舍.ts。
import { facadeZ, lakeTorii, level, mainHall, obelisk, pagoda, skylight, stage, toriiStairs } from './布局.ts';
import { type Builder, hash, type Horizontal, horizontals, opposite, state, step } from './搭建.ts';
import { copperRoof, masonry, paving, wall, wood } from './材料.ts';
import { groundAt } from './地形.ts';
import { gable, hipGable, layRoof, pyramid, type Surface, topOf } from './屋顶.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);
const slab = (id: string, type: 'top' | 'bottom') => state(id, { type });
const stairs = (id: string, facing: Horizontal, half: 'top' | 'bottom' = 'bottom') => state(id, { facing, half });
const giboshi = own('giboshi');

/** 鸟居：两根柱、贯、笠木两头上翘。x 是中线，柱心离中线 half 格；朝南北（人从 z 方向穿过去） */
export const torii = (b: Builder, o: { x: number; y: number; z: number; half: number; height: number; axis?: 'x' | 'z'; thick?: boolean; rope?: boolean }) => {
  const { x, y, z, half, height, thick = false } = o, along = o.axis ?? 'x';
  const at = (u: number, v: number, w: number): [number, number, number] => (along === 'x' ? [x + u, v, z + w] : [x + w, v, z + u]);
  const put = (u: number, v: number, w: number, s: string) => b.put(...at(u, v, w), s, 'solid', true);
  const beam = along === 'x' ? wood.redBeamX : wood.redBeamZ, black = along === 'x' ? wood.blackBeamX : wood.blackBeamZ;
  const outward = (side: 1 | -1): Horizontal => (along === 'x' ? (side > 0 ? 'east' : 'west') : side > 0 ? 'south' : 'north');
  const top = y + height;
  for (const side of [-1, 1] as const) {
    const plan = thick ? ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) : ([[0, 0]] as const);
    for (const [du, dw] of plan) for (let v = y; v < top - 1; v++) put(side * half + du, v, dw, v < y + (thick ? 3 : 1) ? wood.blackPost : wood.redPost);
  }
  const reach = half + (thick ? 3 : 1);
  const nuki = top - (thick ? 5 : 3);
  for (let u = -reach; u <= reach; u++) {
    put(u, nuki, 0, beam);
    if (thick) put(u, nuki + 1, 0, beam);
  }
  // 额束和匾
  if (thick) for (let v = nuki + 2; v < top - 1; v++) for (const u of [-1, 0, 1]) put(u, v, 0, u === 0 ? wall.gold : wood.black);
  else put(0, nuki + 1, 0, wood.redPost);
  // 岛木 + 笠木：两头各翘一格
  const span = reach + (thick ? 3 : 1);
  for (let u = -span; u <= span; u++) {
    const end = Math.abs(u) - (span - (thick ? 2 : 1));
    const lift = end > 0 ? 1 : 0;
    const side = u > 0 ? 1 : -1;
    for (const w of thick ? [-1, 0, 1] : [0]) {
      if (Math.abs(u) <= span - 1) put(u, top - 1, w, beam);
      if (lift) put(u, top - 1, w, stairs(wood.redStairs, outward(-side as 1 | -1), 'top'));
      put(u, top, w, thick ? black : beam);
      put(u, top + 1, w, slab(wood.blackSlab, 'bottom'));
    }
    if (lift && thick) for (const w of [-1, 0, 1]) put(u, top + 1, w, end === 2 ? black : stairs('jiuhu_base:lacquer_stairs', outward(side as 1 | -1)));
  }
  if (o.rope) for (let u = -half + 1; u < half; u++) put(u, nuki - 1, 0, own('shimenawa', { axis: along, part: 'mid' }));
};

/** 朱漆栏杆：每隔 every 格一根柱、柱头金宝珠 */
export const railing = (b: Builder, points: readonly (readonly [number, number])[], y: number, every = 4) => {
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1]!, [x1, z1] = points[i]!;
    const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)), dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    for (let t = i === 1 ? 0 : 1; t <= len; t++, n++) {
      const x = x0 + dx * t, z = z0 + dz * t, post = t === len || (i === 1 && t === 0) || t % every === 0;
      b.put(x, y, z, post ? wood.redPost : wood.redFence);
      if (post) b.put(x, y + 1, z, giboshi);
    }
  }
};

/** 石灯笼：下一格是座和柱，上一格是火袋和笠（模型在 酒狐基地方块包.py） */
export const stoneLantern = (b: Builder, x: number, y: number, z: number, soul = false) => {
  b.put(x, y, z, own('stone_lantern', { part: 'lower' }));
  b.put(x, y + 1, z, own('stone_lantern', { part: soul ? 'soul' : 'warm' }));
};

// ---------- 清水舞台 ----------

const buildStage = (b: Builder) => {
  b.part = '清水舞台';
  const { x0, x1, z0, z1 } = stage, y = level.court;
  // 台面：横铺木板，外圈一道朱漆边梁
  b.fill([x0, y, z0, x1, y, z1], (x, _y, z) => (x === x0 || x === x1 || z === z1 ? (z === z1 ? wood.redBeamX : wood.redBeamZ) : wood.floor), 'solid', true);
  b.fill([x0 + 1, y - 1, z0 + 1, x1 - 1, y - 1, z1 - 1], (x, _y, z) => ((x - x0) % 5 === 1 ? wood.darkBeamZ : (z - z0) % 5 === 0 ? wood.darkBeamX : ''), 'solid');
  // 悬造：两排通天柱落到石坪，贯木一层层穿过去
  const posts = [-13, -8, -3, 3, 8, 13], rows = [facadeZ + 4, z1 - 1];
  for (const x of posts)
    for (const z of rows) {
      const foot = groundAt(x, z);
      b.put(x, foot + 1, z, 'minecraft:polished_andesite', 'solid', true);
      for (let v = foot + 2; v < y; v++) b.put(x, v, z, wood.redPost, 'solid', true);
    }
  // 两层贯：下面一层正中一间不拉，留出进机房的门洞
  for (const v of [11, 16]) {
    for (const z of rows) for (let x = x0 + 1; x < x1; x++) if (!posts.includes(x) && !(v === 11 && Math.abs(x) < 3)) b.put(x, v, z, wood.redBeamX);
    for (const x of posts) for (let z = rows[0]! + 1; z < rows[1]!; z++) b.put(x, v, z, wood.redBeamZ);
  }
  // 最上一层贯头出柱、包金
  for (const x of posts) b.put(x, 16, z1, wall.gold);
  railing(b, [[x0, z0 + 1], [x0, z1], [x1, z1], [x1, z0 + 1]], y + 1, 4);
  for (const [x, z] of [[x0 + 1, z1 - 1], [x1 - 1, z1 - 1]] as const) {
    b.put(x, y + 1, z, wood.blackPost);
    b.put(x, y + 2, z, 'mcwlights:red_paper_lamp');
  }
};

// ---------- 庭院和方尖碑 ----------

/** 尖啸方尖碑：方尖碑下面是诅咒之笼，再往下四层高头骨，一层 8、16、24、32 个，像信标底座那样摊开。活埋亚波伦的那个头位留空，由段里摆人；它在正面那一排偏东两格，正中让给跳舞的酒狐 */
export const buriedSkull = { x: obelisk.x + 2, z: obelisk.z + 4 } as const;
const buildObelisk = (b: Builder) => {
  b.part = '方尖碑';
  const y = level.court + 1, { x: cx, z: cz } = obelisk;
  for (let layer = 4; layer >= 1; layer--) {
    const yy = y + (4 - layer);
    for (let dz = -layer; dz <= layer; dz++)
      for (let dx = -layer; dx <= layer; dx++) {
        const edge = Math.max(Math.abs(dx), Math.abs(dz)) === layer;
        if (!edge) b.put(cx + dx, yy, cz + dz, layer === 1 ? 'goety:cursed_cage' : 'goety:shade_stone_bricks');
        else {
          // 脸朝外；四角朝南北
          const facing: Horizontal = Math.abs(dz) === layer ? (dz > 0 ? 'south' : 'north') : dx > 0 ? 'east' : 'west';
          if (layer === 4 && cx + dx === buriedSkull.x && cz + dz === buriedSkull.z) continue;
          b.put(cx + dx, yy, cz + dz, own('tall_skull', { facing }));
        }
      }
  }
  b.put(cx, y + 4, cz, state('goety:shriek_obelisk', { powered: true, shrieking: true }));
  // 底下一圈幽匿和暗影砖
  b.fill([cx - 5, y - 1, cz - 5, cx + 5, y - 1, cz + 5], (x, _y, z) => (Math.max(Math.abs(x - cx), Math.abs(z - cz)) === 5 ? 'goety:shade_tiles' : hash(x, 0, z, 7) < 0.35 ? 'minecraft:sculk' : 'goety:shade_stone_bricks'), 'solid', true);
  for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]] as const) {
    b.put(cx + dx, y, cz + dz, 'goety:shade_pillar[axis=y]');
    b.put(cx + dx, y + 1, cz + dz, state('goety:shade_soul_brazier', { lit: true, waterlogged: false }));
  }
};

const buildCourt = (b: Builder) => {
  b.part = '庭院';
  const y = level.court;
  // 参道：舞台 → 绕方尖碑一圈 → 本殿石阶；两边通到住处和锻冶场
  const path = (x: number, z: number) => {
    const ax = Math.abs(x);
    if (z >= 1 && z <= 5) return ax <= 4;
    if (z >= -11 && z <= 0) return Math.max(ax, Math.abs(z - obelisk.z)) <= 8 && Math.max(ax, Math.abs(z - obelisk.z)) > 5;
    if (z < -11 && z >= -17) return ax <= 4;
    return false;
  };
  const cross = (x: number, z: number) => (z >= -19 && z <= -17 && x >= -36 && x <= 37) || (z >= -5 && z <= -3 && Math.abs(x) >= 9 && x >= -22 && x <= 37) || (z >= -7 && z < -5 && Math.abs(x - toriiStairs.x) <= 1);
  b.fill([-37, y, -39, 38, y, 5], (x, _y, z) => (path(x, z) || cross(x, z) ? paving(x, z) : ''), 'ground');
  // 枯山水：方尖碑左右两块耙纹碎石，绕着石组打圈
  for (const s of [-1, 1] as const) {
    const cx = s * 15, cz = 0;
    const rocks: [number, number, number][] = [[cx - 2, cz - 1, 2], [cx + 3, cz + 2, 1]];
    for (let z = cz - 2; z <= cz + 5; z++)
      for (let x = cx - 6; x <= cx + 6; x++) {
        if (z > 5) continue;
        // 机房的天窗开在西边这块里，围一圈石框
        const frame = Math.max(Math.abs(x - skylight.x), Math.abs(z - skylight.z));
        if (frame === 0) continue;
        const edge = x === cx - 6 || x === cx + 6 || z === cz - 2 || z === 5 || frame === 1;
        b.put(x, y, z, edge ? state('polished_andesite') : state('supplementaries:raked_gravel', { shape: 'east_west' }), 'solid', true);
      }
    for (const [rx, rz, h] of rocks) {
      for (let v = 0; v <= h; v++) b.put(rx, y + v, rz, v === h ? 'minecraft:mossy_cobblestone' : 'minecraft:andesite', 'solid', true);
      b.put(rx + 1, y, rz, 'minecraft:moss_block', 'solid', true);
      b.put(rx + 1, y + 1, rz, slab('minecraft:andesite_slab', 'bottom'));
      b.put(rx - 1, y, rz, 'minecraft:moss_block', 'solid', true);
      b.put(rx, y, rz + 1, 'minecraft:moss_block', 'solid', true);
    }
  }
  for (const s of [-1, 1] as const) for (const z of [3, -14]) stoneLantern(b, s * 5, y + 1, z);
  for (const x of [-22, -10, 10, 29]) stoneLantern(b, x, y + 1, -15);
  // 本殿石阶两边的白狐
  for (const s of [-1, 1] as const) {
    b.put(s * 6, y + 1, -15, 'minecraft:chiseled_stone_bricks');
    b.put(s * 6, y + 2, -15, own('kitsune', { facing: 'south' }));
  }
  // 崖边的栏杆：舞台两侧沿着崖顶
  railing(b, [[-33, facadeZ - 1], [stage.x0 - 1, facadeZ - 1]], y + 1, 6);
  railing(b, [[stage.x1 + 1, facadeZ - 1], [30, facadeZ - 1]], y + 1, 5);
  // 手水舍
  const hx = -18, hz = -13;
  b.fill([hx, y, hz, hx + 4, y, hz + 3], 'minecraft:polished_andesite', 'solid', true);
  b.fill([hx + 1, y + 1, hz + 1, hx + 3, y + 1, hz + 2], (x) => (x === hx + 1 ? 'minecraft:stone_bricks' : 'minecraft:water_cauldron[level=3]'));
  for (const [x, z] of [[hx, hz], [hx + 4, hz], [hx, hz + 3], [hx + 4, hz + 3]] as const) for (let v = 1; v <= 3; v++) b.put(x, y + v, z, wood.redPost);
  layRoof(b, [hx - 3, hz - 3, hx + 7, hz + 6], gable({ cx: hx + 2.5, cz: hz + 2, halfX: 4.5, halfZ: 3.8, eave: y + 4, slope: { start: 0.5, curve: 0.05 }, corner: { lift: 0.8, reach: 3 }, ridge: 'x' }), copperRoof, { soffit: () => false });
};

// ---------- 本殿 ----------

const buildMainHall = (b: Builder) => {
  b.part = '本殿';
  const { x0, x1, z0, z1 } = mainHall, base = level.court + 1, floor = level.court + 3;
  // 石台基、回廊
  b.fill([x0 - 3, base, z0 - 3, x1 + 3, base + 1, z1 + 3], (x, y, z) => (x === x0 - 3 || x === x1 + 3 || z === z0 - 3 || z === z1 + 3 ? (y === base + 1 ? 'minecraft:polished_andesite' : masonry(x, y, z)) : 'minecraft:stone_bricks'), 'solid');
  b.fill([x0 - 2, floor, z0 - 2, x1 + 2, floor, z1 + 2], (x, _y, z) => (x < x0 || x > x1 || z < z0 || z > z1 ? wood.floor : state('farmersdelight:tatami', { facing: 'north', paired: false })), 'solid');
  // 正面石阶九格宽、三级
  for (let i = 0; i < 3; i++)
    for (let x = -4; x <= 4; x++) {
      const z = z1 + 5 - i;
      for (let y = base; y < base + i; y++) b.put(x, y, z, 'minecraft:stone_bricks', 'solid', true);
      b.put(x, base + i, z, stairs('minecraft:stone_brick_stairs', 'north'), 'solid', true);
    }
  const postsX = [x0, x0 + 3, x0 + 6, x1 - 6, x1 - 3, x1], postsZ = [z0, z0 + 4, z0 + 9, z1];
  const isPost = (x: number, z: number) => ((x === x0 || x === x1) && postsZ.includes(z)) || ((z === z0 || z === z1) && postsX.includes(x));
  const wallY = floor + 1, high = 5;
  for (let y = wallY; y < wallY + high; y++)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        if (x !== x0 && x !== x1 && z !== z0 && z !== z1) continue;
        if (isPost(x, z)) {
          b.put(x, y, z, y === wallY ? wall.gold : wood.redPost);
          continue;
        }
        const k = y - wallY;
        // 正面：当中三间敞开，两边的间是障子
        if (z === z1 && Math.abs(x) <= 2 && k < 4) continue;
        if (z === z1) {
          if (k < 2) b.put(x, y, z, state('youkaishomecoming:fine_grid_framed_shoji', { facing: 'south', half: k === 0 ? 'lower' : 'upper', hinge: x % 2 === 0 ? 'left' : 'right', open: false }));
          else b.put(x, y, z, k === 2 ? wood.red : k === 3 ? wall.fine : wood.redBeamX);
          continue;
        }
        const lie = z === z0 ? wood.redBeamX : wood.redBeamZ;
        b.put(x, y, z, k === 0 || k === 4 ? lie : k === 2 ? wall.cross : wall.plaster);
      }
  // 柱头：一圈横梁，每根柱往外挑一只倒挂的斗栱
  const ring = wallY + high;
  b.walls([x0, ring, z0, x1, ring, z1], (_x, _y, z) => (z === z0 || z === z1 ? wood.redBeamX : wood.redBeamZ));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!isPost(x, z)) continue;
    for (const d of horizontals) {
      const [dx, , dz] = step[d], nx = x + dx, nz = z + dz;
      if (nx >= x0 && nx <= x1 && nz >= z0 && nz <= z1) continue;
      b.put(nx, ring - 1, nz, stairs(wood.redStairs, opposite[d] as Horizontal, 'top'));
      b.put(nx, ring, nz, wood.red);
      b.put(nx + dx, ring, nz + dz, stairs(wood.redStairs, opposite[d] as Horizontal, 'top'));
      b.put(nx, ring - 2, nz, state('lantern', { hanging: true }));
    }
  }
  // 屋顶：歇山，正面接一间向拜（山花朝南）
  const cx = 0.5, cz = (z0 + z1 + 1) / 2, halfX = x1 + 0.5 + 5, halfZ = (z1 - z0 + 1) / 2 + 4.5, eave = ring + 1;
  const hip = 6.5;
  const main = hipGable({ cx, cz, halfX, halfZ, eave, slope: { start: 0.4, curve: 0.048 }, corner: { lift: 1.7, reach: 7 }, hip, ridge: 'x' });
  const porchZ = z1 + 12;
  const porchTop = gable({ cx, cz: (cz + porchZ) / 2, halfX: 6, halfZ: (porchZ - cz) / 2, eave: eave - 1, slope: { start: 0.42, curve: 0.075 }, corner: { lift: 0.9, reach: 3 }, ridge: 'z' });
  const porch: Surface = (x, z) => (z < cz ? null : porchTop(x, z));
  const roof: Surface = (x, z) => {
    const a = main(x, z), c = porch(x, z);
    return a === null ? c : c === null ? a : Math.max(a, c);
  };
  // 山墙：歇山两头的三角，白墙、朱漆柱、金悬鱼
  for (const s of [-1, 1] as const) {
    const gx = Math.floor(cx + s * (halfX - hip)) - (s > 0 ? 1 : 0);
    for (let z = Math.floor(cz - halfZ); z <= cz + halfZ; z++) {
      const outer = topOf(main, gx + s * 2, z), inner = topOf(main, gx, z);
      if (outer === null || inner === null) continue;
      for (let y = outer - 1; y < inner - 1; y++) b.put(gx, y, z, Math.abs(z + 0.5 - cz) < 0.6 ? wood.redPost : (y - outer) % 3 === 2 ? wood.redBeamZ : wall.plaster);
    }
  }
  const inBody = (x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  layRoof(b, [Math.floor(cx - halfX) - 1, Math.floor(cz - halfZ) - 1, Math.ceil(cx + halfX) + 1, porchZ + 1], roof, copperRoof, { soffit: (x, z) => !inBody(x, z) && main(x + 0.5, z + 0.5) !== null });
  // 正脊、千木、鲣木
  const ridgeY = topOf(main, 0, Math.floor(cz))!, rx0 = Math.floor(cx - (halfX - hip)) - 1, rx1 = -rx0;
  for (let x = rx0; x <= rx1; x++) b.put(x, ridgeY, Math.floor(cz), Math.abs(x) === rx1 ? wall.gold : wood.blackBeamX, 'solid', true);
  for (let x = rx0 + 2; x <= rx1 - 2; x += 3) for (const dz of [-1, 0, 1]) b.put(x, ridgeY + 1, Math.floor(cz) + dz, dz === 0 ? wood.blackBeamZ : wall.gold);
  for (const x of [rx0, rx1])
    for (const side of [-1, 1] as const) {
      const z = Math.floor(cz);
      b.put(x, ridgeY + 1, z + side, stairs('jiuhu_base:lacquer_stairs', side > 0 ? 'south' : 'north'), 'solid', true);
      b.put(x, ridgeY + 2, z + side * 2, stairs('jiuhu_base:lacquer_stairs', side > 0 ? 'south' : 'north'), 'solid', true);
      b.put(x, ridgeY + 3, z + side * 3, wall.gold, 'solid', true);
    }
  // 向拜：两根大柱、山花、注连绳、铃、赛钱箱
  const pz = porchZ - 2;
  for (const x of [-4, 4]) {
    b.put(x, base - 1, pz, 'minecraft:polished_andesite', 'solid', true);
    for (let y = base; y < eave; y++) b.put(x, y, pz, y === base ? wall.gold : wood.redPost, 'solid', true);
    for (let z = z1 + 3; z < pz; z++) b.put(x, eave - 1, z, wood.redBeamZ, 'solid', true);
  }
  for (let x = -5; x <= 5; x++) {
    b.put(x, eave - 1, pz, wood.redBeamX, 'solid', true);
    // 旁边那列的瓦比这列低，白墙只砌到低的那边，不然从坡面上露出来
    const t = Math.min(...[x - 1, x, x + 1].map((u) => topOf(porch, u, pz) ?? eave));
    for (let y = eave; y < t - 1; y++) b.put(x, y, pz, x === 0 ? (y === eave ? wall.gold : wood.redPost) : wall.plaster, 'solid', true);
  }
  for (let x = -3; x <= 3; x++) b.put(x, eave - 2, pz, own('shimenawa', { axis: 'x', part: 'mid' }));
  b.put(0, topOf(porch, 0, porchZ - 1)! - 2, porchZ, wall.gold, 'solid', true);
  const bz = z1 + 1;
  b.put(0, ring - 1, bz, own('suzu', { part: 'bell' }), 'solid', true);
  b.put(0, ring - 2, bz, own('suzu', { part: 'rope' }), 'solid', true);
  b.put(0, ring - 3, bz, own('suzu', { part: 'tail' }), 'solid', true);
  b.put(0, floor + 1, bz, state('youkaishomecoming:donation_box', { facing: 'south' }));
  // 回廊栏杆
  railing(b, [[-5, z1 + 2], [x0 - 2, z1 + 2], [x0 - 2, z0 - 2], [x1 + 2, z0 - 2], [x1 + 2, z1 + 2], [5, z1 + 2]], floor + 1, 4);
  // 殿内：神坛、灯、榻榻米
  b.part = '本殿内';
  b.fill([-4, floor + 1, z0 + 2, 4, floor + 1, z0 + 4], (x, _y, z) => (z === z0 + 4 ? stairs(wood.redStairs, 'north') : Math.abs(x) === 4 ? wood.redPost : wood.black), 'solid');
  b.put(0, floor + 2, z0 + 2, state('touhou_little_maid:maid_beacon', { position: 'down' }));
  for (const x of [-3, 3]) b.put(x, floor + 2, z0 + 2, own('kitsune', { facing: 'south' }));
  for (const x of [-2, 2]) b.put(x, floor + 2, z0 + 3, state('candle', { candles: 3, lit: true, waterlogged: false }));
  for (const x of [-6, 6]) for (const z of [z0 + 4, z1 - 3]) {
    b.put(x, ring - 1, z, state('chain', { axis: 'y' }));
    b.put(x, ring - 2, z, 'mcwlights:red_paper_lamp');
  }
};

// ---------- 三重塔 ----------

const buildPagoda = (b: Builder) => {
  b.part = '三重塔';
  const { x: px, z: pz } = pagoda, ground = level.court;
  b.fill([px - 6, ground + 1, pz - 6, px + 6, ground + 1, pz + 6], (x, y, z) => (Math.max(Math.abs(x - px), Math.abs(z - pz)) === 6 ? 'minecraft:polished_andesite' : masonry(x, y, z)), 'solid');
  for (let x = -1; x <= 1; x++) b.put(px + x, ground + 1, pz + 6, stairs('minecraft:stone_brick_stairs', 'north'), 'solid', true);
  const tiers = [{ half: 4, high: 5, over: 4.2 }, { half: 3, high: 4, over: 4 }, { half: 2, high: 4, over: 3.9 }];
  let y = ground + 2;
  tiers.forEach((t, i) => {
    const h = t.half;
    b.fill([px - h - 1, y - 1, pz - h - 1, px + h + 1, y - 1, pz + h + 1], (x, _y, z) => (i === 0 && Math.max(Math.abs(x - px), Math.abs(z - pz)) <= h ? wood.floor : i === 0 ? '' : wood.red), 'solid', true);
    for (let v = y; v < y + t.high; v++)
      for (let dz = -h; dz <= h; dz++)
        for (let dx = -h; dx <= h; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== h) continue;
          const corner = Math.abs(dx) === h && Math.abs(dz) === h;
          const u = Math.abs(dz) === h ? dx : dz, k = v - y;
          const col = corner || (h >= 3 && Math.abs(u) === (h === 4 ? 2 : 1));
          const lie = Math.abs(dz) === h ? wood.redBeamX : wood.redBeamZ;
          // 四面正中开门
          if (!col && Math.abs(u) <= (h === 4 ? 1 : 0) && k < 3) {
            if (i > 0) b.put(px + dx, v, pz + dz, k === 0 ? wood.black : wall.fine);
            else if (dz !== h) b.put(px + dx, v, pz + dz, k === 2 ? wall.fine : wood.black);
            continue;
          }
          b.put(px + dx, v, pz + dz, col ? (k === 0 ? wall.gold : wood.redPost) : k === t.high - 1 || k === 0 ? lie : wall.plaster);
        }
    if (i > 0) railing(b, [[px - h - 1, pz - h - 1], [px + h + 1, pz - h - 1], [px + h + 1, pz + h + 1], [px - h - 1, pz + h + 1], [px - h - 1, pz - h]], y, 2);
    const eave = y + t.high + 1, half = h + 0.5 + t.over;
    // 斗栱两层挑出
    for (const [o, s] of [[1, y + t.high - 1], [2, y + t.high]] as const)
      for (let u = -h - o; u <= h + o; u++) {
        if ((u + 20) % 2 === 1 && Math.abs(u) !== h + o) continue;
        for (const d of horizontals) {
          const [dx, , dz] = step[d], x = px + (dx ? dx * (h + o) : u), z = pz + (dz ? dz * (h + o) : u);
          if (b.isEmpty(x, s, z)) b.put(x, s, z, stairs(wood.redStairs, opposite[d] as Horizontal, 'top'));
        }
      }
    b.fill([px - h, y + t.high, pz - h, px + h, y + t.high, pz + h], wood.red, 'solid', true);
    const f = pyramid({ cx: px + 0.5, cz: pz + 0.5, halfX: half, halfZ: half, eave, slope: { start: 0.42, curve: i === 2 ? 0.075 : 0.05 }, corner: { lift: 1.5, reach: 5 } });
    layRoof(b, [Math.floor(px - half), Math.floor(pz - half), Math.ceil(px + half), Math.ceil(pz + half)], f, copperRoof, { soffit: (x, z) => Math.max(Math.abs(x - px), Math.abs(z - pz)) > h });
    // 檐角挂铃
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const c = Math.floor(half) - 1, x = px + sx * c, z = pz + sz * c;
      for (let v = eave + 1; v > eave - 3; v--) if (b.isEmpty(x, v, z)) { b.put(x, v, z, state('lantern', { hanging: true })); break; }
    }
    y = i < 2 ? topOf(f, px + tiers[i + 1]!.half + 1, pz)! + 1 : topOf(f, px, pz)!;
  });
  // 相轮
  const spire = [wall.gold, 'minecraft:polished_blackstone_wall', wall.gold, 'minecraft:gold_block', 'minecraft:polished_blackstone_wall', wall.gold];
  spire.forEach((s, i) => b.put(px, y + i, pz, s === 'minecraft:polished_blackstone_wall' ? wood.blackPost : s, 'solid', true));
  for (let i = 0; i < 3; i++) for (const d of horizontals) { const [dx, , dz] = step[d]; b.put(px + dx, y + 1 + i * 2, pz + dz, slab('minecraft:cut_copper_slab', 'bottom')); }
  b.put(px, y + 6, pz, giboshi);
};

// ---------- 千本鸟居 ----------

const buildToriiStairs = (b: Builder) => {
  b.part = '石阶';
  const { x: sx, bottomZ, topZ } = toriiStairs;
  const line: { z: number; y: number }[] = [];
  for (let z = bottomZ; z >= topZ; z--) line.push({ z, y: groundAt(sx, z) });
  for (const { z, y } of line)
    for (let dx = -2; dx <= 2; dx++) {
      const x = sx + dx, up = groundAt(sx, z - 1) > y;
      for (let v = y + 1; v <= y + 5; v++) b.put(x, v, z, '', 'solid', true);
      b.put(x, y, z, Math.abs(dx) === 2 ? masonry(x, y, z) : paving(x, z), 'solid', true);
      if (up && Math.abs(dx) < 2) b.put(x, y + 1, z, stairs('minecraft:stone_brick_stairs', 'north'));
      else if (up) b.put(x, y + 1, z, slab('minecraft:stone_brick_slab', 'bottom'));
    }
  b.part = '千本鸟居';
  let last = 99;
  for (const { z, y } of line) {
    if (last - z < 3 || z > bottomZ - 1) continue;
    last = z;
    torii(b, { x: sx, y: y + 1, z, half: 2, height: 6 });
  }
  torii(b, { x: sx, y: groundAt(sx, bottomZ + 1) + 1, z: bottomZ + 1, half: 3, height: 8, rope: true });
  for (const dx of [-5, 5]) stoneLantern(b, sx + dx, groundAt(sx + dx, bottomZ + 2) + 1, bottomZ + 2);
};

const buildLakeTorii = (b: Builder) => {
  b.part = '湖中大鸟居';
  const { x, z } = lakeTorii;
  // 柱脚插进湖底，四只辅柱（两部鸟居）
  for (const side of [-1, 1] as const)
    for (const dz of [-4, 4]) {
      const px = x + side * 9;
      for (let y = groundAt(px, z + dz) + 1; y <= 8; y++) b.put(px, y, z + dz, y <= 2 ? wood.blackPost : wood.redPost, 'solid', true);
      b.put(px, 9, z + dz, wood.blackPost);
      b.put(px, 10, z + dz, slab(wood.blackSlab, 'bottom'));
      for (let t = Math.min(0, dz); t <= Math.max(0, dz); t++) if (Math.abs(t) > 1) for (const y of [4, 7]) b.put(px, y, z + t, wood.redBeamZ, 'solid', true);
    }
  for (const side of [-1, 1] as const) for (let y = groundAt(x + side * 9, z); y < 1; y++) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) b.put(x + side * 9 + dx, y, z + dz, wood.blackPost, 'solid', true);
  torii(b, { x, y: 0, z, half: 9, height: 19, thick: true });
};

export const buildShrine = (b: Builder) => {
  buildCourt(b);
  buildStage(b);
  buildObelisk(b);
  buildMainHall(b);
  buildPagoda(b);
  buildToriiStairs(b);
  buildLakeTorii(b);
};
