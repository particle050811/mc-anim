// 护甲那层壳的几何：从亚波伦的模型挑出衣服那些骨骼，每个方盒往外鼓一点，贴图按静止位置投影，1 贴图像素 = 1 模型像素。
// 沿用模型自己的 UV 不行：她的贴图是一小块一小块拼的，电路纹会碎成一身噪点。骨骼、转角、名字都不动，本体的姿势表和弯曲链直接能用。
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { boneGeometry } from '@engine/model/基岩骨骼.ts';
import type { BedrockBone, BedrockCube, BedrockModel } from '@engine/model/基岩模型.tsx';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';

type Shape = Omit<BedrockModel, 'texture'>;
/** 护甲贴图 apostle_aura 的宽高（像素） */
export const weaveSize = [64, 128] as const;
/** 罩这些骨骼和它们的子孙：躯干、胸、披风和身前长带、两臂连袖、两腿连靴、袍子。帽子见 hatShell。脸和头发不罩，哈欠、呲牙都靠脸；光环、手里的杖原版也不罩 */
const worn = new Set(['UpperBody2', 'pifeng', 'Breast', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg', 'Skirt']);
/** 手也不罩：前臂骨骼里往下伸得最长的那块是手，其余是袖子。呲牙那镜两手贴着脸，手上有纹就看不出是手（主 Agent 12-23 看样定） */
const isHand = (b: BedrockBone, c: BedrockCube) => b.name.endsWith('ForeArm') && c.origin[1] === Math.min(...b.cubes!.map((x) => x.origin[1]));
/** 往外鼓几个模型像素：贴着皮肤画会和衣服抢深度 */
const inflate = 0.3;
/** 壳自己也有好些块落在同一个平面上（领口横条和 V 领、袖口里侧、袍子侧片），会互相抢深度，花成一片网点：后放的那块一档一档再往外鼓这么多，直到和谁都不共面 */
const apart = 0.03;
/** 薄板的边不画：不到 1.2 像素宽的面上只剩碎点。量的是方盒自己缩完以后的厚度，披风和胸前的带子名义上 2.5、缩掉 1 只剩 0.5。成对的面一起少，方盒中心不变，弯曲链的轴不会偏 */
const thin = 1.2;

/** 方盒往外鼓 out，贴图跟着鼓出去的边一起铺，不拉宽：同一个平面上前后两节的纹才接得上 */
const project = (c: BedrockCube, out: number): BedrockCube => {
  const [ox, oy, oz] = c.origin, [sx, sy, sz] = c.size, top = -(oy + sy), own = c.inflate ?? 0, e = own + out, uv: Exclude<BedrockCube['uv'], [number, number]> = {};
  const face = (name: keyof typeof uv, u: number, v: number, w: number, h: number) => { if (Math.min(w, h) + 2 * own >= thin) uv[name] = { uv: [u - e, v - e], uv_size: [w + 2 * e, h + 2 * e] }; };
  face('north', ox, top, sx, sy);
  face('south', -(ox + sx), top, sx, sy);
  face('east', -(oz + sz), top, sz, sy);
  face('west', oz, top, sz, sy);
  face('up', ox, -(oz + sz), sx, sz);
  face('down', ox, oz, sx, sz);
  return { ...c, uv, inflate: e };
};

/** 静止姿势里的一个面 */
type Side = { plane: THREE.Plane; box: THREE.Box3; corners: THREE.Vector3[] };
const sidesOf = (bone: BedrockBone, cube: BedrockCube, place: THREE.Matrix4): Side[] => {
  const p = boneGeometry({ ...bone, cubes: [cube] }, ...weaveSize)?.getAttribute('position');
  return Array.from({ length: (p?.count ?? 0) / 4 }, (_, i) => {
    const corners = [0, 1, 2, 3].map((k) => new THREE.Vector3().fromBufferAttribute(p!, 4 * i + k).applyMatrix4(place));
    return { plane: new THREE.Plane().setFromCoplanarPoints(corners[0]!, corners[1]!, corners[2]!), box: new THREE.Box3().setFromPoints(corners).expandByScalar(apart / 2), corners };
  });
};
/** 两个面共面又叠着。四角都重合的不算：袍子侧片有三份原样叠着，纹也一样，谁盖谁都看不出 */
const clash = (a: Side, b: Side) => Math.abs(a.plane.normal.dot(b.plane.normal)) > 0.9995 && a.box.intersectsBox(b.box) && b.corners.every((p) => Math.abs(a.plane.distanceToPoint(p)) < 0.9 * apart)
  && !b.corners.every((p, k) => p.distanceTo(a.corners[k]!) < 1e-3);

/** 从她的模型做出壳。弯曲链和几何都按模型对象缓存，所以只在模块里做一次 */
export const armorModel = (source: Shape): Shape => {
  const byName = new Map(source.bones.map((b) => [b.name, b]));
  const covered = (bone: BedrockBone) => {
    for (let b: BedrockBone | undefined = bone; b; b = byName.get(b.parent ?? '')) if (worn.has(b.name)) return !bone.name.startsWith('ysmGlow');
    return false;
  };
  const placed: Side[] = [];
  const cover = (bone: BedrockBone, cube: BedrockCube, place: THREE.Matrix4): BedrockCube => {
    for (let out = inflate; ; out += apart) {
      const shell = project(cube, out), sides = sidesOf(bone, shell, place);
      if (sides.some((s) => placed.some((p) => clash(p, s)))) continue;
      placed.push(...sides);
      return shell;
    }
  };
  const bones = source.bones.map((b): BedrockBone => {
    if (!b.cubes || !covered(b)) return { ...b, cubes: undefined, quads: undefined };
    const place = boneMatrixTable(source.bones, [b.name])(b.name);
    return { ...b, cubes: b.cubes.filter((c) => !isHand(b, c)).map((c) => cover(b, c, place)) };
  });
  return { texW: weaveSize[0], texH: weaveSize[1], bones };
};

/** 帽子的骨骼，和它的轴心（模型文件里的坐标，X 已取负） */
export const hatBone = 'mao';
const pivot = [1.31959, 37.78377, 0.5] as const;
/** 帽子的壳：帽冠一圈、帽顶、帽檐上下两片，挂在 hatBone 上，单位是模型像素。原来是一片片薄板拼的圆，照方盒铺会碎，所以另做圆筒 */
export const hatShell = (): THREE.BufferGeometry => {
  const pos: number[] = [], uv: number[] = [], sides = 32, crown = 5.15, brim = 8.75, [cx, cz] = [-0.08, 0.5];
  type Corner = readonly [x: number, y: number, z: number, u: number, v: number];
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => { for (const p of [a, b, c, a, c, d]) { pos.push(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]); uv.push(p[3] / weaveSize[0], p[4] / weaveSize[1]); } };
  for (let i = 0; i < sides; i++) {
    // 从脑后转一圈：接缝留在背后
    const [a, b] = [i, i + 1].map((k) => (k / sides - 0.5) * 2 * Math.PI) as [number, number];
    const wall = (t: number, y: number): Corner => [cx + Math.sin(t) * crown, y, cz - Math.cos(t) * crown, t * crown, -y];
    const flat = (t: number, r: number, y: number): Corner => { const x = Math.sin(t) * r, z = -Math.cos(t) * r; return [cx + x, y, cz + z, x, z]; };
    quad(wall(a, 44.6), wall(b, 44.6), wall(b, 41), wall(a, 41));
    for (const [y, r0, r1] of [[44.6, 0, crown], [41.12, crown, brim], [40.2, crown * 0.9, brim]] as const) quad(flat(a, r0, y), flat(b, r0, y), flat(b, r1, y), flat(a, r1, y));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  return g;
};

/** 壳上随便挑的一点：在哪根骨骼上、骨骼坐标里的位置和朝外的方向 */
export type ShellPoint = { bone: string; at: THREE.Vector3; out: THREE.Vector3 };
/** 按面积在壳上撒 count 个点：剥落的碎片从这些地方飞出去 */
export const shellPoints = (shell: Shape, count: number, seed: number): ShellPoint[] => {
  type Tri = { bone: string; corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; upTo: number };
  const tris: Tri[] = [], cross = new THREE.Vector3();
  let area = 0;
  for (const bone of shell.bones) {
    const g = boneGeometry(bone, shell.texW, shell.texH), p = g?.getAttribute('position'), index = g?.getIndex();
    for (let i = 0; p && index && i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i + k))) as Tri['corners'];
      area += cross.subVectors(corners[1], corners[0]).cross(new THREE.Vector3().subVectors(corners[2], corners[0])).length() / 2;
      tris.push({ bone: bone.name, corners, upTo: area });
    }
    g?.dispose();
  }
  const rand = mulberry32(seed);
  return Array.from({ length: count }, () => {
    const pick = rand() * area, { bone, corners: [a, b, c] } = tris.find((t) => t.upTo >= pick)!, k = Math.sqrt(rand()), w = rand();
    const ab = new THREE.Vector3().subVectors(b, a), ac = new THREE.Vector3().subVectors(c, a);
    return { bone, at: a.clone().addScaledVector(ab, k * (1 - w)).addScaledVector(ac, k * w), out: ab.cross(ac).normalize() };
  });
};
