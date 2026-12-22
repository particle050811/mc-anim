// 基地网格以外的远景：四周的山林接着往外长，南边一片湖，湖对岸又起山，西南远处一座戴雪的山。镜头朝哪边都不会看到空白的天边。
// 大格子的高度场：挨着基地的 2 米一格，往外 4 米、8 米；林子按一棵棵树鼓包、一棵一个颜色，颜色取树、草、石头的平均色，着色器里再按一米一格加点深浅，看着是一格格方块。只画不走近，不进方块网格。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import * as THREE from 'three';
import { selfLight } from '@engine/light/光照配比.ts';
import { bounds } from './布局.ts';
import { fractal, hash, noise } from './搭建.ts';
import { natural } from './地形.ts';

type Rgb = readonly [number, number, number];
const colors = { maple: [132, 44, 28], orange: [158, 84, 36], gold: [168, 134, 62], pine: [46, 66, 42], grass: [90, 104, 50], rock: [118, 119, 122], dark: [74, 78, 88], snow: [236, 240, 248], shore: [128, 124, 118] } satisfies Record<string, Rgb>;

const [bx0, , bz0] = bounds.min, [bx1, , bz1] = bounds.max;
const outside = (x: number, z: number) => Math.hypot(Math.max(bx0 - x, 0, x - bx1), Math.max(bz0 - z, 0, z - bz1));
/** 山的起伏：两层脊线 */
const ridges = (x: number, z: number) => 95 * (1 - Math.abs(noise(x, z, 210, 301))) ** 2 + 42 * (1 - Math.abs(noise(x, z, 88, 302))) ** 2 + 12 * fractal(x, z, 34, 303);
/** 西南远处的雪山：山脚缓、越往上越陡，顶上平一小块 */
const peak = { x: -210, z: 1160, height: 640, reach: 235 } as const;
const cone = (x: number, z: number) => {
  // 山坡上一道道沟：绕着山顶的方向取噪声
  const a = Math.atan2(z - peak.z, x - peak.x), gully = noise(Math.cos(a) * 60 + 200, Math.sin(a) * 60, 9, 311);
  const r = Math.hypot(x - peak.x, z - peak.z) * (1 + 0.07 * gully);
  return peak.height * Math.min(0.86, Math.exp(-r / peak.reach)) - 26 + 7 * noise(x, z, 46, 312) * smoothstep(60, 240, r);
};

/** 远景的地面高 */
export const farGround = (x: number, z: number) => {
  const d = outside(x, z);
  // 湖的边：北岸接着基地的岸线往两边弯，南岸在四百多米外
  const north = z - 26 - 46 * smoothstep(150, 420, Math.abs(x)) * noise(x, 5, 190, 321);
  const south = 455 + 60 * noise(x, 9, 230, 322) - z, side = 470 + 60 * noise(z, 7, 160, 323) - Math.abs(x);
  const lake = Math.min(north, south, side);
  const land = natural(x, Math.min(z, 20));
  const shore = -lake;
  if (shore <= 0) return Math.max(-9, 1.2 + shore * 0.35);
  const near = 1.2 + Math.min(shore, 60) * 0.12;
  const rise = smoothstep(20, 260, shore) * smoothstep(0, 220, d) * ridges(x, z);
  const base = z < 26 ? lerp(land, Math.max(land, 24), smoothstep(0, 60, d)) * smoothstep(-8, 26, shore) + near * (1 - smoothstep(-8, 26, shore)) : near + smoothstep(10, 120, shore) * 16;
  return Math.max(base + rise, z > 455 ? cone(x, z) : -9);
};

type Tree = { crown: number; color: Rgb };
/** 这一点上最近的那棵树：树冠鼓多高、什么颜色；树缝里是 null */
const treeAt = (x: number, z: number): Tree | null => {
  const pitch = 7, gx = Math.floor(x / pitch), gz = Math.floor(z / pitch);
  let best: Tree | null = null, top = 0;
  for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const r = hash(i, 3, j, 351);
    if (r > 0.86) continue;
    const cx = (i + 0.2 + 0.6 * hash(i, 4, j, 351)) * pitch, cz = (j + 0.2 + 0.6 * hash(i, 5, j, 351)) * pitch, size = 3.2 + 1.9 * hash(i, 6, j, 351);
    const d = Math.hypot(x - cx, z - cz) / size;
    if (d >= 1) continue;
    const kind = hash(i, 7, j, 351) + 0.2 * noise(cx, cz, 26, 332), tall = kind > 0.62 ? 8 : 6;
    const crown = tall + 3 * hash(i, 8, j, 351) - 4.5 * d * d;
    if (crown <= top) continue;
    top = crown;
    best = { crown, color: kind < 0.3 ? colors.maple : kind < 0.52 ? colors.orange : kind < 0.64 ? colors.gold : colors.pine };
  }
  return best;
};
const surface = (x: number, z: number, h: number, steep: number, tree: Tree | null): Rgb => {
  const r = hash(x, 1, z, 331), n = noise(x, z, 26, 332);
  // 雪线跟着沟走：沟里的雪挂得低
  if (h > 255 + 95 * noise(Math.atan2(z - peak.z, x - peak.x) * 40, 0, 5, 333)) return colors.snow;
  if (h > 150 + 26 * n) return steep > 10 || r < 0.5 ? colors.dark : colors.rock;
  if (h < 3) return colors.shore;
  return tree ? tree.color : steep > 9 && r < 0.7 ? colors.rock : colors.grass;
};

/** 一圈一圈铺：[范围, 每格多大]，里圈占掉的不重复铺 */
const rings: readonly (readonly [number, number, number, number, number])[] = [
  [bx0, bz0, bx1, bz1, 0],
  [bx0 - 64, bz0 - 64, bx1 + 64, bz1 + 66, 2],
  [bx0 - 192, bz0 - 192, bx1 + 192, bz1 + 194, 4],
  [bx0 - 1408, bz0 - 1168, bx1 + 1408, bz1 + 1602, 8],
];

export const buildHills = () => {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
  const srgb = new THREE.Color();
  const quad = (p: readonly number[], n: Rgb, c: Rgb, shade: number) => {
    const i = pos.length / 3;
    pos.push(...p);
    srgb.setRGB((c[0] / 255) * shade, (c[1] / 255) * shade, (c[2] / 255) * shade, THREE.SRGBColorSpace);
    for (let k = 0; k < 4; k++) {
      nor.push(...n);
      col.push(srgb.r, srgb.g, srgb.b);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let r = 1; r < rings.length; r++) {
    const [ax, az, ex, ez, s] = rings[r]!, [ix0, iz0, ix1, iz1] = rings[r - 1]!;
    const nx = Math.round((ex - ax) / s), nz = Math.round((ez - az) / s);
    const heights = new Float32Array((nx + 2) * (nz + 2)), trees: (Tree | null)[] = [];
    const at = (i: number, j: number) => heights[(j + 1) * (nx + 2) + i + 1]!;
    for (let j = -1; j <= nz; j++) for (let i = -1; i <= nx; i++) {
      const x = ax + (i + 0.5) * s, z = az + (j + 0.5) * s, h = farGround(x, z);
      // 岸边和高处的石头、雪地没有树
      const tree = h > 3 && h < 165 + 20 * noise(x, z, 60, 334) ? treeAt(x, z) : null;
      trees.push(tree);
      heights[(j + 1) * (nx + 2) + i + 1] = Math.round(h + (tree?.crown ?? 0));
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = ax + i * s, z = az + j * s, h = at(i, j);
      if (x >= ix0 && x + s <= ix1 && z >= iz0 && z + s <= iz1) continue;
      const near = [at(i + 1, j), at(i - 1, j), at(i, j - 1), at(i, j + 1)] as const;
      if (h < -4 && near.every((v) => v < -4)) continue;
      const c = surface(x + s / 2, z + s / 2, h, Math.max(...near.map((v) => Math.abs(v - h))) * (4 / s), trees[(j + 1) * (nx + 2) + i + 1]!);
      const y0 = -z - s, y1 = -z;
      quad([x, y0, h, x + s, y0, h, x + s, y1, h, x, y1, h], [0, 0, 1], c, 1);
      // 侧面只画朝基地看得见的高差；圈和圈接缝处往下垫几格
      const inner = (cx: number, cz: number) => cx > ix0 && cx < ix1 && cz > iz0 && cz < iz1;
      const edge = [i === nx - 1 || inner(x + 1.5 * s, z + s / 2), i === 0 || inner(x - s / 2, z + s / 2), j === 0 || inner(x + s / 2, z - s / 2), j === nz - 1 || inner(x + s / 2, z + 1.5 * s)];
      near.forEach((v, k) => {
        const low = edge[k] ? Math.min(v, h) - 12 : v;
        if (low >= h) return;
        const side = [[x + s, y0, x + s, y1], [x, y1, x, y0], [x + s, y1, x, y1], [x, y0, x + s, y0]][k]!, n = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]] as const)[k]!;
        quad([side[0]!, side[1]!, low, side[2]!, side[3]!, low, side[2]!, side[3]!, h, side[0]!, side[1]!, h], n, c, 0.86);
      });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
};

/** 空气的颜色（线性）和多远淡到六成 */
export const hillHaze = { value: new THREE.Vector4(0.36, 0.5, 0.7, 2600) };
export const hillMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { selfLight, haze: hillHaze });
    s.vertexShader = 'varying vec3 vAt;\nvarying vec3 vFace;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAt = transformed; vFace = objectNormal;');
    s.fragmentShader =
      'varying vec3 vAt;\nvarying vec3 vFace;\nuniform float selfLight;\nuniform vec4 haze;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
  // 一米一格的深浅，远到一格不足两个像素就收掉，免得闪
  vec3 cell = floor( vAt - vFace * 0.01 );
  vec3 q = fract( cell * 0.1031 ); q += dot( q, q.yzx + 33.33 );
  float speck = fract( ( q.x + q.y ) * q.z ), far = 1.0 - smoothstep( 0.25, 0.6, length( fwidth( vAt ) ) );
  diffuseColor.rgb *= mix( 0.9, 0.62 + 0.62 * speck, far );`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * selfLight;')
        // 远处的空气发蓝：离得越远越往天边的颜色去
        .replace('#include <opaque_fragment>', 'outgoingLight = mix( outgoingLight, haze.rgb, 1.0 - exp( - length( vViewPosition ) / haze.w ) );\n#include <opaque_fragment>');
  };
  return m;
};
