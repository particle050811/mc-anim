// 结算那场的红叶 `RedLeaves`：砖缝和台阶根积着的，空中慢慢飘的几十片，她转身时脚边带起的几片。
// 叶形三种：原版落叶粒子那张通用的，另有枫叶、银杏照 9×9 像素画（原版没有）。每片走哪条路由种子定，画面只看时间。
// 空中的不挡在镜头和脸之间，也不贴到镜头跟前；脚边带起的从裙摆外头起，只往外跑，不高过小腿，不往裙底里飘。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { mod, mulberry32, pick, rad, smoothstep, type Rng } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import leafPng from 'asset:贴图/粒子/落叶/leaf_0';
import { level } from '../../地点/基地/布局.ts';
import { fractal, isSturdy } from '../../地点/基地/搭建.ts';
import { baseData } from '../../地点/基地/场景.tsx';

const ground = level.court + 1;

// ── 叶形和颜色 ──
/** # 叶肉，+ 叶脉和叶柄 */
const maple = ['....#....', '.#.###.#.', '.###+###.', '..##+##..', '####+####', '.###+###.', '...#+#...', '....+....', '....+....'];
const ginkgo = ['..##.##..', '.###.###.', '####.####', '####+####', '.###+###.', '..##+##..', '...#+#...', '....+....', '....+....'];
const cell = 10, kinds = 3;
const strip = () => {
  const px = new Uint8Array(cell * kinds * cell * 4), vanilla = png(leafPng);
  const dot = (kind: number, x: number, y: number, v: number) => px.set([v, v, v, 255], ((cell - 1 - y) * cell * kinds + kind * cell + x) * 4);
  // 原版那张 5×5，一个像素占两格见方；是拿来染色的灰度，最亮只到 132，拉满
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const o = ((y >> 1) * vanilla.w + (x >> 1)) * 4; if (vanilla.px[o + 3]! > 128) dot(0, x, y, Math.min(255, vanilla.px[o]! * 1.93)); }
  [maple, ginkgo].forEach((rows, k) => rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') dot(k + 1, x, y, c === '#' ? 255 : 200); })));
  const tex = new THREE.DataTexture(px, cell * kinds, cell, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
};
const colors = [['#e07a2c', '#c9582a', '#b8702e'], ['#d8301c', '#c0241a', '#e2502a', '#a51d1c'], ['#f2bd3c', '#e6a42c', '#d9b04a']] as const;
/** 哪种叶子、什么颜色：枫叶最多 */
const look = (rand: Rng) => { const r = rand(), kind = r < 0.56 ? 1 : r < 0.8 ? 0 : 2; return { kind, color: pick(rand, colors[kind]!) }; };

/** 透光：叶子薄，背着太阳也不发黑 */
const material = () => {
  const m = new THREE.MeshStandardMaterial({ map: strip(), roughness: 0.8, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => '红叶';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;').replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv = vec2( ( kind + 0.002 + 0.996 * uv.x ) / ${kinds}.0, uv.y );`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  return m;
};
type Leaf = { at: V3; /** 朝哪、往哪边翘多少 */ yaw: number; tilt: number; size: number };
const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'ZXY'), spot = new THREE.Vector3(), scale = new THREE.Vector3();
const put = (mesh: THREE.InstancedMesh, i: number, { at, yaw, tilt, size }: Leaf) => {
  // 翘起来的那头别扎进地里
  spot.set(at[0], at[1], at[2] + Math.abs(Math.sin(tilt)) * size * 0.42);
  mesh.setMatrixAt(i, matrix.compose(spot, turn.setFromEuler(euler.set(tilt, 0, yaw)), scale.setScalar(size)));
};
const batch = (name: string, looks: readonly { kind: number; color: string }[], m: THREE.Material) => {
  const g = new THREE.PlaneGeometry(1, 1), mesh = new THREE.InstancedMesh(g, m, looks.length), c = new THREE.Color();
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(Float32Array.from(looks, (l) => l.kind), 1));
  looks.forEach((l, i) => mesh.setColorAt(i, c.set(l.color)));
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};

// ── 地上的 ──
const full = (x: number, y: number, z: number) => { const s = baseData().grid.get(x, y, z); return s !== '' && isSturdy(s); };
const skullAt = (x: number, y: number, z: number) => baseData().grid.get(x, y, z).includes('tall_skull');
/** 掉到这一点会落在多高：碑座是一级一级的，头骨顶上也接得住 */
const restAt = (x: number, y: number) => {
  const cx = Math.floor(x), cz = Math.floor(-y);
  let h = ground;
  while (h < ground + 6 && full(cx, h, cz)) h++;
  return skullAt(cx, h, cz) && Math.abs(x - cx - 0.5) < 0.25 && Math.abs(-y - cz - 0.5) < 0.25 ? h + 0.625 : h;
};
/** 不放叶子的地方：她脚下、床底下、埋着的那张脸跟前 */
const kept = (x: number, y: number, fox: V3, buried: V3) => Math.hypot(x - fox[0], y - fox[1]) < 0.42 || (x < fox[0] - 1.2 && x > fox[0] - 4.2 && Math.abs(y - buried[1] + 1.55) < 0.62) || (Math.abs(x - buried[0]) < 0.5 && y > buried[1] - 1.7 && y < buried[1] + 0.4);
const scatter = (fox: V3, buried: V3) => {
  const rand = mulberry32(8111), out: Leaf[] = [];
  const drop = (x: number, z: number, h: number) => { if (!kept(x, -z, fox, buried)) out.push({ at: [x, -z, h + 0.006 + 0.022 * rand()], yaw: rand() * 6.28, tilt: (rand() - 0.5) * 0.5 * rand(), size: 0.15 + 0.09 * rand() }); };
  for (let z = -13; z <= 8; z++)
    for (let x = -11; x <= 11; x++)
      for (let y = ground - 1; y <= ground + 3; y++) {
        const above = baseData().grid.get(x, y + 1, z), skull = above.includes('tall_skull');
        if (!full(x, y, z) || (above !== '' && !skull)) continue;
        const heap = smoothstep(-0.35, 0.5, fractal(x, z, 5, 417)), h = y + 1;
        // 空地上零星几片，多半卡在砖缝里
        for (let i = Math.floor(0.15 + 1.1 * heap + rand()); i > 0; i--) {
          const seam = rand() < 0.62, side = rand() < 0.5, near = (rand() - 0.5) * 0.12;
          let px = seam && side ? Math.round(rand()) + near : rand(), pz = seam && !side ? Math.round(rand()) + near : rand();
          if (skull && Math.abs(px - 0.5) < 0.32 && Math.abs(pz - 0.5) < 0.32) [px, pz] = [px, 0.86 + 0.1 * rand()];
          drop(x + px, z + pz, h);
        }
        // 风从西边来：东边、北边有一级台阶的，贴着根积一溜
        for (const [dx, dz, many] of [[1, 0, 2.6], [0, -1, 2.4], [0, 1, 1], [-1, 0, 0.7]] as const) {
          if (!full(x + dx, y + 1, z + dz)) continue;
          for (let i = Math.floor(many * (0.35 + heap) + rand()); i > 0; i--) { const off = 0.5 - 0.06 - 0.3 * rand() ** 2, along = rand() - 0.5; drop(x + 0.5 + dx * off + (dx ? 0 : along), z + 0.5 + dz * off + (dz ? 0 : along), h); }
        }
        if (skull && rand() < 0.1) out.push({ at: [x + 0.36 + 0.28 * rand(), -(z + 0.36 + 0.28 * rand()), h + 0.632], yaw: rand() * 6.28, tilt: 0.06, size: 0.17 });
      }
  return out;
};

// ── 空中的 ──
const adriftCount = 60, high = 5.4;
/** 一片从哪飘、落到哪一级、多快 */
type Fall = { x: number; y: number; rest: number; speed: number; phase: number; r: readonly [number, number, number]; size: number };
const wind: readonly [number, number] = [0.42, 0.08];
const falls = (fox: V3): Fall[] => {
  const rand = mulberry32(4177);
  return Array.from({ length: adriftCount }, () => {
    // 多半在她身后；飘在她前头的让开正中
    const front = rand() < 0.26, speed = 0.42 + 0.34 * rand(), way = (high / speed) * wind[0], mid = fox[0] - way * 0.5;
    const x = mid + (front ? (rand() < 0.5 ? -1 : 1) * (1.7 + 2.6 * rand()) : (rand() - 0.5) * 17), y = fox[1] + (front ? -2.6 * rand() : 0.7 + 8 * rand());
    let rest: number = ground;
    for (let i = 0; i < 3; i++) { const s = (ground + high - rest) / speed; rest = restAt(x + wind[0] * s, y + wind[1] * s); }
    return { x, y, rest, speed, phase: rand(), r: [rand(), rand(), rand()], size: 0.16 + 0.08 * rand() };
  });
};
const fallAt = ({ x, y, rest, speed, phase, r, size }: Fall, t: number): Leaf => {
  const fly = (ground + high - rest) / speed, lie = 1.8, u = mod(t + phase * (fly + lie), fly + lie), s = Math.min(u, fly), landed = smoothstep(0, 0.3, u - fly), air = 1 - landed, sway = smoothstep(0, 0.8, fly - s);
  return {
    at: [x + wind[0] * s + 0.34 * sway * Math.sin(s * 1.5 + r[0] * 6.28), y + wind[1] * s + 0.26 * sway * Math.sin(s * 1.2 + r[1] * 6.28), Math.max(rest + 0.012, ground + high - speed * s + 0.09 * sway * Math.sin(s * 3 + r[0] * 6.28))],
    yaw: r[2] * 6.28 + s * (r[1] < 0.5 ? 1.3 : -1.1),
    tilt: 0.08 + air * (0.75 + 0.75 * Math.sin(s * 2.4 + r[2] * 6.28)),
    size: size * smoothstep(0, 0.5, u) * (1 - smoothstep(fly + lie - 0.6, fly + lie, u)),
  };
};
/** 挡在镜头和脸之间的、贴着镜头的收小到没有 */
const clearOf = (p: V3, eye: V3, faces: readonly V3[]) => {
  const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]] as const, near = Math.hypot(...d) || 1e-6;
  let k = smoothstep(1.7, 2.3, near);
  for (const f of faces) {
    const e = [f[0] - eye[0], f[1] - eye[1], f[2] - eye[2]] as const, far = Math.hypot(...e);
    if (near > far + 0.35) continue;
    k *= smoothstep(0.42 / far, 0.62 / far, Math.acos(Math.min(1, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (near * far))));
  }
  return k;
};

// ── 脚边带起的 ──
/** 舞的第几秒转身：几片、跟着转多少度（逆时针为正）。11.45 那次是整整转一圈 */
const stirs = [{ at: 3.3, n: 4, spin: 30 }, { at: 5.15, n: 4, spin: -30 }, { at: 7.33, n: 5, spin: -60 }, { at: 8.25, n: 5, spin: 60 }, { at: 9.25, n: 5, spin: -60 }, { at: 10.15, n: 5, spin: 60 }, { at: 11.42, n: 14, spin: -200 }] as const;
type Stir = { from: number; spin: number; a: number; r0: number; far: number; high: number; sec: number; yaw: number; size: number };
const stirred = (): Stir[] => {
  const rand = mulberry32(977);
  return stirs.flatMap((s) => Array.from({ length: s.n }, () => ({ from: s.at + 0.14 * rand(), spin: rad(s.spin) * (0.6 + 0.6 * rand()), a: rand() * 6.28, r0: 0.52 + 0.34 * rand(), far: 0.45 + 0.75 * rand(), high: 0.09 + 0.17 * rand(), sec: 0.5 + 0.4 * rand(), yaw: rand() * 6.28, size: 0.15 + 0.07 * rand() })));
};
const stirAt = (s: Stir, dance: number, fox: V3): Leaf => {
  const u = Math.max(0, dance - s.from), k = 1 - Math.exp(-2.8 * u), a = s.a + s.spin * k, r = s.r0 + s.far * k, hop = Math.min(1, u / s.sec), up = 4 * s.high * hop * (1 - hop);
  return { at: [fox[0] + Math.cos(a) * r, fox[1] + Math.sin(a) * r, ground + 0.014 + up], yaw: s.yaw + s.spin * k * 1.6, tilt: 0.1 + up * 6 * Math.sin(u * 9 + s.yaw), size: s.size };
};

export const RedLeaves: React.FC<{ t: number; rig: Cam; /** 跳舞的她站在哪、埋着的那位的头在哪 */ fox: V3; buried: V3; danceAt: number }> = ({ t, rig, fox, buried, danceAt }) => {
  const { still, moving, falling, kicked } = useMemo(() => {
    const rand = mulberry32(55), m = material(), lying = scatter(fox, buried), still = batch('红叶-地上', lying.map(() => look(rand)), m), falling = falls(fox), kicked = stirred();
    lying.forEach((l, i) => put(still, i, l));
    return { still, falling, kicked, moving: batch('红叶-动的', Array.from({ length: falling.length + kicked.length }, () => look(rand)), m) };
  }, []);
  const faces: V3[] = [[fox[0], fox[1], ground + 1.45], [buried[0], buried[1], ground + 0.35]];
  falling.forEach((f, i) => { const leaf = fallAt(f, t); put(moving, i, { ...leaf, size: leaf.size * clearOf(leaf.at, rig.pos, faces) }); });
  kicked.forEach((s, i) => put(moving, falling.length + i, stirAt(s, t - danceAt, fox)));
  moving.instanceMatrix.needsUpdate = true;
  return <><primitive object={still} /><primitive object={moving} /></>;
};
