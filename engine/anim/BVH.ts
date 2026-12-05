// BVH（Biovision Hierarchy）动捕文件：读文本、按帧算各关节在 BVH 自己的世界里的位置和朝向。纯模块，不碰 three。
// 只管格式本身，不管骨架叫什么、哪边朝前；换算成方块人的骨架姿势在 库/角色/动捕换算.ts。
// 读法照通行的（Blender 的 import_bvh 同）：
// - 关节的本地变换 = 平移 × 转动。有位置通道的关节，平移取通道值（不再加 OFFSET：Bandai Namco 的数据每个关节都带位置通道、值就等于 OFFSET，
//   LaFAN1 的根 OFFSET 等于第一帧的位置，加上去就成了两倍）；缺的那几个分量和没有位置通道的关节用 OFFSET。
// - 转动按通道出现的顺序连乘（本地轴）：通道写 Zrotation Xrotation Yrotation 就是 Rz·Rx·Ry。
// - 世界：父的世界变换 × 本地变换；End Site 只有 OFFSET，记在它父关节上（end）。
// 矩阵是 3×3 行主序、乘列向量（v' = M·v）。

export type Vec3 = [number, number, number];
/** 3×3 转动矩阵，行主序 */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type BvhChannel = 'Xposition' | 'Yposition' | 'Zposition' | 'Xrotation' | 'Yrotation' | 'Zrotation';

export type BvhJoint = {
  name: string;
  /** 父关节的下标，根是 −1 */
  parent: number;
  offset: Vec3;
  channels: BvhChannel[];
  /** 这个关节的第一个通道在一帧里排第几 */
  channelStart: number;
  /** End Site 的 OFFSET（这个关节下面没有子关节、只有末端时） */
  end?: Vec3;
};

export type Bvh = {
  joints: BvhJoint[];
  frameCount: number;
  /** 一帧几秒 */
  frameTime: number;
  /** 一帧多少个数 */
  channelCount: number;
  /** 逐帧的通道值，frameCount × channelCount 个，按帧连着排 */
  motion: Float64Array;
};

const CHANNEL_NAMES: readonly BvhChannel[] = ['Xposition', 'Yposition', 'Zposition', 'Xrotation', 'Yrotation', 'Zrotation'];
const channelOf = (token: string): BvhChannel => {
  const hit = CHANNEL_NAMES.find((c) => c.toLowerCase() === token.toLowerCase());
  if (!hit) throw new Error(`BVH：认不得的通道「${token}」`);
  return hit;
};

/** 读一份 BVH 文本。只认一个文件一套骨架（可以有几个 ROOT）；帧数据数目不够报错 */
export const parseBvh = (text: string): Bvh => {
  const motionAt = text.search(/\bMOTION\b/);
  if (motionAt < 0) throw new Error('BVH：找不到 MOTION');
  const tokens = text.slice(0, motionAt).split(/\s+/).filter(Boolean);
  if (tokens[0] !== 'HIERARCHY') throw new Error('BVH：开头不是 HIERARCHY');
  const joints: BvhJoint[] = [];
  let channelCount = 0;
  let i = 1;
  const num = () => {
    const v = Number(tokens[i++]);
    if (!Number.isFinite(v)) throw new Error(`BVH：第 ${i - 1} 个词「${tokens[i - 1]}」不是数`);
    return v;
  };
  const expect = (word: string) => {
    if (tokens[i] !== word) throw new Error(`BVH：该是「${word}」，读到「${tokens[i]}」`);
    i++;
  };
  // 读一个 ROOT / JOINT 块（名字已经读过），返回它的下标
  const readJoint = (name: string, parent: number): number => {
    expect('{');
    const index = joints.length;
    const joint: BvhJoint = { name, parent, offset: [0, 0, 0], channels: [], channelStart: channelCount };
    joints.push(joint);
    while (i < tokens.length && tokens[i] !== '}') {
      const word = tokens[i++]!;
      if (word === 'OFFSET') joint.offset = [num(), num(), num()];
      else if (word === 'CHANNELS') {
        const n = num();
        joint.channelStart = channelCount;
        joint.channels = Array.from({ length: n }, () => channelOf(tokens[i++]!));
        channelCount += n;
      } else if (word === 'JOINT') readJoint(tokens[i++]!, index);
      else if (word === 'End') {
        expect('Site');
        expect('{');
        expect('OFFSET');
        joint.end = [num(), num(), num()];
        expect('}');
      } else throw new Error(`BVH：关节「${name}」里认不得「${word}」`);
    }
    expect('}');
    return index;
  };
  while (i < tokens.length) {
    expect('ROOT');
    readJoint(tokens[i++]!, -1);
  }
  if (!joints.length) throw new Error('BVH：没有关节');

  const rest = text.slice(motionAt + 'MOTION'.length);
  const frames = /Frames:\s*(\d+)/.exec(rest);
  const time = /Frame\s+Time:\s*([-+0-9.eE]+)/.exec(rest);
  if (!frames || !time) throw new Error('BVH：MOTION 里缺 Frames 或 Frame Time');
  const frameCount = Number(frames[1]);
  const frameTime = Number(time[1]);
  const data = rest.slice(time.index + time[0].length).split(/\s+/).filter(Boolean);
  const need = frameCount * channelCount;
  if (data.length < need) throw new Error(`BVH：帧数据不够（要 ${need} 个数，只有 ${data.length} 个）`);
  const motion = new Float64Array(need);
  for (let k = 0; k < need; k++) {
    const v = Number(data[k]);
    if (!Number.isFinite(v)) throw new Error(`BVH：帧数据第 ${k} 个「${data[k]}」不是数`);
    motion[k] = v;
  }
  return { joints, frameCount, frameTime, channelCount, motion };
};

/** 按名字找关节的下标，没有返回 −1 */
export const bvhJointIndex = (bvh: Bvh, name: string): number => bvh.joints.findIndex((j) => j.name === name);

export const identity3 = (): Mat3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const mulMat3 = (a: Mat3, b: Mat3): Mat3 => {
  const out = new Array<number>(9) as Mat3;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) out[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
  return out;
};
export const mulMat3Vec = (m: Mat3, v: readonly number[]): Vec3 => [
  m[0] * v[0]! + m[1] * v[1]! + m[2] * v[2]!,
  m[3] * v[0]! + m[4] * v[1]! + m[5] * v[2]!,
  m[6] * v[0]! + m[7] * v[1]! + m[8] * v[2]!,
];
/** 绕 x、y、z 轴转 deg 度（右手） */
export const axisRotation = (axis: 'X' | 'Y' | 'Z', deg: number): Mat3 => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  if (axis === 'X') return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === 'Y') return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};

export type BvhWorld = {
  /** 各关节在 BVH 世界里的位置 */
  position: Vec3[];
  /** 各关节的世界朝向（本地轴 → 世界） */
  rotation: Mat3[];
  /** 有 End Site 的关节，末端在世界里的位置 */
  end: (Vec3 | undefined)[];
};

/** 第 frame 帧（从 0 数，小数按最近的一帧，越界夹到两头）各关节在 BVH 世界里的位置、朝向 */
export const bvhWorld = (bvh: Bvh, frame: number): BvhWorld => {
  const f = Math.min(bvh.frameCount - 1, Math.max(0, Math.round(frame)));
  const row = f * bvh.channelCount;
  const position: Vec3[] = [];
  const rotation: Mat3[] = [];
  const end: (Vec3 | undefined)[] = [];
  bvh.joints.forEach((joint, j) => {
    const local: Vec3 = [...joint.offset];
    const positioned = joint.channels.some((c) => c.endsWith('position'));
    let rot = identity3();
    if (positioned) {
      // 有位置通道：平移取通道值（见文件头），缺的分量照 OFFSET
      joint.channels.forEach((c, k) => {
        if (c.endsWith('position')) local['XYZ'.indexOf(c[0]!)] = bvh.motion[row + joint.channelStart + k]!;
      });
    }
    joint.channels.forEach((c, k) => {
      if (c.endsWith('rotation')) rot = mulMat3(rot, axisRotation(c[0] as 'X' | 'Y' | 'Z', bvh.motion[row + joint.channelStart + k]!));
    });
    if (joint.parent < 0) {
      position.push(local);
      rotation.push(rot);
    } else {
      const pr = rotation[joint.parent]!;
      const pp = position[joint.parent]!;
      const t = mulMat3Vec(pr, local);
      position.push([pp[0] + t[0], pp[1] + t[1], pp[2] + t[2]]);
      rotation.push(mulMat3(pr, rot));
    }
    const r = rotation[j]!;
    const p = position[j]!;
    if (joint.end) {
      const e = mulMat3Vec(r, joint.end);
      end.push([p[0] + e[0], p[1] + e[1], p[2] + e[2]]);
    } else end.push(undefined);
  });
  return { position, rotation, end };
};

/** 截出一段帧（含 from、不含 to），每 step 帧留一帧（帧时长跟着乘），骨架原样，给存节选、单测用 */
export const sliceBvh = (bvh: Bvh, from: number, to: number, step = 1): Bvh => {
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(bvh.frameCount, Math.ceil(to));
  const s = Math.max(1, Math.round(step));
  if (b <= a) throw new Error(`BVH：截取范围 ${from}～${to} 是空的`);
  const frames = Math.ceil((b - a) / s);
  const motion = new Float64Array(frames * bvh.channelCount);
  for (let k = 0; k < frames; k++) motion.set(bvh.motion.subarray((a + k * s) * bvh.channelCount, (a + k * s + 1) * bvh.channelCount), k * bvh.channelCount);
  return { ...bvh, frameCount: frames, frameTime: bvh.frameTime * s, motion };
};

/** 写回 BVH 文本（节选入库用）：骨架照原样，帧数据每个数最多 6 位小数 */
export const formatBvh = (bvh: Bvh): string => {
  const lines: string[] = ['HIERARCHY'];
  const children = (p: number) => bvh.joints.map((j, k) => [j, k] as const).filter(([j]) => j.parent === p);
  const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);
  const write = (joint: BvhJoint, index: number, depth: number) => {
    const pad = '\t'.repeat(depth);
    lines.push(`${pad}${joint.parent < 0 ? 'ROOT' : 'JOINT'} ${joint.name}`, `${pad}{`);
    lines.push(`${pad}\tOFFSET ${joint.offset.map(fmt).join(' ')}`);
    if (joint.channels.length) lines.push(`${pad}\tCHANNELS ${joint.channels.length} ${joint.channels.join(' ')}`);
    for (const [child, k] of children(index)) write(child, k, depth + 1);
    if (joint.end) lines.push(`${pad}\tEnd Site`, `${pad}\t{`, `${pad}\t\tOFFSET ${joint.end.map(fmt).join(' ')}`, `${pad}\t}`);
    lines.push(`${pad}}`);
  };
  for (const [root, k] of children(-1)) write(root, k, 0);
  lines.push('MOTION', `Frames: ${bvh.frameCount}`, `Frame Time: ${bvh.frameTime}`);
  for (let f = 0; f < bvh.frameCount; f++) lines.push(Array.from(bvh.motion.subarray(f * bvh.channelCount, (f + 1) * bvh.channelCount), fmt).join(' '));
  return lines.join('\n') + '\n';
};
