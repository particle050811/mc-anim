// 世界编辑核对用的地形来源：直接按版本取没登记的区段包 测试-修整-岛-编辑示例（anim world bake 测试-修整-编辑示例 烘的，声明里 登记 = false）。
// 不走 engine/voxel/导入地形.ts：那边只认段声明、登记进 assets/地形版本.json 的包；这个包只是演示，不登记。它也不记地形用量（engine/voxel/地形用量.ts）。
// 这里是它的精简版（不挖地标、不平整、不并 Range 请求），区段一样交给区段工人取、解、换体素块；版本写在这里，换了版本本段指纹跟着变。
// 体素世界照加载计划取区段（engine/voxel/页面计划.ts），计划由 地形视图.ts 按同一个目录算；机位、最远也放这里，画面.tsx 和 地形视图.ts 共用。
import { useEffect, useRef, useState } from 'react';
import { cancelRender, continueRender, delayRender, useVideoConfig } from 'remotion';
import { dataUrl, fetchGunzip, fetchJson, loadOnce } from '@engine/core/数据源.ts';
import { sectionKey, type SectionId } from '@engine/voxel/区段.ts';
import { formatVersion, buildPackTables, coarseHeightAt, decodePackMaps, findInTile, hasSection, packMapsFileName, sectionInTile, tileFileName, type PackageInfo, type SectionData, type TileIndex } from '@engine/voxel/区段包.ts';
import { fetchTileIndex } from '@engine/voxel/导入地形.ts';
import { variesByPos } from '@engine/voxel/群系色.ts';
import { importedSectionVoxels, type SectionContext } from '@engine/voxel/导入区段.ts';
import { fetchSectionsInPool, registerSource, registerModel } from '@engine/voxel/区段工人池.ts';
import { readModel, modelFileName } from '@engine/voxel/区段模型.ts';
import type { VoxelGrid, VoxelSource } from '@engine/voxel/生成.ts';
import { pagePlan } from '@engine/voxel/页面计划.ts';
import type { CamPose } from '../../地点/主世界/飞行机位.ts';

export const editPack = '测试-修整-岛-编辑示例';
const terrainVersion = 'e02fae21f596';
export const editTerrainDir = `terrain/${editPack}/${terrainVersion}`;
export const originPos = [38912, 64, -2048];
const toScene = (x: number, y: number, z: number) => [x - originPos[0]!, originPos[2]! - z, y - originPos[1]!];
export const cameraRig: CamPose = { pos: toScene(39748, 92, -1176), tgt: toScene(39712, 67, -1226), lens: 24 };
export const editNear = 0.05;
export const editFarM = 2000;

export type VersionedTerrain = { key: string; source: VoxelSource; heightRange: [number, number]; origin: [number, number, number] };

const buildSource = async (dir: string): Promise<VersionedTerrain> => {
  const info = await fetchJson<PackageInfo>(`${dir}/包.json`, 'anim world bake 测试-修整-编辑示例 烘出来');
  if (info.version !== formatVersion) throw new Error(`世界编辑核对地形 ${dir} 是格式 ${info.version}，这版代码只读格式 ${formatVersion}：运行 anim world transcode，或 anim world bake 测试-修整-编辑示例 后更新画面.tsx 的版本`);
  const url = new URL(dataUrl(`${dir}/${modelFileName}`), location.href).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`取世界编辑核对模型 ${url}：${res.status}；运行 anim world transcode，或 anim world bake 测试-修整-编辑示例 后更新画面.tsx 的版本`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  readModel(bytes);
  registerModel(url, bytes);
  const { coarse } = decodePackMaps(info, new Uint8Array(await fetchGunzip(`${dir}/${packMapsFileName}`, 'anim world transcode')));
  let maxTop = -Infinity;
  for (const h of coarse.height) if (h !== -32768) maxTop = Math.max(maxTop, h);
  const ctx: SectionContext = { info, tables: buildPackTables(info), variesByPos: info.biome.map(variesByPos), cutBoxes: [], flattenAreas: [] };
  const workerCtx = registerSource({ origin: info.origin, state: info.state, biome: info.biome }, [], []);
  const indexCache = new Map<string, Promise<TileIndex>>();
  const sectionDataByKey = new Map<string, SectionData>();
  const readyVoxels = new Map<string, VoxelGrid>();
  const inFlight = new Map<string, Promise<void>>();
  const getSection = (q: SectionId) => {
    const { ti, tj } = sectionInTile(q, info.coarsestLevel);
    const file = `${dir}/${tileFileName(ti, tj)}`;
    let idx = indexCache.get(file);
    if (!idx) indexCache.set(file, (idx = fetchTileIndex(file, info, ti, tj)));
    const url = new URL(dataUrl(file), location.href).href;
    return idx
      .then((ix) => {
        const at = findInTile(ix, q);
        if (!at) throw new Error(`${file} 里没有区段 ${sectionKey(q)}（粗高度图说有）`);
        return fetchSectionsInPool(url, at.off, at.len, [{ off: 0, len: at.len, ctx: workerCtx, id: q }]);
      })
      .then(([r]) => {
        sectionDataByKey.set(sectionKey(q), r.data);
        if (r.voxels) readyVoxels.set(sectionKey(q), r.voxels);
      });
  };
  const source: VoxelSource = {
    coarsestLevel: info.coarsestLevel,
    采样: (x, y, out) => {
      const h = coarseHeightAt(coarse, x, y);
      out.z = h === -Infinity ? 0 : h;
      out.crown = 0;
    },
    sections: (q) => {
      if (!hasSection(coarse, q)) return null;
      const k = sectionKey(q);
      const v = readyVoxels.get(k);
      if (v) {
        readyVoxels.delete(k);
        return v;
      }
      return importedSectionVoxels(sectionDataByKey.get(k)!, ctx);
    },
    transferOwnership: true,
    prefetch: (qs) => {
      const pending = new Set<Promise<void>>();
      for (const q of qs) {
        const k = sectionKey(q);
        if (sectionDataByKey.has(k) || !hasSection(coarse, q)) continue;
        let p = inFlight.get(k);
        if (!p) inFlight.set(k, (p = getSection(q)));
        pending.add(p);
      }
      return pending.size ? Promise.all(pending).then(() => undefined) : undefined;
    },
    plan: { pack: editPack, keysOf: (picked) => picked.filter((q) => hasSection(coarse, q)).map(sectionKey) },
  };
  return { key: `按版本:${dir}`, source: source, heightRange: [-64 - info.origin[1], maxTop], origin: info.origin };
};

/** 包.json 和这一段的加载计划取到之前返回 null，并用 delayRender 拦住截图（同 useImportedTerrain） */
export const useVersionedTerrain = (): VersionedTerrain | null => {
  const dir = editTerrainDir;
  const [terrain, setTerrain] = useState<VersionedTerrain | null>(null);
  const [handle] = useState(() => delayRender(`世界编辑核对：取 ${dir}/包.json`));
  const released = useRef(false);
  const segment = useVideoConfig().id;
  useEffect(() => {
    Promise.all([loadOnce(dir, () => buildSource(dir)), pagePlan(segment)])
      .then(([t]) => setTerrain(t))
      .catch((e) => cancelRender(e));
  }, [dir, segment]);
  useEffect(() => {
    if (!terrain || released.current) return;
    released.current = true;
    continueRender(handle);
  }, [terrain, handle]);
  return terrain;
};
