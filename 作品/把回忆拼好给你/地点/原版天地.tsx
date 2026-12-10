// 原版 1.20.1 透视天地共用底层（场/2-新世界/世界.tsx 与 场/2-祭坛/天地.tsx 共用）：
// - 地形柱形雾：在材质颜色编码（sRGB）之后按到相机的水平距离 smoothstep 混雾色，平涂的明暗在雾前算好；
// - 地形网格：由方块列表按 实心 / 镂空 拼成 BufferGeometry 并挂柱形雾材质；
// - 透视天幕：2D 画布按像素格（默认 6 成片像素）逐格算仰角，照原版天幕球形雾 smoothstep(0, 渲染距离) 混色，支持叠加回调（如星星）。
import * as THREE from 'three';
import { lerpV } from '@engine/core/数学.ts';
import { assembleBuffers, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { makeRigCamera, type PerspectiveRigParams } from '@engine/三渲二/机位.tsx';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';

export type RgbColor = [number, number, number];
export type TerrainMatKind = '实心' | '镂空';

export const hexToRgb = (hex: string): RgbColor => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RgbColor;

export type VanillaFogUniforms = {
  mcFogStart: { value: number };
  mcFogEnd: { value: number };
  mcFogColor: { value: THREE.Vector3 };
};

/** 建一套原版柱形雾材质工厂：颜色编码（sRGB）之后按水平距离 smoothstep 混进雾色 */
export const createVanillaTerrainFog = (opts: { start: number; end: number; initialColorHex: string; cacheKey: string }) => {
  const fogUniforms: VanillaFogUniforms = {
    mcFogStart: { value: opts.start },
    mcFogEnd: { value: opts.end },
    mcFogColor: { value: new THREE.Vector3(...hexToRgb(opts.initialColorHex)) },
  };
  const applyFog = (m: THREE.Material) => {
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, fogUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMcFogW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMcFogW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMcFogW;\nuniform float mcFogStart;\nuniform float mcFogEnd;\nuniform vec3 mcFogColor;')
        .replace(
          '#include <colorspace_fragment>',
          [
            '#include <colorspace_fragment>',
            'float mcFogD = length( vMcFogW.xz - cameraPosition.xz );',
            'float mcFogV = mcFogD <= mcFogStart ? 0.0 : ( mcFogD < mcFogEnd ? smoothstep( mcFogStart, mcFogEnd, mcFogD ) : 1.0 );',
            'gl_FragColor.rgb = mix( gl_FragColor.rgb, mcFogColor, mcFogV );',
          ].join('\n'),
        );
    };
    m.customProgramCacheKey = () => opts.cacheKey;
    return m;
  };

  let materials: Record<TerrainMatKind, THREE.Material> | null = null;
  const makeMaterial = (kind: TerrainMatKind) => {
    if (!materials) {
      const map = blockAtlas().original;
      const common = { map, vertexColors: true, roughness: 1, metalness: 0 };
      materials = {
        实心: applyFog(new THREE.MeshStandardMaterial(common)),
        镂空: applyFog(new THREE.MeshStandardMaterial({ ...common, alphaTest: 0.5, side: THREE.DoubleSide })),
      };
    }
    return materials[kind];
  };

  return { fogUniforms, makeMaterial };
};

/** 方块表拼成带柱形雾材质的实心/镂空地形网格 */
export const buildVanillaTerrainMeshes = (
  blocks: readonly PlacedBlock[],
  biome: string,
  makeMaterial: (kind: TerrainMatKind) => THREE.Material,
  namePrefix: string,
  unexpectedError: string,
): THREE.Mesh[] => {
  if (!blocks.length) return [];
  const buffers = assembleBuffers(blocks, { biome });
  const out: THREE.Mesh[] = [];
  for (const kind of ['实心', '镂空'] as const) {
    const b = buffers[kind];
    if (!b.idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx);
    const mesh = new THREE.Mesh(g, makeMaterial(kind));
    mesh.name = `${namePrefix}-${biome}-${kind}`;
    mesh.frustumCulled = false;
    out.push(mesh);
  }
  if (buffers.半透明.idx.length || buffers.发光.idx.length) throw new Error(unexpectedError);
  return out;
};

/** 仰角 θ（弧度）处的原版天色：天幕在眼睛上方 skyDomeHeight 格，球形雾 smoothstep(0, renderDistance)；地平线以下是雾色 */
export const vanillaSkyColorAt = (theta: number, skyRgb: RgbColor, fogRgb: RgbColor, skyDomeHeight: number, renderDistance: number): RgbColor => {
  if (theta <= 0) return fogRgb;
  const d = skyDomeHeight / Math.sin(theta);
  const t = Math.min(1, d / renderDistance);
  return lerpV(skyRgb, fogRgb, t * t * (3 - 2 * t));
};

/** 按像素格把透视天幕画到 2D 画布（支持 drawOverlay 在缩放前叠加星星等像素层） */
export const renderVanillaSkyCanvas = (opts: {
  canvas: HTMLCanvasElement;
  cameraRig: Omit<PerspectiveRigParams, 'kind'>;
  width: number;
  height: number;
  drawWidth: number;
  drawHeight: number;
  skyCellPx: number;
  colorAt: (elevation: number) => RgbColor;
  drawOverlay?: (img: ImageData, nx: number, ny: number, cam: THREE.Camera) => void;
}) => {
  const { canvas, cameraRig, width, height, drawWidth, drawHeight, skyCellPx, colorAt, drawOverlay } = opts;
  const cam = makeRigCamera({ kind: '透视', ...cameraRig }, width, height, 1);
  const nx = Math.ceil(drawWidth / skyCellPx);
  const ny = Math.ceil(drawHeight / skyCellPx);
  const small = document.createElement('canvas');
  small.width = nx;
  small.height = ny;
  const sctx = small.getContext('2d')!;
  const img = sctx.createImageData(nx, ny);
  const v = new THREE.Vector3();
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      v.set((((x + 0.5) * skyCellPx) / drawWidth) * 2 - 1, 1 - (((y + 0.5) * skyCellPx) / drawHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      const c = colorAt(Math.asin(v.y));
      const o = (y * nx + x) * 4;
      img.data[o] = Math.round(c[0] * 255);
      img.data[o + 1] = Math.round(c[1] * 255);
      img.data[o + 2] = Math.round(c[2] * 255);
      img.data[o + 3] = 255;
    }
  drawOverlay?.(img, nx, ny, cam);
  sctx.putImageData(img, 0, 0);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, nx * skyCellPx, ny * skyCellPx);
};
