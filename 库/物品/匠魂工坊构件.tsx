// 匠魂 2.13.0.183 的方块与浇注液面。机器以格心放置，Y 朝上，默认正面 +Z。
// 机器模型和贴图取自「天陨工坊构件」配方。只对金属工具台的铁块面开放换材质。
import { useCallback, useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, lerp, mod } from '@engine/core/数学.ts';
import { BlockModel, type BlockModelData } from '@engine/model/方块模型.tsx';
import { png, type Png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import raw from 'asset:模型/天陨/工坊构件';
import sheet from 'asset:贴图/天陨/工坊构件';
import molten from 'asset:贴图/天陨/熔融金属';
import moving from 'asset:贴图/天陨/熔融金属流动';

export type MachineKind =
  | 'controller' | 'controllerOff' | 'furnace' | 'furnaceOff' | 'drain'
  | 'faucet' | 'faucetTop' | 'castingTable' | 'castingBasin' | 'tank' | 'gauge' | 'window'
  | 'stone' | 'cobble' | 'paver' | 'brick' | 'brickCracked' | 'brickFancy' | 'brickSquare'
  | 'brickTriangle' | 'brickSmall' | 'road' | 'tile' | 'creeper'
  | 'toolforge' | 'toolstation' | 'partbuilder' | 'stenciltable' | 'craftingstation'
  | 'patternchest' | 'partchest' | 'rack' | 'rackUp' | 'rackDown'
  | 'channel' | 'channelStart' | 'channelEnd' | 'channelDown' | 'channelCorner' | 'channelCornerMirror';

type Receiver = 'channel' | 'castingTable' | 'castingBasin';
type Frames = { frames: number[]; ticks: number };
const model = raw as unknown as BlockModelData & { still: Frames; flow: Frames };
const atlas = png(sheet);
const yaw = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
// TinkerFluids.setupFluids 中 fluidMetal 的十进制 RGB 常量。
const tint = { gold: 0xf6d609, iron: 0xa81212 };

export type MachinePlacement = {
  kind: MachineKind;
  at: readonly [number, number, number];
  facing?: keyof typeof yaw;
  metal?: Png;
  /** 0 为空。容器按 0..1 调液位，龙头和浇注道只分开、关。 */
  fill?: number;
  fluid?: keyof typeof tint;
  into?: Receiver;
};

function frames(uri: string, meta: Frames) {
  const { w, h, px } = png(uri);
  const stride = w * w * 4;
  const tiles = Array.from({ length: h / w }, (_, i) =>
    ({ w, h: w, px: px.subarray(i * stride, (i + 1) * stride) }));
  return (sec: number) => entityTexture(tiles[meta.frames[mod(Math.floor(sec * 20 / meta.ticks), meta.frames.length)]]);
}

const stillAt = frames(molten, model.still);
const flowAt = frames(moving, model.flow);

// BlockCasting.getFlowDepth 和 BlockChannel.getFlowDepth 量的是从接收格顶面向下的距离。
const depth = { castingTable: .125, castingBasin: .725, channel: .53125 };
type Extent = [number, number, number, number, number, number];
type Liquid = { box: Extent; mode: 'pool' | 'stream' | 'surface' | 'still' | 'west' | 'east' | 'sides' };

function contents(kind: MachineKind, level: number, into: Receiver): Liquid[] {
  if (level <= 0) return [];
  const bottom = -depth[into];
  if (kind === 'faucet') {
    // FaucetRenderer 先从北墙引出水平的 4×4 流束，再以 4×2 截面向下。
    return [
      { box: [.375, .375, 0, .625, .625, .375], mode: 'stream' },
      { box: [.375, 0, .375, .625, .625, .5], mode: 'stream' },
      { box: [.375, bottom, .375, .625, 0, .5], mode: 'sides' },
    ];
  }
  if (kind === 'faucetTop') return [
    { box: [.375, 0, .375, .625, 1, .625], mode: 'pool' },
    { box: [.375, bottom, .375, .625, 0, .625], mode: 'pool' },
  ];
  if (kind === 'tank' || kind === 'gauge' || kind === 'window') {
    // TankRenderer 使用 RenderUtil.FLUID_OFFSET 避免与壳体相交。
    return level > .01 ? [{ box: [.005, .005, .005, .995, level - .005, .995], mode: 'pool' }] : [];
  }
  if (kind === 'castingTable' || kind === 'castingBasin') {
    // CastingRenderer.Table 与 Basin 各给一组边界，父类统一乘 0.9995。
    const [low, high, a, b] = (kind === 'castingTable'
      ? [.9375, 1.001, .0625, .9375] : [.25, 1, .125, .875]).map(x => x * .9995);
    return [{ box: [a, low, a, b, lerp(low, high, level), b], mode: 'pool' }];
  }
  if (!kind.startsWith('channel')) return [];
  // ChannelRenderer 水平支路宽 4/16，液面高 7.5/16。下排支路从底孔出液。
  const out: Liquid[] = [];
  const surface = (x: number, z: number, x1: number, z1: number, mode: Liquid['mode']) =>
    out.push({ box: [x, .375, z, x1, .46875, z1], mode });
  const south = kind !== 'channelDown' && kind !== 'channelEnd';
  surface(.375, .375, .625, .625, south ? 'surface' : 'still');
  if (kind === 'channelCorner') surface(0, .375, .375, .625, 'west');
  else if (kind === 'channelCornerMirror') surface(.625, .375, 1, .625, 'east');
  else if (kind !== 'channelStart') surface(.375, 0, .625, .375, 'surface');
  if (south) surface(.375, .625, .625, 1, 'surface');
  if (kind === 'channelDown') {
    out.push({ box: [.375, 0, .375, .625, .125, .625], mode: 'sides' },
      { box: [.375, bottom, .375, .625, 0, .625], mode: 'sides' });
  }
  return out;
}

// 用原版 RenderUtil 的格内 UV 裁取。流动纹理宽 32，每格采样其中的 16 个像素。
const cube = new T.BoxGeometry(1, 1, 1);
function liquidGeometry(volumes: Liquid[]) {
  const positions: number[] = [], uv: number[] = [], normals: number[] = [];
  const still: number[] = [], flow: number[] = [];
  const pos = cube.getAttribute('position'), normal = cube.getAttribute('normal');
  for (const { box: [x0, y0, z0, x1, y1, z1], mode } of volumes) {
    for (const group of cube.groups) {
      const head = cube.index!.getX(group.start);
      const nx = normal.getX(head), ny = normal.getY(head), nz = normal.getZ(head);
      if (mode === 'sides' && ny !== 0) continue;
      if (mode !== 'pool' && mode !== 'stream' && mode !== 'sides' && ny !== 1) continue;
      const fixed = mode === 'still' || (mode === 'pool' && ny !== 0);
      for (let i = group.start; i < group.start + group.count; ++i) {
        const vi = cube.index!.getX(i);
        const x = pos.getX(vi) > 0 ? x1 : x0;
        const y = pos.getY(vi) > 0 ? y1 : y0;
        const z = pos.getZ(vi) > 0 ? z1 : z0;
        (fixed ? still : flow).push(positions.length / 3);
        positions.push(x - .5, y - .5, z - .5);
        normals.push(nx, ny, nz);
        if (fixed) uv.push(x, z);
        else if (mode === 'west') uv.push((z0 + z1 - z) / 2, x / 2);
        else if (mode === 'east') uv.push(z / 2, (1 - x) / 2);
        else if (ny !== 0) uv.push(x / 2, z / 2);
        else {
          // RenderUtil.putATexturedQuad 的北、东面沿反向取 U。
          const u = nz ? (nz < 0 ? x0 + x1 - x : x) : (nx > 0 ? z0 + z1 - z : z);
          uv.push(u / 2, (1 - y) / 2);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex([...still, ...flow]);
  if (still.length) g.addGroup(0, still.length, 0);
  if (flow.length) g.addGroup(still.length, flow.length, 1);
  return g;
}

function LiquidMetal({ kind, fill, into, fluid, sec }: {
  kind: MachineKind; fill: number; into: Receiver; fluid: keyof typeof tint; sec: number;
}) {
  const shape = useMemo(() => liquidGeometry(contents(kind, clamp01(fill), into)), [kind, fill, into]);
  useEffect(() => () => shape.dispose(), [shape]);
  if (!shape.groups.length) return null;
  return <mesh geometry={shape}>
    {[stillAt(sec), flowAt(sec)].map((map, i) =>
      <meshStandardMaterial key={i} attach={'material-' + i} map={map} color={tint[fluid]}
        emissiveMap={map} emissive={tint[fluid]} emissiveIntensity={fluid==='gold'?1.75:2.64} roughness={.62}/>)}
  </mesh>;
}

// 工具台可换材质的部分对应原模型中的 #leg、#legBottom、#bottom。顶面和窄边沿用原纹理。
const plate = model.parts.toolforge;
const onIron = (q: number[]) => model.textures[q[0]].key === 'minecraft:blocks/iron_block';
const forge: BlockModelData = {
  textures: model.textures,
  parts: {
    top: { ...plate, quads: plate.quads.filter(q => !onIron(q)) },
    metal: { ...plate, quads: plate.quads.filter(onIron) },
  },
};

function ForgeMetal({ metal }: { metal: Png }) {
  const replace = useCallback((mat: T.MeshStandardMaterial) => {
    mat.map = mat.emissiveMap = entityTexture(metal);
    mat.emissiveIntensity=.31;
    mat.roughness=.38;mat.metalness=.34;
  }, [metal]);
  return <>
    <BlockModel data={forge} part="top" atlas={atlas}/>
    <BlockModel data={forge} part="metal" atlas={atlas} patch={replace}/>
  </>;
}

function machineSkin(mat:T.MeshStandardMaterial){
  mat.emissiveIntensity=.093;
  mat.roughness=.72;
}
function firebox(mat:T.MeshStandardMaterial){
  mat.emissiveIntensity=1.67;
}
export function Machine({ kind, at, facing = 'south', metal, fill = 0, fluid = 'gold',
  into = 'castingTable', sec = 0 }: MachinePlacement & { sec?: number }) {
  return <group position={[...at]} rotation={[0, yaw[facing], 0]}>
    <group rotation={[-Math.PI / 2, 0, 0]}>
      {kind === 'toolforge' && metal
        ? <ForgeMetal metal={metal}/>
        : <BlockModel data={model} atlas={atlas} part={kind} patch={kind==='controller'||kind==='furnace'?firebox:machineSkin}/>}
    </group>
    {fill > 0 && <LiquidMetal kind={kind} fill={fill} into={into} fluid={fluid} sec={sec}/>}
  </group>;
}

export function Machines({ items, sec = 0 }: { items: readonly MachinePlacement[]; sec?: number }) {
  return <>{items.map((item, i) => <Machine key={i} {...item} sec={sec}/>)}</>;
}
