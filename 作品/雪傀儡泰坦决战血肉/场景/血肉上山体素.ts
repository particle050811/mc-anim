// Biomancy 2「血肉上山」真实 1×1×1 体素山体、渐进山谷血肉侵蚀与第四幕雪山活埋体素生成器（纯模块）。
// 严格遵循 Biomancy 2 MoundShape 多峰有机肉岳 + 恶脉爬坡 + 腔体结构（复刻 BV1Cfvne2Ez9 真实暗绛红血肉爬满雪山的震撼视觉），
// 全部方块均为作品附加方块表（方块附加-雪傀儡泰坦决战血肉）中的真实 Biomancy 2 与 Minecraft 1.20.1 方块状态，精确落于真实雪山表面。
import { clamp, mulberry32 } from '@engine/core/数学.ts';
import type { PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { groundGameY, snowBlockCell } from './雪原血肉坐标.ts';

const hash3 = (x: number, y: number, z: number): number => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

const smoothNoise3 = (x: number, y: number, z: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
};

const fbm3 = (x: number, y: number, z: number): number =>
  smoothNoise3(x, y, z) * 0.6 + smoothNoise3(x * 2.1, y * 2.1, z * 2.1) * 0.28 + smoothNoise3(x * 4.3, y * 4.3, z * 4.3) * 0.12;

// Biomancy 2 MoundShape 真实多尖峰峭壁肉岳轮廓（效仿 BV1Cfvne2Ez9 锯齿峥嵘的血肉峰林与陡峭血肉墙，杜绝光滑圆球感！）
type SpireLobe = { cx: number; cy: number; cz: number; rx: number; ry: number; rz: number };
const MOUND_LOBES: readonly SpireLobe[] = [
  // 中央擎天血肉主尖峰（吞没真实 y=152 雪峰并峥嵘拔起至 y=200！）
  { cx: 864, cy: 152, cz: 567, rx: 17, ry: 48, rz: 19 },
  // 面向西谷的陡峭锯齿「活体血肉巨墙」（横向延展 50+ 格、峭壁直立压顶！）
  { cx: 842, cy: 140, cz: 568, rx: 13, ry: 34, rz: 26 },
  // 北翼高耸尖塔血肉峰
  { cx: 854, cy: 148, cz: 540, rx: 12, ry: 42, rz: 13 },
  // 南翼高耸尖塔血肉峰
  { cx: 856, cy: 146, cz: 594, rx: 13, ry: 39, rz: 14 },
  // 西北狰狞肉牙前峰
  { cx: 836, cy: 132, cz: 547, rx: 10, ry: 26, rz: 11 },
  // 西南狰狞肉牙前峰
  { cx: 835, cy: 130, cz: 590, rx: 11, ry: 24, rz: 11 },
  // 东后脊错落巨岩肉峰群
  { cx: 882, cy: 150, cz: 554, rx: 15, ry: 38, rz: 16 },
  { cx: 884, cy: 148, cz: 582, rx: 15, ry: 36, rz: 17 },
];

// 面向西谷（-X 侧）的深邃「本源温床巨腔」：像 BV1Cfvne2Ez9 山腹撕裂肉洞，清晰嵌入 Boss 核心！
const isInsideMawCavity = (gx: number, gy: number, gz: number): boolean => {
  const dx = (gx - 835) / 17;
  const dy = (gy - 163) / 14;
  const dz = (gz - 568) / 12;
  const n = (fbm3(gx * 0.14, gy * 0.14, gz * 0.14) - 0.5) * 0.25;
  return dx * dx + dy * dy + dz * dz + n < 0.92;
};

// 判断点 (gx, gy, gz) 是否属于 Biomancy 2 血肉巨山体内部
const isFleshMountainSolid = (gx: number, gy: number, gz: number, groundY: number): boolean => {
  if (gy < groundY - 1) return false;
  if (isInsideMawCavity(gx, gy, gz)) return false;
  const n = (fbm3(gx * 0.095, gy * 0.08, gz * 0.095) - 0.5) * 0.55;
  for (let i = 0; i < MOUND_LOBES.length; i++) {
    const l = MOUND_LOBES[i]!;
    const dx = (gx - l.cx) / l.rx;
    const dy = (gy - l.cy) / l.ry;
    const dz = (gz - l.cz) / l.rz;
    // 上半部急剧收尖成狰狞血肉尖塔与悬崖棱脊，下半部宽厚攀附真实雪坡
    const taper = dy > 0 ? 1 + dy * 1.15 : 0.72;
    const d2 = dx * dx * taper + dy * dy + dz * dz * taper + n;
    if (d2 < 1.0) return true;
  }
  return false;
};

// 严格按 Biomancy 2 原味色板挑选方块（95% 深暗绛红/肉褐，零塑料荧光绿块！）
const pickBiomancyBlock = (gx: number, gy: number, gz: number, isTopSurface: boolean): string => {
  const h = fbm3(gx * 0.18 + 3.1, gy * 0.2, gz * 0.18 + 7.4);
  const r = hash3(gx * 13, gy * 7, gz * 17);
  // 靠近巨腔边缘用纤维肉块与多孔原初肉块勾勒肌理
  const mawDist = Math.hypot(gx - 841, gy - 165, gz - 568);
  if (mawDist < 17) {
    if (r < 0.35) return 'biomancy:fibrous_flesh';
    if (r < 0.62) return 'biomancy:porous_primal_flesh';
    if (r < 0.68 && isTopSurface) return 'biomancy:primal_orifice[age=2]';
    return 'biomancy:primal_flesh';
  }
  if (h > 0.67) return 'biomancy:porous_primal_flesh';
  if (h > 0.56) return 'biomancy:primal_flesh';
  if (h < 0.28) return 'biomancy:fibrous_flesh';
  if (r < 0.04) return 'biomancy:smooth_primal_flesh';
  if (r < 0.06 && isTopSurface) return 'biomancy:primal_orifice[age=1]';
  return 'biomancy:malignant_flesh';
};

export type BiomancyMountainData = {
  /** 第一幕轻度阶段：蔓延在雪原山谷表层的暗红恶性脉络（x 758..838） */
  valleyVeins: readonly PlacedBlock[];
  /** 第一幕中重度阶段：吞噬雪原山谷的血肉块群与尖刺 */
  valleyFlesh: readonly PlacedBlock[];
  /** 核心巨构：真实 1×1×1 Biomancy 血肉上山表壳（约 1.8~2.5 万块实心表面 + 肉刺 + 恶脉） */
  fleshMountain: readonly PlacedBlock[];
  /** 第四幕终战永冬封埋：包覆整座血肉巨山的 4 层递进真实 1×1×1 雪山积雪厚壳 */
  burialBands: readonly (readonly PlacedBlock[])[];
  /** 每个整数块 (gx,gz) 在 stage1 / stage2 实际生成的最高实心方块游戏 Y，供实体 100% 精准贴地零浮空 */
  stage1Top: ReadonlyMap<string, number>;
  stage2Top: ReadonlyMap<string, number>;
};

let cachedData: BiomancyMountainData | null = null;

/** 生成并缓存整座真实雪山上的 Biomancy 2「血肉上山」体素数据（纯确定性，整场只算一次！） */
export const getBiomancyMountainData = (): BiomancyMountainData => {
  if (cachedData) return cachedData;

  const valleyVeins: PlacedBlock[] = [];
  const valleyFlesh: PlacedBlock[] = [];
  const fleshMountain: PlacedBlock[] = [];
  const occupiedMountain = new Set<string>();
  const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;

  // 1. 构造血肉巨山体（x ∈ [820, 904], z ∈ [524, 610], y ∈ [groundY..198]），仅收集可见外表面壳格，兼顾极高精细度与极快构网！
  const X_MIN = 820;
  const X_MAX = 904;
  const Z_MIN = 524;
  const Z_MAX = 610;
  const Y_MAX = 198;

  const gCache = new Int16Array((X_MAX - X_MIN + 3) * (Z_MAX - Z_MIN + 3));
  const gw = X_MAX - X_MIN + 3;
  const getG = (gx: number, gz: number) => gCache[(gz - Z_MIN + 1) * gw + (gx - X_MIN + 1)]!;
  for (let gz = Z_MIN - 1; gz <= Z_MAX + 1; gz++) {
    for (let gx = X_MIN - 1; gx <= X_MAX + 1; gx++) {
      gCache[(gz - Z_MIN + 1) * gw + (gx - X_MIN + 1)] = Math.floor(groundGameY(gx, gz));
    }
  }

  // 记录每列血肉山体最高点，供第四幕雪山厚雪活埋精确严丝合缝贴合覆盖！
  const mountainTop = new Int16Array((X_MAX - X_MIN + 1) * (Z_MAX - Z_MIN + 1));

  for (let gz = Z_MIN; gz <= Z_MAX; gz++) {
    for (let gx = X_MIN; gx <= X_MAX; gx++) {
      const gy0 = getG(gx, gz);
      let topY = gy0;
      for (let gy = gy0; gy <= Y_MAX; gy++) {
        if (!isFleshMountainSolid(gx, gy, gz, gy0)) continue;
        if (gy > topY) topY = gy;
        // 6 邻域检查：只要至少 1 面暴露在空气中就保留为真实体素外表面（内部实心跳过，保证 0 破洞、极轻面数！）
        const exposedTop = !isFleshMountainSolid(gx, gy + 1, gz, gy0);
        const exposed =
          exposedTop ||
          !isFleshMountainSolid(gx + 1, gy, gz, getG(gx + 1, gz)) ||
          !isFleshMountainSolid(gx - 1, gy, gz, getG(gx - 1, gz)) ||
          !isFleshMountainSolid(gx, gy, gz + 1, getG(gx, gz + 1)) ||
          !isFleshMountainSolid(gx, gy, gz - 1, getG(gx, gz - 1)) ||
          (gy > gy0 && !isFleshMountainSolid(gx, gy - 1, gz, gy0));
        if (!exposed) continue;

        const state = pickBiomancyBlock(gx, gy, gz, exposedTop);
        fleshMountain.push({ state, 位: snowBlockCell(gx, gy, gz), brightness: 0.96 });
        occupiedMountain.add(keyOf(gx, gy, gz));

        // 在外突山脊与巨口边缘点缀真实 Biomancy 血肉尖刺（flesh_spike）与脉络，还原毛骨悚然的生物质感！
        if (exposedTop && gy > gy0 + 4) {
          const sr = hash3(gx * 29, gy * 11, gz * 31);
          if (sr < 0.045) {
            const sp = sr < 0.015 ? 3 : sr < 0.03 ? 2 : 1;
            const kAbove = keyOf(gx, gy + 1, gz);
            if (!occupiedMountain.has(kAbove)) {
              fleshMountain.push({ state: `biomancy:flesh_spike[facing=up,spikes=${sp}]`, 位: snowBlockCell(gx, gy + 1, gz), brightness: 0.95 });
              occupiedMountain.add(kAbove);
            }
          } else if (sr > 0.91 && sr < 0.96) {
            const kAbove = keyOf(gx, gy + 1, gz);
            if (!occupiedMountain.has(kAbove)) {
              fleshMountain.push({
                state: 'biomancy:malignant_flesh_veins[down=true,east=false,north=false,south=false,up=false,west=false]',
                位: snowBlockCell(gx, gy + 1, gz),
                brightness: 0.92,
              });
              occupiedMountain.add(kAbove);
            }
          }
        }
      }
      mountainTop[(gz - Z_MIN) * (X_MAX - X_MIN + 1) + (gx - X_MIN)] = topY;
    }
  }

  // 2. 山谷渐进血肉侵蚀层（从真实雪峰山脚 x=825 向西蔓延至 x=756，保留 784,594 吞果净土一小片白雪不被盖死！）
  const usedValley = new Set<string>();
  const stage1Top = new Map<string, number>();
  const stage2Top = new Map<string, number>();
  const recordTop = (map: Map<string, number>, gx: number, gz: number, gy: number) => {
    const k = `${gx},${gz}`;
    const prev = map.get(k);
    if (prev === undefined || gy > prev) map.set(k, gy);
  };
  const rng = mulberry32(884422);
  for (let gz = 518; gz <= 618; gz++) {
    for (let gx = 756; gx <= 834; gx++) {
      // 给第二幕山脚断崖净土 (784, 594) 半径 4.2 格留出最后一块纯白雪地长怡人花和阴郁果！
      if (Math.hypot(gx - 784, gz - 594) < 4.2) continue;

      const gy = Math.floor(groundGameY(gx, gz));
      if (occupiedMountain.has(keyOf(gx, gy, gz)) || occupiedMountain.has(keyOf(gx, gy + 1, gz))) continue;

      const distFromMountain = Math.hypot((gx - 842) * 0.95, (gz - 570) * 1.15);
      const web = fbm3(gx * 0.14, 0.5, gz * 0.14);
      const tendril = Math.abs(Math.sin(gx * 0.16 + Math.cos(gz * 0.15) * 2.2));
      const corruptScore = clamp(1.38 - distFromMountain / 62 + (web - 0.5) * 0.55 - tendril * 0.18, 0, 1.5);
      // Drop 1 红眼尸墙与血肉大军高台区（x 810..823, z 565..581）建三层实心宽台并向下实心封裙，彻底杜绝雪缝与生物悬脚！
      const inDrop1Stage = gx >= 810 && gx <= 823 && gz >= 565 && gz <= 581;

      if (inDrop1Stage) {
        const tierTop =
          gx <= 815
            ? gy + 1
            : gx <= 817
              ? Math.max(gy + 1, 130)
              : gx <= 819
                ? Math.max(gy + 1, 132)
                : gx <= 822
                  ? Math.max(gy + 1, 134)
                  : Math.max(gy + 1, 135);
        const skirtBot = Math.min(gy, tierTop - 2);
        for (let fy = skirtBot; fy <= tierTop; fy++) {
          const k = keyOf(gx, fy, gz);
          if (!usedValley.has(k)) {
            usedValley.add(k);
            const state = rng() < 0.6 ? 'biomancy:malignant_flesh' : rng() < 0.85 ? 'biomancy:primal_flesh' : 'biomancy:porous_primal_flesh';
            valleyFlesh.push({ state, 位: snowBlockCell(gx, fy, gz), brightness: 0.94 });
          }
        }
        recordTop(stage2Top, gx, gz, tierTop);
      } else if (corruptScore > 0.68) {
        // 重度区：紧贴真实地表铺设 2 格实心封裙暗红血肉壳（消除斜坡底缘露白雪缝！）
        for (let fy = gy; fy <= gy + 1; fy++) {
          const k = keyOf(gx, fy, gz);
          if (!usedValley.has(k)) {
            usedValley.add(k);
            const state = rng() < 0.6 ? 'biomancy:malignant_flesh' : rng() < 0.85 ? 'biomancy:primal_flesh' : 'biomancy:porous_primal_flesh';
            valleyFlesh.push({ state, 位: snowBlockCell(gx, fy, gz), brightness: 0.94 });
          }
        }
        recordTop(stage2Top, gx, gz, gy + 1);
        if (rng() < 0.035) {
          const k2 = keyOf(gx, gy + 2, gz);
          if (!usedValley.has(k2)) {
            usedValley.add(k2);
            valleyFlesh.push({ state: `biomancy:flesh_spike[facing=up,spikes=${rng() < 0.5 ? 1 : 2}]`, 位: snowBlockCell(gx, gy + 2, gz), brightness: 0.92 });
          }
        }
      } else if (corruptScore > 0.32) {
        // 给第一幕景 2 机位脚下与右侧动物立足点留出视野净空，避免镜头贴脸被 1 格高实心血肉块挡住鸡猪群
        if (Math.hypot(gx - 796.8, gz - 540.6) < 5.2) continue;
        // 轻中度区：用实心紧贴缓坡的暗红血肉脉络块取代悬空薄片（彻底杜绝陡坡悬浮黑方块与草叶深度描边闪烁！）
        const n1 = Math.floor(groundGameY(gx + 1, gz));
        const n2 = Math.floor(groundGameY(gx - 1, gz));
        const n3 = Math.floor(groundGameY(gx, gz + 1));
        const n4 = Math.floor(groundGameY(gx, gz - 1));
        const maxSlope = Math.max(Math.abs(n1 - gy), Math.abs(n2 - gy), Math.abs(n3 - gy), Math.abs(n4 - gy));
        const isVeinRibbon = tendril < 0.38 || corruptScore > 0.54;
        if (maxSlope <= 1 && isVeinRibbon) {
          const k = keyOf(gx, gy + 1, gz);
          if (!usedValley.has(k)) {
            usedValley.add(k);
            const state = rng() < 0.55 ? 'biomancy:fibrous_flesh' : 'biomancy:malignant_flesh';
            valleyVeins.push({
              state,
              位: snowBlockCell(gx, gy + 1, gz),
              brightness: 0.94,
            });
            recordTop(stage1Top, gx, gz, gy + 1);
            recordTop(stage2Top, gx, gz, gy + 1);
          }
        }
      }
    }
  }

  // 3. 第四幕终战永冬封山：4 层递进真实 1×1×1 洁白巍峨积雪厚山壳，把整座血肉巨山彻底活埋盖成雄伟雪山（顶高 y=204 = 场景 Z=140）！
  const burialBands: PlacedBlock[][] = [[], [], [], []];
  const burialSeen = new Set<string>();
  for (let gz = Z_MIN - 14; gz <= Z_MAX + 14; gz++) {
    for (let gx = X_MIN - 26; gx <= X_MAX + 10; gx++) {
      const distPeak = Math.hypot((gx - 858) / 62, (gz - 568) / 56);
      if (distPeak > 1.04) continue;
      const baseG = Math.floor(groundGameY(gx, gz));
      const inM = gx >= X_MIN && gx <= X_MAX && gz >= Z_MIN && gz <= Z_MAX;
      const mTop = inM ? mountainTop[(gz - Z_MIN) * (X_MAX - X_MIN + 1) + (gx - X_MIN)]! : baseG;
      // 巍峨金字塔式雪峰棱脊轮廓（高差雄浑、92% 纯白积雪配少量晶莹浮冰岩脉，绝不露血肉斑块！）
      const ridgeNoise = (fbm3(gx * 0.065, 1.3, gz * 0.065) - 0.5) * 14;
      const snowPeak = 122 + Math.pow(Math.max(0, 1 - distPeak), 1.48) * 82 + ridgeNoise;
      const targetTop = Math.floor(Math.max(mTop + (distPeak < 0.88 ? 8 : 3), snowPeak));
      if (targetTop <= baseG + 1) continue;

      const skirtMin = Math.max(baseG + 1, targetTop - 10);
      for (let gy = skirtMin; gy <= targetTop; gy++) {
        const k = keyOf(gx, gy, gz);
        if (burialSeen.has(k)) continue;
        burialSeen.add(k);
        const frac = clamp((gy - 114) / 90, 0, 0.999);
        const band = Math.min(3, Math.floor(frac * 4));
        const veinIce = fbm3(gx * 0.14 + 5, gy * 0.14, gz * 0.14) > 0.72;
        const state =
          gy === targetTop
            ? veinIce
              ? 'minecraft:packed_ice'
              : 'minecraft:snow_block'
            : veinIce
              ? 'minecraft:packed_ice'
              : 'minecraft:snow_block';
        burialBands[band]!.push({ state, 位: snowBlockCell(gx, gy, gz), brightness: 1.0 });
      }
    }
  }

  cachedData = { valleyVeins, valleyFlesh, fleshMountain, burialBands, stage1Top, stage2Top };
  return cachedData;
};

/**
 * 精确查询任意场景水平坐标 (sx, sy) 在指定血肉侵蚀阶段下的「实际整数体素顶面」场景 Z（零浮空、零陷地！）。
 * 规则与 blockToSceneCell 完全一致：gx = floor(sx), gz = floor(-sy), 顶面 Z = topGy - 64 + 1。
 */
export const exactGroundPos = (
  sx: number,
  sy: number,
  corruptionStage: 0 | 1 | 2 | 3,
  dz = 0,
): [number, number, number] => {
  const gx = Math.floor(sx);
  const gz = Math.floor(-sy);
  const baseGy = Math.floor(groundGameY(gx, gz));
  const data = getBiomancyMountainData();
  const key = `${gx},${gz}`;
  const topGy =
    corruptionStage >= 2
      ? (data.stage2Top.get(key) ?? baseGy)
      : corruptionStage === 1
        ? (data.stage1Top.get(key) ?? baseGy)
        : baseGy;
  // 游戏原点 oy = 64，方块 [topGy, topGy + 1) 的顶面精确位于 topGy - 64 + 1
  return [sx, sy, topGy - 64 + 1 + dz];
};
