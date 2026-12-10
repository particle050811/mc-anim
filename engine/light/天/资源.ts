// Photon 大气与云共用的资产载入与单写入槽：<Atmosphere>、<CloudOnlyAtmosphere>、<PhotonSky> 共用同一份散射表、云噪声缓存与写入槽。
// 许可证见 engine/light/大气/Photon-LICENSE.txt（Photon Shaders License Agreement, Copyright © 2021-2025 Benjamin Stott "SixthSurge"）。
import * as THREE from 'three';
import { newWriteSlot } from '../../core/写入者.ts';
import type { CloudTextures } from '../大气.ts';
import scatteringBin from 'asset:数据/大气/散射';
import noiseBin from 'asset:数据/大气/噪声';
import worleyBubblyBin from 'asset:数据/大气/沃利-泡';
import worleySwirleyBin from 'asset:数据/大气/沃利-卷';

// 散射表（32 μs × 64 μ × 32 ν × RGB，半精度；Photon 的 Rec.2020 工作色彩空间）
let lutCache: Float32Array | null = null;
let lutLoading: Promise<Float32Array> | null = null;
export const atmoLutNow = () => lutCache;
export const loadAtmoLut = () =>
  (lutLoading ??= fetch(scatteringBin)
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const h = new Uint16Array(buf);
      const f = new Float32Array(h.length);
      for (let i = 0; i < h.length; i++) f[i] = THREE.DataUtils.fromHalfFloat(h[i]!);
      lutCache = f;
      return f;
    }));

// 云的噪声（Photon 原件）：noise 512² RGBA、worley_bubbly / worley_swirley 64³ 单通道
let cloudCache: CloudTextures | null = null;
let cloudLoading: Promise<CloudTextures> | null = null;
const fetchBytes = (url: string) => fetch(url).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b));
export const cloudTexturesNow = () => cloudCache;
export const loadCloudTextures = () =>
  (cloudLoading ??= Promise.all([fetchBytes(noiseBin), fetchBytes(worleyBubblyBin), fetchBytes(worleySwirleyBin)]).then(([n, wb, ws]) => {
    const noise = new THREE.DataTexture(n, 512, 512, THREE.RGBAFormat, THREE.UnsignedByteType);
    const worley = (d: Uint8Array) => {
      const t = new THREE.Data3DTexture(d, 64, 64, 64);
      t.format = THREE.RedFormat;
      t.wrapR = THREE.RepeatWrapping;
      return t;
    };
    const out: CloudTextures = { noise, worleyBubbly: worley(wb), worleySwirley: worley(ws) };
    for (const t of [out.noise, out.worleyBubbly, out.worleySwirley]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.unpackAlignment = 1;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
    }
    return (cloudCache = out);
  }));

// <Atmosphere>、<CloudOnlyAtmosphere>、<PhotonSky> 共用同一写入槽，切画布时自动复位且不互相打架
export const atmosphereSlot = newWriteSlot();

// 浏览器渲染页加载模块时立即并行预拉云噪声与散射表（和 包.json、ThreeCanvas 创建并发），避免等 ThreeCanvas 挂完才串行发起 fetch
if (typeof window !== 'undefined' && typeof fetch === 'function') {
  if (/^(https?:|\/|data:)/.test(noiseBin)) {
    void loadCloudTextures().catch(() => {
      cloudLoading = null;
    });
  }
  if (/^(https?:|\/|data:)/.test(scatteringBin)) {
    void loadAtmoLut().catch(() => {
      lutLoading = null;
    });
  }
}
