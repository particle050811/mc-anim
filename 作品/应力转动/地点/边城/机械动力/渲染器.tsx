// 边城机械动力三层动静分离渲染组件（Layer 1 长方体合批 + Layer 2 异形块/无缝窗/静态OBJ + Layer 3 实时啮合动态机械）。
// 全程用 useCurrentSec() 按秒驱动（符合 time 规则，禁止 useCurrentFrame()），所有同类静态与旋转部件均走 InstancedMesh 合批。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { mod } from '@engine/core/数学.ts';
import type {
  ConnectedWindowSpec,
  ConnectedWindowStyle,
  MechCuboid,
  MechPartName,
  MechScenePart,
  ModelCell,
  ObjStaticSpec,
  ObjWheelKind,
  ObjWheelSpec,
  PistonSpec,
  SpinBlockSpec,
  StaticObjKind,
  WaterRectSpec,
  WindmillSpec,
  ZipLineSpec,
} from './类型.ts';
import {
  getCanalWaterFrames,
  getCanalWaterMaterial,
  getConnectedWindowMaterial,
  getCreateObjBundle,
  getMechBlockTileInfo,
  getMechCuboidMaterial,
  getMechPartGeos,
  getZipChainTexture,
} from './图集与模型.ts';

// ---------- Layer 1：贪心合并长方体 InstancedMesh（支持全城数万方块 1 次 draw call） ----------

export const buildMechCuboidMesh = (cuboids: readonly MechCuboid[]): THREE.InstancedMesh | null => {
  const count = cuboids.length;
  if (count === 0) return null;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0.5, 0.5, 0.5);
  const tiles = new Float32Array(count * 4);
  const alt = new Float32Array(count * 4);
  const swap = new Float32Array(count);
  const mesh = new THREE.InstancedMesh(geo, getMechCuboidMaterial(), count);
  const arr = mesh.instanceMatrix.array as Float32Array;
  for (let i = 0; i < count; i++) {
    const [x, y, z, sx, sy, sz, blockIdx] = cuboids[i]!;
    arr.set([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, y, z, 1], i * 16);
    const info = getMechBlockTileInfo(blockIdx);
    tiles.set([info.xTile, info.yTile, info.topTile, info.bottomTile], i * 4);
    alt.set(info.alt, i * 4);
    swap[i] = info.rotMask;
  }
  mesh.instanceMatrix.needsUpdate = true;
  geo.setAttribute('aTiles', new THREE.InstancedBufferAttribute(tiles, 4));
  geo.setAttribute('aAlt', new THREE.InstancedBufferAttribute(alt, 4));
  geo.setAttribute('aSwap', new THREE.InstancedBufferAttribute(swap, 1));
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};

const cuboidSrcCache = new WeakMap<readonly MechCuboid[], THREE.InstancedMesh>();
const shareInstancedMesh = (src: THREE.InstancedMesh): THREE.InstancedMesh => {
  const clone = new THREE.InstancedMesh(src.geometry, src.material as THREE.Material, src.count);
  clone.instanceMatrix = src.instanceMatrix;
  clone.boundingBox = src.boundingBox;
  clone.boundingSphere = src.boundingSphere;
  clone.castShadow = true;
  clone.receiveShadow = true;
  clone.frustumCulled = false;
  return clone;
};

export const MechCuboidLayer: React.FC<{ cuboids: readonly MechCuboid[] }> = ({ cuboids }) => {
  const mesh = useMemo(() => {
    if (cuboids.length === 0) return null;
    let src = cuboidSrcCache.get(cuboids);
    if (!src) {
      const built = buildMechCuboidMesh(cuboids);
      if (!built) return null;
      cuboidSrcCache.set(cuboids, (src = built));
    }
    return shareInstancedMesh(src);
  }, [cuboids]);
  return mesh ? <primitive object={mesh} /> : null;
};

// ---------- Layer 2A：Create 非整格 / 异形 / 可倾斜方块模型 InstancedMesh ----------

const composeCellMatrix = (c: ModelCell, out: THREE.Matrix4, dummy: THREE.Object3D) => {
  dummy.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5);
  dummy.rotation.set(c.rx ?? 0, c.ry ?? 0, c.rz ?? 0, 'ZYX');
  dummy.scale.setScalar(c.scale ?? 1);
  dummy.updateMatrix();
  out.copy(dummy.matrix);
};

const MechModelPartBatch: React.FC<{ part: MechPartName; cells: readonly ModelCell[] }> = ({ part, cells }) => {
  const meshes = useMemo(() => {
    const dummy = new THREE.Object3D();
    const mat4 = new THREE.Matrix4();
    return getMechPartGeos(part).map(({ geo, mat }) => {
      const mesh = new THREE.InstancedMesh(geo, mat, cells.length);
      for (let i = 0; i < cells.length; i++) {
        composeCellMatrix(cells[i]!, mat4, dummy);
        mesh.setMatrixAt(i, mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
  }, [part, cells]);
  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
};

export const MechModelLayer: React.FC<{ cells: readonly ModelCell[] }> = ({ cells }) => {
  const byPart = useMemo(() => {
    const map = new Map<MechPartName, ModelCell[]>();
    for (const cell of cells) {
      let list = map.get(cell.part);
      if (!list) map.set(cell.part, (list = []));
      list.push(cell);
    }
    return [...map.entries()];
  }, [cells]);
  if (byPart.length === 0) return null;
  return (
    <group>
      {byPart.map(([part, list]) => (
        <MechModelPartBatch key={part} part={part} cells={list} />
      ))}
    </group>
  );
};

// ---------- Layer 2B：无缝连通 Create 玻璃窗（ornate / industrial / framed 三种原生 CTM 拼片） ----------

const windowTileUv = (
  style: ConnectedWindowStyle,
  col: number,
  row: number,
  width: number,
  height: number,
): [number, number, number, number] => {
  const connTop = row < height - 1;
  const connBot = row > 0;
  const connLeft = col > 0;
  const connRight = col < width - 1;
  if (style === 'ornate') {
    // 32×32 (2×2): (0,0)=单格, (0,1)=拱顶, (1,1)=通透中段, (1,0)=底窗台
    const tx = height === 1 ? 0 : row === height - 1 ? 0 : 1;
    const ty = height === 1 ? 0 : row === 0 ? 0 : 1;
    return [tx * 0.5, (tx + 1) * 0.5, ty * 0.5, (ty + 1) * 0.5];
  }
  if (style === 'framed') {
    // 128×128 (8×8): 全连接内格取超净玻璃 (4,0)，边角取 4×4 位掩码
    if (connTop && connBot && connLeft && connRight) return [4 / 8, 5 / 8, 0, 1 / 8];
    const tx = (connTop ? 1 : 0) | (connBot ? 2 : 0);
    const ty = (connLeft ? 1 : 0) | (connRight ? 2 : 0);
    return [tx / 8, (tx + 1) / 8, ty / 8, (ty + 1) / 8];
  }
  // industrial: 64×64 (4×4) 水平×竖直连通表
  const tx = !connLeft && !connRight ? 0 : !connLeft ? 1 : connRight ? 2 : 3;
  const ty = !connTop && !connBot ? 0 : !connBot ? 1 : connTop ? 2 : 3;
  return [tx / 4, (tx + 1) / 4, ty / 4, (ty + 1) / 4];
};

const buildConnectedWindowsGeometry = (specs: readonly ConnectedWindowSpec[], style: ConnectedWindowStyle): THREE.BufferGeometry => {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (const w of specs) {
    const off = w.offset ?? 0;
    let nx = 0;
    let ny = 0;
    let ux = 0;
    let uy = 0;
    let baseX = w.x;
    let baseY = w.y;
    if (w.facing === 'north') {
      ny = 1;
      ux = 1;
      baseY = w.y + 0.5 + off;
    } else if (w.facing === 'south') {
      ny = -1;
      ux = 1;
      baseY = w.y + 0.5 - off;
    } else if (w.facing === 'east') {
      nx = 1;
      uy = 1;
      baseX = w.x + 0.5 + off;
    } else {
      nx = -1;
      uy = 1;
      baseX = w.x + 0.5 - off;
    }

    for (let row = 0; row < w.height; row++) {
      for (let col = 0; col < w.width; col++) {
        const [u0, u1, vTop, vBot] = windowTileUv(style, col, row, w.width, w.height);
        const x0 = baseX + ux * col;
        const y0 = baseY + uy * col;
        const x1 = baseX + ux * (col + 1);
        const y1 = baseY + uy * (col + 1);
        const z0 = w.z + row;
        const z1 = w.z + row + 1;
        const base = pos.length / 3;
        // 逆时针四点：左下、右下、右上、左上（flipY=false 时顶部对应 vTop、底部对应 vBot）
        pos.push(x0, y0, z0, x1, y1, z0, x1, y1, z1, x0, y0, z1);
        nor.push(nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0);
        uv.push(u0, vBot, u1, vBot, u1, vTop, u0, vTop);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
};

export const ConnectedWindowLayer: React.FC<{ windows: readonly ConnectedWindowSpec[] }> = ({ windows }) => {
  const byStyle = useMemo(() => {
    const map = new Map<ConnectedWindowStyle, ConnectedWindowSpec[]>();
    for (const w of windows) {
      let list = map.get(w.style);
      if (!list) map.set(w.style, (list = []));
      list.push(w);
    }
    return [...map.entries()].map(([style, list]) => ({
      style,
      geo: buildConnectedWindowsGeometry(list, style),
      mat: getConnectedWindowMaterial(style),
    }));
  }, [windows]);

  if (byStyle.length === 0) return null;
  return (
    <group>
      {byStyle.map(({ style, geo, mat }) => (
        <mesh key={style} geometry={geo} material={mat} castShadow receiveShadow />
      ))}
    </group>
  );
};

// ---------- Layer 2C：静态 Create OBJ 壳体合批（如 chain_conveyor 机壳与导链口） ----------

const StaticObjKindBatch: React.FC<{ kind: StaticObjKind; items: readonly ObjStaticSpec[] }> = ({ kind, items }) => {
  const meshes = useMemo(() => {
    const { geos, mat } = getCreateObjBundle(kind);
    const m = new THREE.Matrix4();
    const rotYaw = new THREE.Matrix4();
    const rotUp = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    const scl = new THREE.Matrix4();
    return geos.map((geo) => {
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        m.makeTranslation(it.x + 0.5, it.y + 0.5, it.z + 0.5);
        if (it.yaw) {
          rotYaw.makeRotationZ(it.yaw);
          m.multiply(rotYaw);
        }
        m.multiply(rotUp);
        if (it.scale !== undefined && it.scale !== 1) {
          scl.makeScale(it.scale, it.scale, it.scale);
          m.multiply(scl);
        }
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
  }, [kind, items]);

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
};

export const StaticObjLayer: React.FC<{ items: readonly ObjStaticSpec[] }> = ({ items }) => {
  const byKind = useMemo(() => {
    const map = new Map<StaticObjKind, ObjStaticSpec[]>();
    for (const it of items) {
      let list = map.get(it.kind);
      if (!list) map.set(it.kind, (list = []));
      list.push(it);
    }
    return [...map.entries()];
  }, [items]);
  if (byKind.length === 0) return null;
  return (
    <group>
      {byKind.map(([kind, list]) => (
        <StaticObjKindBatch key={kind} kind={kind} items={list} />
      ))}
    </group>
  );
};

// ---------- Layer 3A：实时啮合旋转方块（传动杆、大小齿轮、无轴齿轮、风机扇叶） ----------

/** 部分部件原始模型轴向不是 X 轴，在这里先转到 X 轴基准后再统一按 axis 对齐 */
const nativeAxisToX = (part: MechPartName): THREE.Matrix4 | null => {
  if (part === '无轴齿轮' || part === '无轴大齿轮') return new THREE.Matrix4().makeRotationY(Math.PI / 2);
  if (part === '风机扇叶') return new THREE.Matrix4().makeRotationZ(-Math.PI / 2);
  return null;
};

const SpinningBlockBatch: React.FC<{ part: MechPartName; list: readonly SpinBlockSpec[]; sec: number }> = ({ part, list, sec }) => {
  const meshes = useMemo(
    () =>
      getMechPartGeos(part).map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        return mesh;
      }),
    [part, list],
  );
  const preRot = useMemo(() => nativeAxisToX(part), [part]);

  const m = new THREE.Matrix4();
  const rotAxis = new THREE.Matrix4();
  const rotSpin = new THREE.Matrix4();
  for (const mesh of meshes) {
    for (let i = 0; i < list.length; i++) {
      const sp = list[i]!;
      const angle = 2 * Math.PI * (sp.rpm / 60) * sec + (sp.phase ?? 0);
      m.makeTranslation(sp.x + 0.5, sp.y + 0.5, sp.z + 0.5);
      if (sp.axis === 'y') {
        rotAxis.makeRotationZ(Math.PI / 2);
        m.multiply(rotAxis);
      } else if (sp.axis === 'z') {
        rotAxis.makeRotationY(Math.PI / 2);
        m.multiply(rotAxis);
      }
      rotSpin.makeRotationX(angle);
      m.multiply(rotSpin);
      if (preRot) m.multiply(preRot);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
};

export const SpinningBlockLayer: React.FC<{ spinners: readonly SpinBlockSpec[]; sec: number }> = ({ spinners, sec }) => {
  const byPart = useMemo(() => {
    const map = new Map<MechPartName, SpinBlockSpec[]>();
    for (const sp of spinners) {
      let list = map.get(sp.part);
      if (!list) map.set(sp.part, (list = []));
      list.push(sp);
    }
    return [...map.entries()];
  }, [spinners]);
  if (byPart.length === 0) return null;
  return (
    <group>
      {byPart.map(([part, list]) => (
        <SpinningBlockBatch key={part} part={part} list={list} sec={sec} />
      ))}
    </group>
  );
};

// ---------- Layer 3B：实时旋转 Create 真 OBJ 轮组合批（大水车/小水车/飞轮/链轮/链轮轴） ----------

const SpinningObjKindBatch: React.FC<{ kind: ObjWheelKind; list: readonly ObjWheelSpec[]; sec: number }> = ({ kind, list, sec }) => {
  const meshes = useMemo(() => {
    const { geos, mat } = getCreateObjBundle(kind);
    return geos.map((geo) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
  }, [kind, list]);

  const m = new THREE.Matrix4();
  const rotAxis = new THREE.Matrix4();
  const rotSpin = new THREE.Matrix4();
  const scl = new THREE.Matrix4();

  for (const mesh of meshes) {
    for (let i = 0; i < list.length; i++) {
      const sp = list[i]!;
      const angle = 2 * Math.PI * (sp.rpm / 60) * sec + (sp.phase ?? 0);
      m.makeTranslation(sp.x + 0.5, sp.y + 0.5, sp.z + 0.5);
      // Create OBJ 原生旋转轴为局部 Y 轴：axis='x' 绕 Z 转 90°；axis='z' 绕 X 转 90°；axis='y' 不转
      if (sp.axis === 'x') {
        rotAxis.makeRotationZ(Math.PI / 2);
        m.multiply(rotAxis);
      } else if (sp.axis === 'z') {
        rotAxis.makeRotationX(Math.PI / 2);
        m.multiply(rotAxis);
      }
      rotSpin.makeRotationY(angle);
      m.multiply(rotSpin);
      if (sp.scale !== undefined && sp.scale !== 1) {
        scl.makeScale(sp.scale, sp.scale, sp.scale);
        m.multiply(scl);
      }
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
};

export const SpinningObjLayer: React.FC<{ wheels: readonly ObjWheelSpec[]; sec: number }> = ({ wheels, sec }) => {
  const byKind = useMemo(() => {
    const map = new Map<ObjWheelKind, ObjWheelSpec[]>();
    for (const wh of wheels) {
      let list = map.get(wh.kind);
      if (!list) map.set(wh.kind, (list = []));
      list.push(wh);
    }
    return [...map.entries()];
  }, [wheels]);
  if (byKind.length === 0) return null;
  return (
    <group>
      {byKind.map(([kind, list]) => (
        <SpinningObjKindBatch key={kind} kind={kind} list={list} sec={sec} />
      ))}
    </group>
  );
};

// ---------- Layer 3C：巨型 Create 风车帆轮（支持 4 朝向与 4/8 叶片） ----------

const WindmillItem: React.FC<{ spec: WindmillSpec; sec: number }> = ({ spec, sec }) => {
  const { hubCells, sailCells, frameCells } = useMemo(() => {
    const hub: ModelCell[] = [{ part: '安山机壳', x: -0.5, y: -0.5, z: -0.5 }];
    const sails: ModelCell[] = [];
    const frames: ModelCell[] = [];
    const width = spec.sailWidth ?? 2;
    const addArm = (dirX: number, dirZ: number, perpX: number, perpZ: number) => {
      for (let r = 1; r <= spec.radius; r++) {
        const isTip = r === spec.radius;
        for (let w = 0; w < width; w++) {
          const cx = dirX * r + perpX * w - 0.5;
          const cz = dirZ * r + perpZ * w - 0.5;
          if (isTip) frames.push({ part: '帆框', x: cx, y: -0.5, z: cz });
          else sails.push({ part: '白帆', x: cx, y: -0.5, z: cz });
        }
      }
    };
    addArm(0, 1, 1, 0);
    addArm(1, 0, 0, -1);
    addArm(0, -1, -1, 0);
    addArm(-1, 0, 0, 1);
    if (spec.blades === 8) {
      const diagR = Math.max(2, Math.floor(spec.radius * 0.72));
      for (let r = 1; r <= diagR; r++) {
        const target = r === diagR ? frames : sails;
        const part: MechPartName = r === diagR ? '帆框' : '白帆';
        target.push({ part, x: r - 0.5, y: -0.5, z: r - 0.5 });
        target.push({ part, x: r - 0.5, y: -0.5, z: -r - 0.5 });
        target.push({ part, x: -r - 0.5, y: -0.5, z: -r - 0.5 });
        target.push({ part, x: -r - 0.5, y: -0.5, z: r - 0.5 });
      }
    }
    return { hubCells: hub, sailCells: sails, frameCells: frames };
  }, [spec.radius, spec.blades, spec.sailWidth]);

  const angle = 2 * Math.PI * (spec.rpm / 60) * sec + (spec.phase ?? 0);
  const faceRotZ =
    spec.facing === 'west'
      ? Math.PI / 2
      : spec.facing === 'east'
        ? -Math.PI / 2
        : spec.facing === 'south'
          ? Math.PI
          : 0;

  return (
    <group position={[spec.x + 0.5, spec.y + 0.5, spec.z + 0.5]} rotation={[0, 0, faceRotZ]}>
      <group rotation={[0, angle, 0]}>
        <MechModelPartBatch part="安山机壳" cells={hubCells} />
        <MechModelPartBatch part="白帆" cells={sailCells} />
        <MechModelPartBatch part="帆框" cells={frameCells} />
      </group>
    </group>
  );
};

export const WindmillLayer: React.FC<{ windmills: readonly WindmillSpec[]; sec: number }> = ({ windmills, sec }) => {
  if (windmills.length === 0) return null;
  return (
    <group>
      {windmills.map((wm, i) => (
        <WindmillItem key={i} spec={wm} sec={sec} />
      ))}
    </group>
  );
};

// ---------- Layer 3D：往复蒸汽活塞 ----------

const PistonItem: React.FC<{ spec: PistonSpec; sec: number }> = ({ spec, sec }) => {
  const phase = 2 * Math.PI * (spec.rpm / 60) * sec + (spec.phase ?? 0);
  const offset = Math.sin(phase) * (spec.stroke ?? 0.25);
  const cells = useMemo<ModelCell[]>(() => [{ part: '蒸汽活塞', x: -0.5, y: -0.5, z: -0.5 }], []);
  const linkCells = useMemo<ModelCell[]>(() => [{ part: '蒸汽连杆', x: -0.5, y: -0.5, z: -0.5 }], []);
  const px = spec.x + 0.5 + (spec.axis === 'x' ? offset : 0);
  const py = spec.y + 0.5 + (spec.axis === 'y' ? offset : 0);
  const pz = spec.z + 0.5 + (spec.axis === 'z' ? offset : 0);
  const rot: [number, number, number] =
    spec.axis === 'x' ? [0, 0, Math.PI / 2] : spec.axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  return (
    <group position={[px, py, pz]} rotation={rot}>
      <MechModelPartBatch part="蒸汽活塞" cells={cells} />
      <MechModelPartBatch part="蒸汽连杆" cells={linkCells} />
    </group>
  );
};

export const PistonLayer: React.FC<{ pistons: readonly PistonSpec[]; sec: number }> = ({ pistons, sec }) => {
  if (pistons.length === 0) return null;
  return (
    <group>
      {pistons.map((p, i) => (
        <PistonItem key={i} spec={p} sec={sec} />
      ))}
    </group>
  );
};

// ---------- Layer 3E：Create 6.0 高空链式滑索（真 OBJ 链轮座 + 双股移动铁链 + 滑动纸箱） ----------

const buildZipCableGeometry = (spec: ZipLineSpec): { geo: THREE.BufferGeometry; length: number } => {
  const ax = spec.from[0] + 0.5;
  const ay = spec.from[1] + 0.5;
  const az = spec.from[2] + 0.5;
  const bx = spec.to[0] + 0.5;
  const by = spec.to[1] + 0.5;
  const bz = spec.to[2] + 0.5;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const horiz = Math.hypot(dx, dy);
  const length = Math.hypot(dx, dy, dz);
  const perpX = horiz > 1e-4 ? -dy / horiz : 1;
  const perpY = horiz > 1e-4 ? dx / horiz : 0;
  const sag = spec.sag ?? 0.35;
  const halfTrack = 0.72; // 对应 conveyor_wheel 外轮缘双股铁链的左右切线间距
  const segs = Math.max(8, Math.ceil(length / 1.5));
  const halfRibbon = 0.14;

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (const side of [-1, 1]) {
    const ox = perpX * halfTrack * side;
    const oy = perpY * halfTrack * side;
    // 十字交叉双带（竖带 + 横带），任意视角都清晰看见锁链厚度
    for (const ribbon of [0, 1]) {
      const rx = ribbon === 0 ? 0 : perpX * halfRibbon;
      const ry = ribbon === 0 ? 0 : perpY * halfRibbon;
      const rz = ribbon === 0 ? halfRibbon : 0;
      const rnx = ribbon === 0 ? perpX : 0;
      const rny = ribbon === 0 ? perpY : 0;
      const rnz = ribbon === 0 ? 0 : 1;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const p0x = ax + dx * t0 + ox;
        const p0y = ay + dy * t0 + oy;
        const p0z = az + dz * t0 - 4 * sag * t0 * (1 - t0);
        const p1x = ax + dx * t1 + ox;
        const p1y = ay + dy * t1 + oy;
        const p1z = az + dz * t1 - 4 * sag * t1 * (1 - t1);
        const v0 = t0 * length * 1.4;
        const v1 = t1 * length * 1.4;
        const base = pos.length / 3;
        pos.push(
          p0x - rx, p0y - ry, p0z - rz,
          p0x + rx, p0y + ry, p0z + rz,
          p1x + rx, p1y + ry, p1z + rz,
          p1x - rx, p1y - ry, p1z - rz,
        );
        nor.push(rnx, rny, rnz, rnx, rny, rnz, rnx, rny, rnz, rnx, rny, rnz);
        uv.push(0.25, v0, 0.75, v0, 0.75, v1, 0.25, v1);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return { geo, length };
};

const ZipLineCableItem: React.FC<{ spec: ZipLineSpec; sec: number }> = ({ spec, sec }) => {
  const { geo, length } = useMemo(() => buildZipCableGeometry(spec), [spec]);
  const mat = useMemo(() => {
    const tex = getZipChainTexture().clone();
    tex.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.6,
      metalness: 0.35,
      emissive: '#ffffff',
      emissiveMap: tex,
      emissiveIntensity: 0.35,
    });
  }, []);

  const wheelRadius = spec.wheelRadius ?? 0.95;
  const speedMps = 2 * Math.PI * (spec.rpm / 60) * wheelRadius;
  if (mat.map) mat.map.offset.y = -(speedMps * sec * 1.4);

  const ax = spec.from[0] + 0.5;
  const ay = spec.from[1] + 0.5;
  const az = spec.from[2] + 0.5;
  const dx = spec.to[0] - spec.from[0];
  const dy = spec.to[1] - spec.from[1];
  const dz = spec.to[2] - spec.from[2];
  const horiz = Math.hypot(dx, dy);
  const perpX = horiz > 1e-4 ? -dy / horiz : 1;
  const perpY = horiz > 1e-4 ? dx / horiz : 0;
  const sag = spec.sag ?? 0.35;
  const yaw = Math.atan2(dy, dx);

  const packageCells = useMemo(() => {
    const out: ModelCell[] = [];
    if (!spec.packages || spec.packages.length === 0 || length < 1e-3) return out;
    const cycleDist = length * 2;
    for (const pkg of spec.packages) {
      const rawDist = mod(pkg.offset * cycleDist + speedMps * sec, cycleDist);
      const forward = rawDist <= length;
      const t = forward ? rawDist / length : 2 - rawDist / length;
      const side = forward ? 1 : -1;
      const px = ax + dx * t + perpX * 0.72 * side;
      const py = ay + dy * t + perpY * 0.72 * side;
      const pz = az + dz * t - 4 * sag * t * (1 - t) - (pkg.dropZ ?? 0.9);
      out.push({
        part: pkg.part ?? '捆扎纸箱',
        x: px - 0.5,
        y: py - 0.5,
        z: pz - 0.5,
        rz: yaw + (forward ? 0 : Math.PI),
        scale: pkg.scale ?? 0.72,
      });
    }
    return out;
  }, [spec.packages, length, speedMps, sec, ax, ay, az, dx, dy, dz, perpX, perpY, sag, yaw]);

  return (
    <group>
      <mesh geometry={geo} material={mat} castShadow receiveShadow />
      {packageCells.length > 0 && <MechModelLayer cells={packageCells} />}
    </group>
  );
};

export const ZipLineLayer: React.FC<{ zipLines: readonly ZipLineSpec[]; sec: number }> = ({ zipLines, sec }) => {
  const { staticPulleys, spinPulleys } = useMemo(() => {
    const statics: ObjStaticSpec[] = [];
    const spins: ObjWheelSpec[] = [];
    for (const zl of zipLines) {
      if (zl.withPulleys === false) continue;
      const yaw = Math.atan2(zl.to[1] - zl.from[1], zl.to[0] - zl.from[0]);
      for (const [pt, sign] of [
        [zl.from, 1],
        [zl.to, -1],
      ] as const) {
        const [x, y, z] = pt;
        statics.push({ kind: 'chainCasing', x, y, z, yaw: sign > 0 ? yaw : yaw + Math.PI });
        statics.push({ kind: 'chainPorts', x, y, z, yaw: sign > 0 ? yaw : yaw + Math.PI });
        spins.push({ kind: 'chainWheel', x, y, z, axis: 'z', rpm: zl.rpm, phase: zl.phase, network: zl.network });
        spins.push({ kind: 'chainShaft', x, y, z, axis: 'z', rpm: zl.rpm, phase: zl.phase, network: zl.network });
      }
    }
    return { staticPulleys: statics, spinPulleys: spins };
  }, [zipLines]);

  if (zipLines.length === 0) return null;
  return (
    <group>
      <StaticObjLayer items={staticPulleys} />
      <SpinningObjLayer wheels={spinPulleys} sec={sec} />
      {zipLines.map((zl, i) => (
        <ZipLineCableItem key={i} spec={zl} sec={sec} />
      ))}
    </group>
  );
};

// ---------- Layer 3F：全城运河/水池合并动画水面 ----------

const buildMergedWaterGeometry = (waters: readonly WaterRectSpec[]): THREE.BufferGeometry => {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const r of waters) {
    const base = pos.length / 3;
    pos.push(r.x0, r.y0, r.z, r.x1, r.y0, r.z, r.x1, r.y1, r.z, r.x0, r.y1, r.z);
    nor.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    uv.push(r.x0, r.y0, r.x1, r.y0, r.x1, r.y1, r.x0, r.y1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
};

export const CanalWaterLayer: React.FC<{ waters: readonly WaterRectSpec[]; sec: number }> = ({ waters, sec }) => {
  const geo = useMemo(() => (waters.length > 0 ? buildMergedWaterGeometry(waters) : null), [waters]);
  if (!geo) return null;
  const mat = getCanalWaterMaterial();
  const frames = getCanalWaterFrames();
  mat.map = frames[Math.floor((sec * 20) / 2) % frames.length]!;
  return <mesh geometry={geo} material={mat} receiveShadow />;
};

// ---------- 总装入口：<MechTownLayer /> ----------

export const MechTownLayer: React.FC<{ part: MechScenePart; secOverride?: number }> = ({ part, secOverride }) => {
  const currentSec = useCurrentSec();
  const sec = secOverride ?? currentSec;
  return (
    <group>
      <MechCuboidLayer cuboids={part.cuboids} />
      <MechModelLayer cells={part.models} />
      <ConnectedWindowLayer windows={part.windows} />
      <StaticObjLayer items={part.staticObjs} />
      <SpinningBlockLayer spinners={part.spinners} sec={sec} />
      <SpinningObjLayer wheels={part.wheels} sec={sec} />
      <WindmillLayer windmills={part.windmills} sec={sec} />
      <PistonLayer pistons={part.pistons} sec={sec} />
      <ZipLineLayer zipLines={part.zipLines} sec={sec} />
      <CanalWaterLayer waters={part.waters} sec={sec} />
    </group>
  );
};
