// 胸前两条长带怎么垂：三节一节一节往下摆，照着地面往下坠，碰到裙子的前片就搭在上面顺着走。身子往后仰、抬腿、拧腰的时候不翘成一根棍，也不插进裙子里。
// 库里的 前襟让裙摆.ts 是整条转一个角度让开，带根已经在裙摆后面时（往后仰、拧腰）怎么转都让不开；动作戏里换成这个。
import * as THREE from 'three';
import { deg, rad } from '@engine/core/数学.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';

type Model = { bones: readonly BedrockBone[] };
type Pose = Readonly<Record<string, BonePose>>;
/** 每条带的三节：从胸口到腰、到大腿、到裙边 */
const chains = [['pf1', 'bone183', 'bone182', 'bone146'], ['pf2', 'bone184', 'bone181', 'bone94']] as const;
/** 裙子前面挡着带子的几片：正中、左前角、右前角，各三节 */
const boards = ['bone27', 'bone28', 'bone29', 'bone30', 'bone31', 'bone32', 'bone125', 'bone126', 'bone127'];
/** 带子离裙面至少几像素；最多往前撩几度 */
const gap = 0.14, limit = 78;

/** 方盒在自己骨骼坐标里的范围（X 取负），计 inflate */
const rangeOf = (bone: BedrockBone) => {
  const c = bone.cubes![0]!, f = c.inflate ?? 0, [o, s, p] = [c.origin, c.size, bone.pivot];
  return { min: new THREE.Vector3(p[0] - o[0] - s[0] - f, o[1] - p[1] - f, o[2] - p[2] - f), max: new THREE.Vector3(p[0] - o[0] + f, o[1] + s[1] - p[1] + f, o[2] + s[2] - p[2] + f) };
};
export const drapeBands = (model: Model) => {
  const find = (name: string) => model.bones.find((b) => b.name === name)!;
  const plates = boards.map((name) => ({ name, ...rangeOf(find(name)) }));
  const strips = chains.map(([root, ...names]) => ({
    root,
    joints: names.map((name, i) => {
      const bone = find(name), parent = find(i ? names[i - 1]! : root), { min, max } = rangeOf(bone), low = i === 2 ? min.y - 1.6 : min.y;
      // 贴着裙子的是背面；取这一节中间和末端两排
      return { name, rest: bone.rotation?.[0] ?? 0, offset: new THREE.Vector3(parent.pivot[0] - bone.pivot[0], bone.pivot[1] - parent.pivot[1], bone.pivot[2] - parent.pivot[2]), points: [low, low * 0.62, low * 0.3].flatMap((y) => [min.x, 0, max.x].map((x) => new THREE.Vector3(x, y, max.z))) };
    }),
  }));
  const p = new THREE.Vector3(), turn = new THREE.Matrix4(), now = new THREE.Matrix4(), q = new THREE.Matrix4();
  /** down 是地面的「往下」在上身坐标里的方向（模型的轴） */
  return (pose: Pose, down: readonly [number, number, number]): Record<string, BonePose> => {
    const walls = plates.map((b) => ({ ...b, into: skeletonMatrix(model, b.name, pose, 1).invert() })), out: Record<string, BonePose> = {};
    const roll = Math.atan2(down[0], -down[1]), hang = deg(Math.atan2(-down[2], Math.hypot(down[0], down[1])));
    for (const { root, joints } of strips) {
      let parent = skeletonMatrix(model, root, pose, 1), before = 0;
      joints.forEach((j, i) => {
        const at = (pitch: number) => { turn.makeRotationX(rad(pitch - before)); if (i === 0) turn.premultiply(q.makeRotationZ(roll)); return now.copy(parent).multiply(q.makeTranslation(j.offset)).multiply(turn); };
        const clear = (pitch: number) => {
          const m = at(pitch);
          return j.points.every((v) => walls.every((w) => { p.copy(v).applyMatrix4(m).applyMatrix4(w.into); return p.x < w.min.x - 0.2 || p.x > w.max.x + 0.2 || p.y < w.min.y || p.y > w.max.y || p.z > w.max.z + 5 || p.z < w.min.z - gap; }));
        };
        // 胸口那一节贴着身子，只往前荡；腰以下的往后也能荡，直到碰着裙子
        let low = i === 0 ? Math.max(0, hang) : hang, pitch = low;
        if (!clear(low)) { let high = limit; for (let step = 0; step < 12; step++) { const middle = (low + high) / 2; if (clear(middle)) high = middle; else low = middle; } pitch = high; }
        out[j.name] = { rot: [before - pitch - j.rest, 0, i === 0 ? deg(roll) : 0] };
        parent = at(pitch).clone();
        before = pitch;
      });
    }
    return out;
  };
};
