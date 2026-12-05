// 李樱：照 assets/src/角色/李樱/3D模型/build_li_ying.py（Blender 体素模型 v3）原样搬过来的精细模型，外观以设定图 设定图/李樱/三视图 为准。
// 几何和颜色不是手写的：同目录 李樱体素导出.py 调用那份脚本的体素生成函数，写出资产 体素/李樱（每面四角 + 法线 + 颜色，base64），这里同步建成带顶点色的网格。
// 改模型：改 Blender 脚本 → 重跑导出、按 assets/kits/李樱.toml「生成链」重新入库，这个文件不用动。
// 三个黄铜齿轮（左胸、左肩、左腿外侧）和左臂铜管不是体素：json 的 extras 里是参数，这里建成平滑几何（梯形齿齿轮、沿曲线圆管），用方块堆圆只会有锯齿。
// 没有背包：背面只有背带和胸带交叉。扳手和枯石太刀不在这里：手上、腰上的东西由 handR / handL / hipL 传入。尺寸单位见 骨架.tsx。
// 核对：作品的核对段 核对-角色包（新旧逐像素比）；量比例的是 核对-李樱对照（配套的 李樱对照.py 还在旧项目退役包里）；肘、脖子看 核对-李樱关节。
// 肘弯了以后上臂、前臂合成一根连续地弯（BentArm），头仰俯时头和身子之间补一截脖子（Neck），都是用户 12-05 定的；角是 0 时照原来画，几何一点不变。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rad, smoothstep01 } from '../../engine/core/数学.ts';
import { Ghost } from '../../engine/model/parts.tsx';
import type { Mouth as MouthState } from './口型.ts';
import { Figure, type FigurePose } from './骨架.tsx';
import { type MouthSpec, TalkingMouth } from './嘴.tsx';
import { bend, bendVertex, clipByPlane, type BendJoint, type Triangle, type Vertex } from './弯折.ts';
import { elbowBend, figureJoints, kneeBend } from './皮肤弯肢.tsx';
import raw from 'asset:体素/李樱';

// 配色：Blender 脚本调色板 P 里各部位的基色（取自参考图正对镜头的面），给镜头里的特效、碎屑取色用
export const LIYING = {
  hair: '#30231a',
  hairHi: '#45321f',
  skin: '#cfa07f',
  eye: '#7c0907',
  eyeWhite: '#e0d3cd',
  brow: '#1c0f07',
  jacket: '#373e41',
  jacketDark: '#31383b',
  pants: '#373d3f',
  leather: '#412d21',
  leatherDark: '#33231a',
  brass: '#c89d54',
  lens: '#3e6569',
  copper: '#9a5530',
};

type MatTag = 'cloth' | 'skin' | 'hair' | 'leather' | 'metal' | 'glass' | 'lacquer' | 'emit';
type Chunk = { mat: MatTag; n: number; pos: string; nor: string; col: string };
type PartName = 'head' | 'torso' | 'armR' | 'armL' | 'legR' | 'legL' | 'forearmR' | 'forearmL' | 'shinR' | 'shinL';
type GearSpec = { part: PartName; pos: number[]; dir: number[]; dia: number; thick: number; hub: string | null };
type PipeSpec = { part: PartName; pts: number[][]; r: number; ring?: boolean };
type Extras = {
  gears: GearSpec[];
  pipes: PipeSpec[];
  teeth: number;
  tooth: [number, number]; // 齿根宽、齿顶宽
  hole: number; // 孔半径 / 齿轮半径
  colors: { brass: string; brassLight: string; brassMid: string; copper: string; steel: string };
};
const { extras: EXTRAS, ...parts } = raw as unknown as Record<PartName, Chunk[]> & { extras: Extras };
const DATA = parts as Record<PartName, Chunk[]>;

// 各部位的材质参数，对应 Blender 脚本的 PBR 表。金属度压得很低：场景里没有环境贴图，金属度高了黄铜会发黑
const PBR: Record<MatTag, { rough: number; metal?: number; emissive?: string; emit?: number }> = {
  cloth: { rough: 0.9 },
  skin: { rough: 0.7 },
  hair: { rough: 0.82 },
  leather: { rough: 0.65 },
  metal: { rough: 0.45, metal: 0.15 },
  glass: { rough: 0.15, emissive: '#3e6569', emit: 0.35 },
  lacquer: { rough: 0.5 },
  emit: { rough: 0.5, emissive: '#5fc6bd', emit: 1.5 },
};

const bytes = (b64: string) => {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
};

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// 各镜头都用 NeutralToneMapping，它会从每个像素里减一份"镜面反射底色"（最暗通道 x < 0.08 时减 x − 6.25x²，否则减 0.04）。这里没有环境贴图，
// 深色衣服（夹克线性值只有 0.04）会被压到接近黑，所以在顶点色里先把这份底色加回去：受光系数为 1 的面，出图正好是调色板颜色。
const liftForNeutral = (rgb: [number, number, number]): [number, number, number] => {
  const x = Math.min(...rgb);
  const lift = (x < 0.04 ? 0.4 * Math.sqrt(x) : x + 0.04) - x;
  return [rgb[0] + lift, rgb[1] + lift, rgb[2] + lift];
};

const faceColor = (fc: Uint8Array, face: number) => liftForNeutral([s2l(fc[face * 3] / 255), s2l(fc[face * 3 + 1] / 255), s2l(fc[face * 3 + 2] / 255)]);

// 一块 = 同一材质的一批四边形。每个面四个顶点不共用，法线和颜色整面一致（干净的色块，不插值、不糊）
const chunkGeo = (chunk: Chunk) => {
  const quad = new Float32Array(bytes(chunk.pos).buffer);
  const fn = new Float32Array(bytes(chunk.nor).buffer);
  const fc = bytes(chunk.col);
  const nor = new Float32Array(chunk.n * 12);
  const col = new Float32Array(chunk.n * 12);
  const idx: number[] = [];
  for (let face = 0; face < chunk.n; face++) {
    const rgb = faceColor(fc, face);
    for (let corner = 0; corner < 4; corner++) {
      for (let axis = 0; axis < 3; axis++) {
        nor[face * 12 + corner * 3 + axis] = fn[face * 3 + axis];
        col[face * 12 + corner * 3 + axis] = rgb[axis];
      }
    }
    idx.push(face * 4, face * 4 + 1, face * 4 + 2, face * 4, face * 4 + 2, face * 4 + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
};

const liftHex = (hex: string) => {
  const color = new THREE.Color(hex);
  const [red, green, blue] = liftForNeutral([color.r, color.g, color.b]);
  return new THREE.Color().setRGB(red, green, blue);
};

// ---------- 齿轮：圆环轮体 + 等宽梯形齿 + 中心圆孔，挤出成有厚度的实体，边缘带一点倒角 ----------
// 轮廓全用折线给出（圆按固定边数），不靠 curveSegments 细分：面数可控，6-1-2 每帧要画李樱加几个残影
const CIRCLE_SIDES = 24;
const circle = (path: THREE.Path, radius: number, cw: boolean) => {
  for (let i = 0; i <= CIRCLE_SIDES; i++) {
    const angle = ((cw ? -1 : 1) * i * Math.PI * 2) / CIRCLE_SIDES;
    if (i === 0) path.moveTo(radius * Math.cos(angle), radius * Math.sin(angle));
    else path.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
  }
  return path;
};

const withHole = (shape: THREE.Shape, inner: number) => {
  shape.holes.push(circle(new THREE.Path(), inner, true));
  return shape;
};

const ring = (outer: number, inner: number) => withHole(circle(new THREE.Shape(), outer, false) as THREE.Shape, inner);

// 齿形外轮廓：齿根圆上均布 teeth 个平顶梯形齿（齿根宽 rootW、齿顶宽 tipW），齿间的齿根圆弧用 3 段折线，第一个齿朝本地 +X
const toothed = (tipRadius: number, root: number, inner: number) => {
  const [rootW, tipW] = EXTRAS.tooth;
  const toothCount = EXTRAS.teeth;
  const ar = Math.asin(rootW / 2 / root);
  const at = Math.asin(tipW / 2 / tipRadius);
  const step = (Math.PI * 2) / toothCount;
  const shape = new THREE.Shape();
  const pt = (r: number, a: number) => [r * Math.cos(a), r * Math.sin(a)] as const;
  shape.moveTo(...pt(root, -ar));
  for (let k = 0; k < toothCount; k++) {
    const toothAngle = k * step;
    shape.lineTo(...pt(tipRadius, toothAngle - at));
    shape.lineTo(...pt(tipRadius, toothAngle + at));
    shape.lineTo(...pt(root, toothAngle + ar));
    for (let j = 1; j <= 3; j++) shape.lineTo(...pt(root, toothAngle + ar + ((step - 2 * ar) * j) / 3));
  }
  return withHole(shape, inner);
};

const BEVEL = 0.05;
const extrude = (shape: THREE.Shape, depth: number) => {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * BEVEL,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 1,
  });
  geo.translate(0, 0, BEVEL);
  return geo;
};

type Piece = { geo: THREE.BufferGeometry; color: THREE.Color; metal: number; rough: number; double?: boolean };

// 齿盘（含齿）厚 thick；孔边一圈轴套再高 0.2，颜色暗一档；孔整个凹到安装面，孔底是深色轴心（hub 为空时露出安装面）
const gearPieces = (gear: GearSpec): Piece[] => {
  const radius = gear.dia / 2;
  const hole = radius * EXTRAS.hole;
  const brass = { metal: 0.3, rough: 0.4 };
  const out: Piece[] = [
    { geo: extrude(toothed(radius, radius - 0.5, hole), gear.thick), color: liftHex(EXTRAS.colors.brass), ...brass },
    { geo: extrude(ring(hole + 0.3, hole), gear.thick + 0.2), color: liftHex(EXTRAS.colors.brassMid), ...brass },
  ];
  if (gear.hub) {
    const disc = new THREE.CircleGeometry(hole, CIRCLE_SIDES);
    disc.translate(0, 0, 0.02);
    out.push({ geo: disc, color: liftHex(gear.hub), metal: 0, rough: 0.8 });
  }
  return out;
};

// ---------- 铜管：沿导出的轴线点扫出的圆管，两端用半球封口（也盖住弯肘时上下两段的接缝）；钢箍是粗一圈的短管 ----------
const pipePieces = (pipe: PipeSpec): Piece[] => {
  const pts = pipe.pts.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, Math.max(4, pts.length), pipe.r, 12, false);
  if (pipe.ring) return [{ geo: tube, color: liftHex(EXTRAS.colors.steel), metal: 0.3, rough: 0.35, double: true }];
  const copper = liftHex(EXTRAS.colors.copper);
  const out: Piece[] = [{ geo: tube, color: copper, metal: 0.3, rough: 0.4 }];
  for (const end of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.SphereGeometry(pipe.r, 12, 6);
    cap.translate(end.x, end.y, end.z);
    out.push({ geo: cap, color: copper, metal: 0.3, rough: 0.4 });
  }
  return out;
};

const extraCache = new Map<PartName, { pieces: Piece[]; pos?: number[]; dir?: number[] }[]>();
const partExtras = (name: PartName) => {
  let entries = extraCache.get(name);
  if (!entries) {
    entries = [
      ...EXTRAS.gears.filter((g) => g.part === name).map((g) => ({ pieces: gearPieces(g), pos: g.pos, dir: g.dir })),
      ...EXTRAS.pipes.filter((p) => p.part === name).map((p) => ({ pieces: pipePieces(p) })),
    ];
    extraCache.set(name, entries);
  }
  return entries;
};

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const ExtraItems: React.FC<{ items: readonly { pieces: Piece[]; pos?: number[]; dir?: number[] }[] }> = ({ items }) => {
  const ghost = useContext(Ghost);
  return (
    <>
      {items.map((it, i) => (
        <group
          key={i}
          position={(it.pos ?? [0, 0, 0]) as [number, number, number]}
          quaternion={it.dir ? new THREE.Quaternion().setFromUnitVectors(Z_AXIS, new THREE.Vector3(...it.dir)) : undefined}
        >
          {it.pieces.map((pc, j) => (
            <mesh key={j} geometry={pc.geo} castShadow={!ghost} receiveShadow={!ghost}>
              {ghost ? (
                <meshBasicMaterial color={ghost.color} transparent opacity={ghost.opacity} depthWrite={false} />
              ) : (
                <meshStandardMaterial color={pc.color} metalness={pc.metal} roughness={pc.rough} side={pc.double ? THREE.DoubleSide : THREE.FrontSide} />
              )}
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
};
const Extras: React.FC<{ name: PartName }> = ({ name }) => <ExtraItems items={useMemo(() => partExtras(name), [name])} />;

const geoCache = new Map<PartName, { mat: MatTag; geo: THREE.BufferGeometry }[]>();
const partGeos = (name: PartName) => {
  let geos = geoCache.get(name);
  if (!geos) {
    geos = DATA[name].map((c) => ({ mat: c.mat, geo: chunkGeo(c) }));
    geoCache.set(name, geos);
  }
  return geos;
};

const VoxelMesh: React.FC<{ mat: MatTag; geo: THREE.BufferGeometry }> = ({ mat, geo }) => {
  const ghost = useContext(Ghost);
  const pbr = PBR[mat];
  return (
    <mesh geometry={geo} castShadow={!ghost} receiveShadow={!ghost}>
      {ghost ? (
        <meshBasicMaterial color={ghost.color} transparent opacity={ghost.opacity} depthWrite={false} />
      ) : (
        <meshStandardMaterial
          vertexColors
          roughness={pbr.rough}
          metalness={pbr.metal ?? 0}
          emissive={pbr.emissive ?? '#000000'}
          emissiveIntensity={pbr.emit ?? 0}
          // 金属件（护腕翻边上的黄铜块、护目镜框）贴在皮带上，导出时两份体素各出各的面，有几块面和皮带的面同一平面，互相抢着画（6-古城无声 383、384 手套后面一帧一样）：往镜头让一点，平面重叠处总是金属在上
          {...(mat === 'metal' ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } : {})}
        />
      )}
    </mesh>
  );
};

const Part: React.FC<{ name: PartName }> = ({ name }) => {
  const geos = useMemo(() => partGeos(name), [name]);
  return (
    <>
      {geos.map(({ mat, geo }) => (
        <VoxelMesh key={mat} mat={mat} geo={geo} />
      ))}
      <Extras name={name} />
    </>
  );
};

// ---------- 会弯的胳膊（用户 12-05：「手肘还是要求自然弯曲的」）：上臂、前臂的面合成一根，用 弯折.ts 按骨架的肘角整段连续地弯，画在上臂插槽里，前臂插槽不画 ----------
// 弯法、关节位置同 皮肤弯肢.tsx（追兵两人）：下段绕的铰链就是骨架的肘，手里的东西（handR / handL 插槽）和弯过去的前臂、手对得上。
// 插槽坐标（肢体沿 −Z、前 +Y）和弯折坐标（y 顺着肢体往下、z 往后）互换：(x, y, z)弯 = (−x, −z, −y)插槽，是个转动，换回去是同一个式子。
// 顶点颜色借弯折的贴图坐标那一格带过去（弯折照插值带，一个面三个角颜色一样，插出来不变）。
const toBendFrame = (v: readonly number[]): number[] => [-v[0]!, -v[2]!, -v[1]!];
const BEND_TO_SLOT = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
// 前臂的面在肘插槽里，肘在肩下 4 像素（骨架.tsx 的 ELBOW、导出脚本的 ELBOW_Z）；小腿的面在膝插槽里，膝在髋下 6 像素（骨架.tsx 的 THIGH、导出脚本的 KNEE_Z）
const ELBOW_DROP = 4;
const KNEE_DROP = 6;
type ArmSide = 'R' | 'L';

const limbTriangleCache = new Map<PartName, { mat: MatTag; triangles: Triangle[] }[]>();
/** 一根肢体（上段 + 下移到上段坐标的下段）按材质分好的三角，弯折坐标。导出脚本在肘、膝把肢体切开时两半各封了口（上段底、下段顶，两边都是 4×4 的布面），合成一根后在肢体里面，去掉：留着弯过去会在肘窝、膝窝里冒出一片 */
const limbTriangles = (upperPart: PartName, lowerPart: PartName, drop: number) => {
  const cached = limbTriangleCache.get(upperPart);
  if (cached) return cached;
  const byMat = new Map<MatTag, Triangle[]>();
  const halves = [
    { part: upperPart, drop: 0, capZ: -drop, capNormal: -1 },
    { part: lowerPart, drop, capZ: 0, capNormal: 1 },
  ];
  for (const { part, drop, capZ, capNormal } of halves)
    for (const chunk of DATA[part]) {
      const quad = new Float32Array(bytes(chunk.pos).buffer);
      const fn = new Float32Array(bytes(chunk.nor).buffer);
      const fc = bytes(chunk.col);
      const list = byMat.get(chunk.mat) ?? [];
      byMat.set(chunk.mat, list);
      for (let face = 0; face < chunk.n; face++) {
        const corners = [0, 1, 2, 3].map((c) => [quad[face * 12 + c * 3]!, quad[face * 12 + c * 3 + 1]!, quad[face * 12 + c * 3 + 2]! - drop]);
        const normal = [fn[face * 3]!, fn[face * 3 + 1]!, fn[face * 3 + 2]!];
        if (normal[2] === capNormal && corners.every((p) => p[2] === capZ - drop)) continue;
        const color = faceColor(fc, face);
        const n = toBendFrame(normal);
        const [a, b, c, d] = corners.map((p): Vertex => ({ p: toBendFrame(p), uv: color, n }));
        list.push([a!, b!, c!], [a!, c!, d!]);
      }
    }
  const out = [...byMat].map(([mat, triangles]) => ({ mat, triangles }));
  limbTriangleCache.set(upperPart, out);
  return out;
};
const armTriangles = (side: ArmSide) => limbTriangles(`arm${side}`, `forearm${side}`, ELBOW_DROP);

const bentGeometry = (triangles: readonly Triangle[]) => {
  const count = triangles.length * 3;
  const [positions, normals, colors] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 3)];
  let k = 0;
  for (const triangle of triangles)
    for (const v of triangle) {
      const length = Math.hypot(v.n[0]!, v.n[1]!, v.n[2]!) || 1;
      positions.set(v.p, k * 3);
      normals.set([v.n[0]! / length, v.n[1]! / length, v.n[2]! / length], k * 3);
      colors.set(v.uv, k * 3);
      k++;
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
};

// ---------- 肩（用户 12-05 看 1034 帧：「手臂和肩膀这边完全不贴合，错开太多……改人物使得身体不再是完全长方体，而是能随动作扭转变形」） ----------
// 骨架的肩点在上臂顶下 2 像素，上臂整块绕它转，关节以上那 2 像素一转就翘出躯干。改成肩也连续地弯：上臂顶面跟着躯干不动，往下到关节以下 2 像素渐渐转到胳膊的朝向，
// 再往下整块跟着胳膊，所以手、手里的刀（骨架的 handMatrix）照原样，戏不受影响。
// 胳膊的转动拆成绕肢体自转（扭）和把肢体从下垂摆到现在朝向的最短转动（摆）：扭沿这一段渐渐加上去，摆转到 弯折.ts 的铰链方向用 bend 弯（同肘、膝）。
// 这一段弯好落在躯干坐标里（肩关节不转），乘肩关节转动的逆放回上臂插槽，在关节以下 2 像素处和跟着胳膊的那截接上；肘的弯曲区正好从这里开始，两段各弯各的
const SHOULDER_JOINT = { cut: 0, hingeZ: 0, halfWidth: 2 } as const satisfies BendJoint;
const SHOULDER_END = SHOULDER_JOINT.cut + SHOULDER_JOINT.halfWidth;
// 上臂插槽的变换同 骨架.tsx 的 joint：肩点 (±6, 0, 22)，先绕竖轴转 armYaw，再 rotation [arm, roll, 0, 'YXZ']（左臂 roll 取反）
const armMatrix = (pose: FigurePose, side: ArmSide) => {
  const [x, angle, roll, yaw] = side === 'R' ? [6, pose.armR, pose.armRRoll, pose.armRYaw ?? 0] : [-6, pose.armL, -pose.armLRoll, pose.armLYaw ?? 0];
  return new THREE.Matrix4()
    .makeTranslation(x, 0, 22)
    .multiply(new THREE.Matrix4().makeRotationZ(rad(yaw)))
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(angle), rad(roll), 0, 'YXZ')));
};
type ShoulderMotion = { inverse: THREE.Matrix4; swing: number; axis: number; twist: number };
/** 肩关节的转动（插槽坐标）拆成摆和扭：swing 摆角、axis 摆轴在水平面上的方位角、twist 绕竖轴（下垂时的肢体）的扭角；inverse 是整个转动的逆 */
const shoulderMotion = (pose: FigurePose, side: ArmSide): ShoulderMotion => {
  const rotation = new THREE.Matrix4().extractRotation(armMatrix(pose, side));
  const down = new THREE.Vector3(0, 0, -1);
  const pointing = down.clone().transformDirection(rotation);
  const axis = new THREE.Vector3().crossVectors(down, pointing);
  const swing = Math.atan2(axis.length(), down.dot(pointing));
  if (axis.lengthSq() < 1e-12) axis.set(1, 0, 0);
  else axis.normalize();
  const twist = new THREE.Matrix4().makeRotationAxis(axis, swing).invert().multiply(rotation);
  const x = new THREE.Vector3(1, 0, 0).transformDirection(twist);
  return { inverse: rotation.clone().invert(), swing, axis: Math.atan2(axis.y, axis.x), twist: Math.atan2(x.y, x.x) };
};
// 弯折坐标里绕肢体（y 轴）转，等于插槽里绕 Z 转 angle
const turnAboutLimb = (v: readonly number[], angle: number): number[] => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [v[0]! * c - v[2]! * s, v[1]!, v[0]! * s + v[2]! * c];
};
/** 肩这一段的弯法（弯折坐标，原点在肩点）：before 把扭渐渐加上、摆轴转到铰链方向；params 给 bend / bendVertex；after 转回来，乘肩关节转动的逆回到上臂插槽 */
const shoulderStages = (m: ShoulderMotion) => {
  const zoneStart = SHOULDER_JOINT.cut - SHOULDER_JOINT.halfWidth;
  const before = (v: Vertex): Vertex => {
    const turn = m.twist * smoothstep01((v.p[1]! - zoneStart) / (2 * SHOULDER_JOINT.halfWidth)) - m.axis;
    return { p: turnAboutLimb(v.p, turn), uv: v.uv, n: turnAboutLimb(v.n, turn) };
  };
  const e = new THREE.Matrix4().multiplyMatrices(BEND_TO_SLOT, m.inverse).multiply(BEND_TO_SLOT).elements;
  const back = (v: readonly number[]) => [e[0]! * v[0]! + e[4]! * v[1]! + e[8]! * v[2]!, e[1]! * v[0]! + e[5]! * v[1]! + e[9]! * v[2]!, e[2]! * v[0]! + e[6]! * v[1]! + e[10]! * v[2]!];
  const after = (v: Vertex): Vertex => ({ p: back(turnAboutLimb(v.p, m.axis)), uv: v.uv, n: back(turnAboutLimb(v.n, m.axis)) });
  return { before, after, params: { ...SHOULDER_JOINT, angle: -m.swing } };
};
const shoulderTriangles = (triangles: readonly Triangle[], m: ShoulderMotion): Triangle[] => {
  const { before, after, params } = shoulderStages(m);
  const { upper, lower } = bend(
    triangles.map((t): Triangle => [before(t[0]), before(t[1]), before(t[2])]),
    params,
  );
  return [...upper, ...lower].map((t): Triangle => [after(t[0]), after(t[1]), after(t[2])]);
};
/** 关节以下跟着胳膊的那截：摆角过了 90° 时它靠肩弯内侧的料会吃进肩那一段，而肩那一段在接口处已经照 bend 裁过，接口会裂一道缝透出背景。
 *  照 bend 对区尾以下那段的裁法（转回去的角平分面，在摆轴转到铰链方向的坐标里）裁掉，两段的口对得上；摆角不到 90° 时裁不到胳膊本身 */
const clipShoulderInside = (triangles: readonly Triangle[], m: ShoulderMotion): Triangle[] => {
  if (!m.swing) return [...triangles];
  const turn = m.twist - m.axis;
  const turned = (list: readonly Triangle[], angle: number) =>
    list.map((t): Triangle => [t[0], t[1], t[2]].map((v) => ({ p: turnAboutLimb(v.p, angle), uv: v.uv, n: turnAboutLimb(v.n, angle) })) as unknown as Triangle);
  const half = -m.swing / 2;
  return turned(clipByPlane(turned(triangles, turn), { ny: Math.cos(half), nz: -Math.sin(half), d: 0 }, 1), -turn);
};
const armPieceCache = new Map<ArmSide, { mat: MatTag; top: Triangle[]; rest: Triangle[] }[]>();
/** 在关节以下 2 像素切一刀：上面一截走肩的弯法，下面跟着胳膊（肘照旧弯）。正好躺在刀口上的面（皮带、护腕的上下沿）只归下面，免得两边各一份 */
const armPieces = (side: ArmSide) => {
  let pieces = armPieceCache.get(side);
  if (!pieces) {
    const plane = { ny: 1, nz: 0, d: SHOULDER_END };
    const onPlane = (t: Triangle) => t.every((v) => Math.abs(v.p[1]! - SHOULDER_END) < 1e-7);
    pieces = armTriangles(side).map(({ mat, triangles }) => ({ mat, top: clipByPlane(triangles.filter((t) => !onPlane(t)), plane, -1), rest: clipByPlane(triangles, plane, 1) }));
    armPieceCache.set(side, pieces);
  }
  return pieces;
};
type ArmPointMap = (p: readonly number[], dir?: readonly number[]) => { p: number[]; dir: number[] };
/** 上臂插槽里的一点（挂件的位置、朝向）弯过去在哪：肩那一段按肩的弯法，往下按肘 */
const armPointMap = (m: ShoulderMotion, elbowAngle: number): ArmPointMap => {
  const { before, after, params } = shoulderStages(m);
  const [shoulder, elbow] = [bendVertex(params), bendVertex({ ...figureJoints.elbow, angle: elbowAngle })];
  return (p, dir = [0, 0, 0]) => {
    const v: Vertex = { p: toBendFrame(p), uv: [], n: toBendFrame(dir) };
    const out = v.p[1]! < SHOULDER_END ? after(shoulder(before(v))) : elbow(v);
    return { p: toBendFrame(out.p), dir: toBendFrame(out.n) };
  };
};

// 左臂铜管：导出时在肘切成上下两段各挂一节，这里接回一根（前臂那段下移到肩坐标），轴线上的点按同一个弯法（肩、肘）挪过去再扫管，弯完还是一根顺的管；钢箍同样挪
const bentPipeItems = (side: ArmSide, map: ArmPointMap) => {
  const bendPoint = (p: readonly number[]) => map(p).p;
  const [upper, lower] = [`arm${side}`, `forearm${side}`];
  const pipes = EXTRAS.pipes.filter((p) => !p.ring && (p.part === upper || p.part === lower));
  const items: { pieces: Piece[] }[] = [];
  if (pipes.length) {
    const top = pipes.find((p) => p.part === upper);
    const bottom = pipes.find((p) => p.part === lower);
    const pts = [...(top?.pts ?? []), ...(bottom?.pts ?? []).slice(top ? 1 : 0).map((p) => [p[0]!, p[1]!, p[2]! - ELBOW_DROP])];
    items.push({ pieces: pipePieces({ part: upper as PartName, pts: pts.map(bendPoint), r: (top ?? bottom)!.r }) });
  }
  for (const ring of EXTRAS.pipes.filter((p) => p.ring && (p.part === upper || p.part === lower))) {
    const drop = ring.part === lower ? ELBOW_DROP : 0;
    items.push({ pieces: pipePieces({ ...ring, pts: ring.pts.map((p) => bendPoint([p[0]!, p[1]!, p[2]! - drop])) }) });
  }
  return items;
};

const BentArm: React.FC<{ side: ArmSide; elbow: number; pose: FigurePose }> = ({ side, elbow, pose }) => {
  const angle = elbowBend(elbow);
  const [swingAngle, roll, yaw] = side === 'R' ? [pose.armR, pose.armRRoll, pose.armRYaw ?? 0] : [pose.armL, pose.armLRoll, pose.armLYaw ?? 0];
  // 只有这只胳膊的三个角影响肩的弯法
  const motion = useMemo(() => shoulderMotion(pose, side), [side, swingAngle, roll, yaw]); // eslint-disable-line react-hooks/exhaustive-deps
  const meshes = useMemo(
    () =>
      armPieces(side).map(({ mat, top, rest }) => {
        const { upper, lower } = bend(clipShoulderInside(rest, motion), { ...figureJoints.elbow, angle });
        return { mat, geo: bentGeometry([...shoulderTriangles(top, motion), ...upper, ...lower]) };
      }),
    [side, angle, motion],
  );
  useEffect(() => () => meshes.forEach((m) => m.geo.dispose()), [meshes]);
  const map = useMemo(() => armPointMap(motion, angle), [motion, angle]);
  const pipes = useMemo(() => bentPipeItems(side, map), [side, map]);
  useEffect(() => () => pipes.forEach((it) => it.pieces.forEach((pc) => pc.geo.dispose())), [pipes]);
  // 左肩外侧的齿轮：盘心、盘面朝向跟着肩那一段弯过去（齿轮本身不弯）
  const gears = useMemo(
    () =>
      partExtras(`arm${side}`)
        .filter((it) => it.dir)
        .map((it) => {
          const { p, dir } = map(it.pos!, it.dir!);
          return { pieces: it.pieces, pos: p, dir };
        }),
    [side, map],
  );
  return (
    <>
      <group matrix={BEND_TO_SLOT} matrixAutoUpdate={false}>
        {meshes.map(({ mat, geo }) => (
          <VoxelMesh key={mat} mat={mat} geo={geo} />
        ))}
      </group>
      <ExtraItems items={pipes} />
      <ExtraItems items={gears} />
    </>
  );
};

// ---------- 会弯的腿（用户 12-05 看 6-风矢借道 收刀那一镜：「这膝盖这边怎么还是不连续的？」）：大腿、小腿合成一根，按骨架的膝角往后连续地弯，画在大腿插槽里，小腿插槽不画 ----------
// 弯法同上面的胳膊，关节同 皮肤弯肢.tsx 的 knee（膝在髋下 6 像素，弯曲区上下各 2 像素）。腿上的皮带、靴子是体素面，跟着弯；
// 左大腿外侧的齿轮（中心在髋下 3.25、半径 2）最低的齿尖伸进弯曲区 1.25 像素，盘面贴着腿外侧、腿外侧弯的时候只在自己那个平面里挪，戳不出来，不弯，照原样挂在大腿插槽
const BentLeg: React.FC<{ side: ArmSide; knee: number }> = ({ side, knee }) => {
  const angle = kneeBend(knee);
  const meshes = useMemo(
    () =>
      limbTriangles(`leg${side}`, `shin${side}`, KNEE_DROP).map(({ mat, triangles }) => {
        const { upper, lower } = bend(triangles, { ...figureJoints.knee, angle });
        return { mat, geo: bentGeometry([...upper, ...lower]) };
      }),
    [side, angle],
  );
  useEffect(() => () => meshes.forEach((m) => m.geo.dispose()), [meshes]);
  return (
    <>
      <group matrix={BEND_TO_SLOT} matrixAutoUpdate={false}>
        {meshes.map(({ mat, geo }) => (
          <VoxelMesh key={mat} mat={mat} geo={geo} />
        ))}
      </group>
      <Extras name={`leg${side}`} />
    </>
  );
};

// ---------- 脖子：头仰俯时头底和身子顶之间张开一道楔形的缝，低机位、侧面能透过去看到背景（用户 12-05 看 6-迫击炮 519：「头和身体有这么大的缝很诡异」） ----------
// 补一截肤色的脖子：底面四角跟着身子（躯干插槽，插进身子顶 0.25），顶面四角跟着头（插进头底 1.5），头一仰一歪脖子跟着斜拉，缝里露的是脖子。
// 截面 5 × 3.3 像素：比领口（宽 4、凹进夹克 0.25）宽一点，前沿在领口凹面后面，静止和只左右转头时整个藏在头和身子里（Agent 12-05 按仰俯 ±45°、转头 ±45° 逐点量过：
// 只转头时一点不露，仰俯转头都到 45° 时最多戳出 0.06 像素）。头不仰不俯时头底贴着身子顶，没有缝，不画
const NECK = { halfWidth: 2.5, front: 1.6, back: 1.7, intoTorso: 0.25, intoHead: 1.5 };
const NECK_SKIN = liftHex('#C49377');
const neckGeometry = (headPitch: number, headYaw: number) => {
  // 头的转法同 骨架.tsx 头那组：颈点 (0, 0, 24)，rotation [headPitch, 0, headYaw, 'ZXY']
  const head = new THREE.Matrix4().makeTranslation(0, 0, 24).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(headPitch), 0, rad(headYaw), 'ZXY')));
  const ring = [
    [-NECK.halfWidth, -NECK.back],
    [NECK.halfWidth, -NECK.back],
    [NECK.halfWidth, NECK.front],
    [-NECK.halfWidth, NECK.front],
  ] as const;
  const bottom = ring.map(([x, y]) => new THREE.Vector3(x, y, 24 - NECK.intoTorso));
  const top = ring.map(([x, y]) => new THREE.Vector3(x, y, NECK.intoHead).applyMatrix4(head));
  const positions: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (const v of [bottom[i]!, bottom[j]!, top[j]!, bottom[i]!, top[j]!, top[i]!]) positions.push(v.x, v.y, v.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.computeVertexNormals();
  return geo;
};
const Neck: React.FC<{ headPitch: number; headYaw: number }> = ({ headPitch, headYaw }) => {
  const ghost = useContext(Ghost);
  const geo = useMemo(() => neckGeometry(headPitch, headYaw), [headPitch, headYaw]);
  useEffect(() => () => geo.dispose(), [geo]);
  // 残影是半透明、不写深度的，藏在头和身子里的脖子会透出来一道，残影不画
  if (ghost) return null;
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={NECK_SKIN} roughness={PBR.skin.rough} />
    </mesh>
  );
};
// 头仰俯时头侧面（x = ±4）转到身子侧面同一平面上，下巴、后脑插进身子的那一截两面互相抢着画（6-古城无声 383、384 头和肩交界那道缝一帧有一帧没）：
// 仰俯时头在 x、y 上往里缩 0.025 像素，身子的面在外面。不仰不俯时两面不重叠，照原样
const HEAD_INSET: [number, number, number] = [1 - 0.025 / 4, 1 - 0.025 / 4, 1];

// ---------- 说话的嘴（台词口型 口型.ts，画法见 嘴.tsx） ----------
// 脸上那道嘴（Blender 脚本的 MOUTH，颜色 P.mouth）在头插槽里是 x ±0.625、z 0.875～1.125，脸贴面在 y = 4.02、1/16 像素一格。
// 说话时先用肤色盖掉它，再按口型画；闭嘴那道线和它一样大。张到最大 0.625 高，下沿离下巴还有 0.5（用户 10-15 要小一点）
const MOUTH: MouthSpec = {
  cell: 1 / 16,
  w: 1.25,
  h: 0.625,
  closedW: 1.25,
  closedH: 0.25,
  colors: { lip: liftHex('#855847'), inside: liftHex('#5a2b27'), tongue: liftHex('#a8645c') },
};
const MOUTH_TOP = 1.125;
const FACE_SKIN = liftHex('#CFA07F');
const Mouth: React.FC<{ mouth: MouthState }> = ({ mouth }) => {
  const ghost = useContext(Ghost);
  if (ghost) return null;
  return (
    <>
      <mesh position={[0, 4.025, MOUTH_TOP - MOUTH.closedH / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[MOUTH.closedW, MOUTH.closedH]} />
        <meshStandardMaterial color={FACE_SKIN} roughness={PBR.skin.rough} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
      </mesh>
      {/* 嘴.tsx 的几何朝 +Z、往 −Y 张，转成朝 +Y（脸的正面）、往 −Z 张 */}
      <group position={[0, 4.03, MOUTH_TOP]} rotation={[Math.PI / 2, Math.PI, 0]}>
        <TalkingMouth mouth={mouth} spec={MOUTH} />
      </group>
    </>
  );
};

// handR / handL：手里拿的东西（握持点坐标系）；hipL：挂在左腰的东西（刀鞘），跟着髋、不跟胸扭转；嘴：说话时的口型（见 口型.ts）
export const LiYing: React.FC<{ pose: FigurePose; handR?: React.ReactNode; handL?: React.ReactNode; hipL?: React.ReactNode; mouth?: MouthState }> = ({ pose, handR, handL, hipL, mouth: mouth }) => {
  const [elbowR, elbowL] = [pose.elbowR ?? 0, pose.elbowL ?? 0];
  const [kneeR, kneeL] = [pose.kneeR ?? 0, pose.kneeL ?? 0];
  const bentR = !!(elbowR || pose.armR || pose.armRRoll || pose.armRYaw);
  const bentL = !!(elbowL || pose.armL || pose.armLRoll || pose.armLYaw);
  const tilted = pose.headPitch !== 0;
  const head = (
    <>
      <Part name="head" />
      {mouth && <Mouth mouth={mouth} />}
    </>
  );
  return (
    <Figure
      pose={pose}
      // 玩家模型 32 像素高，游戏里按 0.9375 倍渲染，实际 1.875 格（碰撞箱才是 1.8）。李樱的身体就是史蒂夫的标准尺寸（头 8、身 12、腿 12）
      height={1.875}
      head={tilted ? <group scale={HEAD_INSET}>{head}</group> : head}
      torso={
        <>
          <Part name="torso" />
          {tilted && <Neck headPitch={pose.headPitch} headYaw={pose.headYaw} />}
        </>
      }
      // 左腰挂点：刀鞘等挂件
      hip={<group position={[-5.3, 1.6, 12.6]}>{hipL}</group>}
      // 胳膊动了（肩转、肘弯）画整根会弯的胳膊（前臂插槽空着）；垂着不动照原来上臂、前臂两块画
      armR={bentR ? <BentArm side="R" elbow={elbowR} pose={pose} /> : <Part name="armR" />}
      armL={bentL ? <BentArm side="L" elbow={elbowL} pose={pose} /> : <Part name="armL" />}
      legR={kneeR ? <BentLeg side="R" knee={kneeR} /> : <Part name="legR" />}
      legL={kneeL ? <BentLeg side="L" knee={kneeL} /> : <Part name="legL" />}
      forearmR={bentR ? undefined : <Part name="forearmR" />}
      forearmL={bentL ? undefined : <Part name="forearmL" />}
      shinR={kneeR ? undefined : <Part name="shinR" />}
      shinL={kneeL ? undefined : <Part name="shinL" />}
      handR={handR}
      handL={handL}
    />
  );
};
