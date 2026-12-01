// 亚波伦的袍子布料（用户 12-01「人物 布料都要建模型 处理碰撞 避免穿模」）：长袍一圈 12 条（前、后、左、右各三条，每条三节）和前后片下面挂的侧片副本 12 条，
// 交给 engine/anim/链布料.ts 甩；碰的是大腿、小腿、胸前两条长带、小臂的方盒。
// 目标 = 这一刻合好的姿势（动画 + 手摆 + 袍摆让腿 / 空中施法袍摆），布只在上面加惯性的甩动，碰撞只拦布自己甩进去的（见 链布料.ts）。
// 出来的是每条布三根骨骼的转角（盖掉表里的）：从上往下逐节取最小转动，让这一节的末端落到布算出来的点上，绕自身长轴的扭转照目标。偏离量全是 0 的条不改，和不加布料一模一样。
// 副本照样甩（不进一圈的间距约束）：前后片甩开时它们本来就跟着张开去补侧面的缝（袍摆让腿.ts），跟原片一起甩才不露缝。
// 把关：出姿势时照动作体检的量法（施法裙体检.ts，从骨盆往外看腿露没露）量一遍，露得比目标多就把这一刻的偏离按比例往回收；
// 收多少按 60 赫兹取样定、前后 0.12 秒里平滑地收放，不在一帧里突然收回去。几条布叠着时（后摆正中那条往上甩、旁边那条还盖着但靠里）求解器的碰撞管不到；
// 在求解器里照骨盆径向推过（每步每个取样点打射线），要收的次数几乎不变、算得慢一倍，没留。目标本来就不露时，许到动作体检的门槛（0.00001 像素）以下。
// 每层的频率、阻尼、最多偏多少是 Agent 取的，用户没看过：腰下那节硬、往下渐软，袍角约 1.2 赫兹、甩一下回一下就停。
import * as THREE from 'three';
import { defineChainCloth, type ClothBox, type ClothChain, type V3 } from '@engine/anim/链布料.ts';
import { blendLayers } from '@engine/anim/基岩动画.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { animSkeletonTable, GirlYaBoLunCreature, type YaBoLunAct } from './娘化亚波伦.tsx';
import { castingSkirtProbe } from './施法裙体检.ts';
import { robeCopyStrips, robeStrips } from './连续关节.ts';

type Pose = Readonly<Record<string, BonePose>>;
export type RobeBody = { pose: { loc: readonly number[]; yaw?: number }; sec: number; act: YaBoLunAct; bonePose: Pose };

const model = GirlYaBoLunCreature.definition.model as { bones: readonly BedrockBone[] };
const scale = GirlYaBoLunCreature.definition.scale ?? 1 / 16;
const byName = new Map(model.bones.map((b) => [b.name, b]));
const bone = (name: string) => {
  const b = byName.get(name);
  if (!b) throw new Error(`袍子布料：模型里没有骨骼 ${name}`);
  return b;
};
const degToRad = Math.PI / 180;

/** 方盒在自己骨骼坐标里（原点 = 轴心，像素，X 取负，同 袍摆让腿.ts 的 boxRange）的中心、半长 */
const localBox = (b: BedrockBone, cubeIndex = 0) => {
  const c = b.cubes?.[cubeIndex];
  if (!c) throw new Error(`袍子布料：${b.name} 没有第 ${cubeIndex} 个方盒`);
  if (c.rotation?.some((x) => x !== 0)) throw new Error(`袍子布料：${b.name} 的方盒自己带转角，这里没算`);
  const f = c.inflate ?? 0;
  const min = new THREE.Vector3(-(c.origin[0] + c.size[0]) + b.pivot[0] - f, c.origin[1] - b.pivot[1] - f, c.origin[2] - b.pivot[2] - f);
  const max = new THREE.Vector3(-c.origin[0] + b.pivot[0] + f, c.origin[1] + c.size[1] - b.pivot[1] + f, c.origin[2] + c.size[2] - b.pivot[2] + f);
  return { min, max, center: min.clone().add(max).multiplyScalar(0.5), half: max.clone().sub(min).multiplyScalar(0.5) };
};

/** 一条布：三根骨骼（每根一个薄方盒），每根在轴心那一层的「轴心 → 布中线」偏移、横向半宽，末根方盒下沿中点 */
const stripGeometry = (bones: readonly string[]) => {
  const levels = bones.map((name) => {
    const box = localBox(bone(name));
    // 薄的那一向是厚度，另一向是横向
    const lateral = box.half.x >= box.half.z ? new THREE.Vector3(box.half.x, 0, 0) : new THREE.Vector3(0, 0, box.half.z);
    return { center: new THREE.Vector3(box.center.x, 0, box.center.z), lateral, box };
  });
  const last = levels[levels.length - 1]!.box;
  return { bones, parent: bone(bones[0]!).parent!, levels, hem: new THREE.Vector3(last.center.x, last.min.y, last.center.z) };
};
const strips = [...robeStrips, ...robeCopyStrips].map(stripGeometry);
/** 一圈的先后（robeStrips 的下标）：前中 → 前左 → 左前 → 左中 → 左后 → 后左 → 后中 → 后右 → 右后 → 右中 → 右前 → 前右 */
const ring = [0, 1, 10, 9, 11, 4, 3, 5, 7, 6, 8, 2];
if (ring.length !== robeStrips.length || new Set(ring).size !== ring.length) throw new Error('袍子布料：一圈的先后要把 12 条正好排一遍');
/** 副本跟哪条原片（轴心、转角一样的那条）：robeCopyStrips 的第 i 条跟 robeStrips 的第 copyOf[i] 条 */
const copyOf = [6, 7, 8, 9, 10, 11, 6, 7, 8, 9, 10, 11];
copyOf.forEach((orig, i) => {
  if (bone(robeCopyStrips[i]![0]!).pivot.join() !== bone(robeStrips[orig]![0]!).pivot.join()) throw new Error(`袍子布料：副本 ${robeCopyStrips[i]![0]} 和原片 ${robeStrips[orig]![0]} 轴心不一样`);
});

/** 碰的方盒：大腿、小腿（膝盖顶袍子），靴子（飞行腿姿小腿往后收，靴子抬到袍角那么高），胸前两条长带的四节（袍子往前甩不穿过带子），小臂（垂手时袖口、手在侧片外面） */
const bootCubes = (bones: readonly string[]): [string, number][] => bones.flatMap((name) => (bone(name).cubes ?? []).map((_, i): [string, number] => [name, i]));
const colliderCubes: readonly [string, number][] = [
  ['LeftLeg', 0], ['LeftLowerLeg', 0], ['RightLeg', 0], ['RightLowerLeg', 0],
  ...bootCubes(['bone10', 'bone11', 'bone12', 'bone13', 'bone14', 'bone16', 'bone17']),
  ...bootCubes(['bone15', 'bone18', 'bone19', 'bone20', 'bone21', 'bone22', 'bone23']),
  ['bone183', 0], ['bone182', 0], ['bone146', 0], ['bone147', 0], ['bone184', 0], ['bone181', 0], ['bone94', 0], ['bone99', 0],
  ['LeftForeArm', 0], ['LeftForeArm', 1], ['RightForeArm', 0], ['RightForeArm', 1],
];
const colliders = colliderCubes.map(([name, i]) => ({ name, box: localBox(bone(name), i) }));
const neededBones = [...new Set([...strips.flatMap((s) => [s.parent, ...s.bones]), ...colliders.map((c) => c.name)])];

const poseTable = (body: RobeBody) => blendLayers([{ skeleton: animSkeletonTable(body.sec, body.act) }, { skeleton: body.bonePose }], 'TLM');
/** 模型像素空间 → 场景（同 基岩正解.ts：先转到 Z 朝上、缩成格，再左乘生物的位置、朝向） */
const rootMatrix = (pose: RobeBody['pose']) =>
  new THREE.Matrix4()
    .makeTranslation(pose.loc[0]!, pose.loc[1]!, pose.loc[2]!)
    .multiply(new THREE.Matrix4().makeRotationZ((pose.yaw ?? 0) * degToRad))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

const toV3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
/** 这一刻的骨骼世界矩阵（按名缓存）和布、方盒的目标 */
const robeFrames = (body: RobeBody) => {
  const table = poseTable(body);
  const local = boneMatrixTable(model.bones, neededBones, table);
  const root = rootMatrix(body.pose);
  const memo = new Map<string, THREE.Matrix4>();
  const world = (name: string) => {
    let m = memo.get(name);
    if (!m) memo.set(name, (m = root.clone().multiply(local(name))));
    return m;
  };
  const origin = (name: string) => new THREE.Vector3().setFromMatrixPosition(world(name));
  /** 骨骼坐标里的一段（像素）在场景里是哪一段（格） */
  const direction = (name: string, v: THREE.Vector3) => v.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(world(name)));
  const chains: ClothChain[] = strips.map((s) => {
    const last = s.bones[s.bones.length - 1]!;
    return {
      points: [...s.bones.map((b) => toV3(origin(b))), toV3(s.hem.clone().applyMatrix4(world(last)))],
      center: [...s.levels.map((l, j) => toV3(direction(s.bones[j]!, l.center))), [0, 0, 0]],
      lateral: [...s.levels.map((l, j) => toV3(direction(s.bones[j]!, l.lateral))), toV3(direction(last, s.levels[s.levels.length - 1]!.lateral))],
    };
  });
  const boxes: ClothBox[] = colliders.map(({ name, box }) => {
    const m = world(name);
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((e) => e.applyMatrix3(new THREE.Matrix3().setFromMatrix4(m)));
    return {
      center: toV3(box.center.clone().applyMatrix4(m)),
      axes: axes.map((a) => toV3(a.clone().normalize())) as [V3, V3, V3],
      half: [box.half.x * axes[0]!.length(), box.half.y * axes[1]!.length(), box.half.z * axes[2]!.length()],
    };
  });
  return { table, world, chains, boxes };
};

/** 一根骨骼相对父骨骼的平移、转动、缩放（同 基岩模型.tsx 摆骨骼 group 的算式） */
const localParts = (b: BedrockBone, p: BonePose | undefined) => {
  const parentPivot = b.parent ? bone(b.parent).pivot : [0, 0, 0];
  const rest = b.rotation ?? [0, 0, 0];
  const ar = p?.rot ?? [0, 0, 0];
  const ap = p?.pos ?? [0, 0, 0];
  const s = p?.scale ?? 1;
  const sv = typeof s === 'number' ? [s, s, s] : s;
  return {
    offset: new THREE.Vector3(-(b.pivot[0] - parentPivot[0]!) - ap[0]!, b.pivot[1] - parentPivot[1]! + ap[1]!, b.pivot[2] - parentPivot[2]! + ap[2]!),
    rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(-(rest[0] + ar[0]!) * degToRad, -(rest[1] + ar[1]!) * degToRad, (rest[2] + ar[2]!) * degToRad, 'ZYX')),
    scale: new THREE.Vector3(sv[0], sv[1], sv[2]),
    rest,
  };
};

const clothSettings = {
  omega: [18, 11, 7.5],
  zeta: [0.7, 0.5, 0.4],
  maxDeviation: [0.25, 0.35, 0.45],
  neighborSlack: [0.8, 1.25] as const,
  ringCoupling: 0.08,
  follow: copyOf.map((orig, i) => [robeStrips.length + i, orig] as const),
  followCoupling: 0.25,
  // 袍片 1 像素厚：取样在厚度正中，让出半厚再留 0.7 像素（动作体检从骨盆往外量腿露没露，比沿方盒的面推要严）
  clearance: 1.2 * scale,
  // 冲刺起落时身子的加速度上千格/秒²：推布的按 14 封顶，袍角最多多甩约 6 像素（目标里已有风拖的角度，见 动势.ts）
  accelLimit: 14,
  ring,
};

let skirtProbe: ReturnType<typeof castingSkirtProbe> | undefined;
/** 腿露在袍子外头多少（像素）：量法同动作体检的 施法裙与双腿 */
const legExposure = (table: Pose) => (skirtProbe ??= castingSkirtProbe())(table as Record<string, BonePose>).exposure;
/** 合好的姿势表上盖布的转角（布只改转角这一通道） */
const withOverrides = (table: Pose, out: Readonly<Record<string, BonePose>>): Pose => ({ ...table, ...Object.fromEntries(Object.entries(out).map(([name, p]) => [name, { ...table[name], rot: p.rot }])) });
/** 动作体检 施法裙与双腿 的门槛（作品/亚波伦不放水/动作体检.ts） */
const exposureGate = 1e-5;
const shareWindow = 0.12;
const shareSampleDt = 1 / 60;

/**
 * 一场表演的袍子布料：从 起 秒（这之前布 = 目标）照 身子（每一刻她在哪、姿势表）往后甩。断点是瞬移的那一刻。
 * 穿上（秒）：这一刻的身子，姿势里盖上各条布的转角（没偏的条不动）
 */
export const defineRobeCloth = <B extends RobeBody>(settings: { start: number; bodyAt: (t: number) => B; breakpoints?: readonly number[] }) => {
  const cloth = defineChainCloth({ ...clothSettings, start: settings.start, breakpoints: settings.breakpoints }, (t) => {
    const f = robeFrames(settings.bodyAt(t));
    return { chains: f.chains, boxes: f.boxes };
  });
  /** 照偏离量的 份 换回各条布的转角：从上往下逐节取最小转动，让这一节的末端落到 目标 + 份 × 偏离 上 */
  const overrides = (body: B, frames: ReturnType<typeof robeFrames>, r: Float64Array, share: number): Record<string, BonePose> => {
    const out: Record<string, BonePose> = {};
    strips.forEach((s, c) => {
      const o = cloth.offsets[c]! * 3;
      let any = false;
      for (let j = 0; j < (s.bones.length + 1) * 3; j++) if (Math.abs(r[o + j]! * share) > 1e-9) any = true;
      if (!any) return;
      const goal = frames.chains[c]!.points.map((p, k) => new THREE.Vector3(p[0] + r[o + k * 3]! * share, p[1] + r[o + k * 3 + 1]! * share, p[2] + r[o + k * 3 + 2]! * share));
      let parent = frames.world(s.parent).clone();
      const parts = s.bones.map((name) => localParts(bone(name), frames.table[name]));
      s.bones.forEach((name, j) => {
        const { offset, rotation, scale: sv, rest } = parts[j]!;
        const start = offset.clone().applyMatrix4(parent);
        const toNext = (j + 1 < s.bones.length ? parts[j + 1]!.offset : s.hem).clone().multiply(sv);
        const current = toNext.clone().applyQuaternion(rotation);
        const linear = new THREE.Matrix3().setFromMatrix4(parent);
        if (Math.abs(linear.determinant()) < 1e-18) return;
        const wanted = goal[j + 1]!.clone().sub(start).applyMatrix3(linear.invert());
        let turned = rotation;
        if (current.lengthSq() > 1e-18 && wanted.lengthSq() > 1e-18) {
          turned = new THREE.Quaternion().setFromUnitVectors(current.normalize(), wanted.normalize()).multiply(rotation);
          const e = new THREE.Euler().setFromQuaternion(turned, 'ZYX');
          out[name] = { ...body.bonePose[name], rot: [-e.x / degToRad - rest[0], -e.y / degToRad - rest[1], e.z / degToRad - rest[2]] };
        }
        parent = parent.multiply(new THREE.Matrix4().compose(offset, turned, sv));
      });
    });
    return out;
  };
  /** 这一刻偏离量最多用几成才不比目标多露腿（逐档试，0 = 不甩） */
  const fullShare = (t: number) => {
    const body = settings.bodyAt(t);
    const r = cloth.deviationAt(t);
    const frames = robeFrames(body);
    const limit = Math.max(legExposure(frames.table), 0.9 * exposureGate);
    const ok = (share: number) => legExposure(withOverrides(frames.table, overrides(body, frames, r, share))) <= limit;
    return { body, r, frames, ok };
  };
  const sampleShares = new Map<number, number>();
  const shareAtSample = (i: number) => {
    let share = sampleShares.get(i);
    if (share !== undefined) return share;
    const t = settings.start + i * shareSampleDt;
    const { ok } = fullShare(t);
    share = t <= settings.start || ok(1) ? 1 : [0.8, 0.6, 0.4, 0.2].find(ok) ?? 0;
    sampleShares.set(i, share);
    return share;
  };
  /** 前后 0.12 秒里哪次取样要收，就照离它多远平滑地收（离得越近收得越多），取最紧的那次 */
  const shareAt = (t: number) => {
    let share = 1;
    const [i0, i1] = [Math.ceil((t - shareWindow - settings.start) / shareSampleDt), Math.floor((t + shareWindow - settings.start) / shareSampleDt)];
    for (let i = Math.max(0, i0); i <= i1; i++) {
      const s = shareAtSample(i);
      if (s < 1) share = Math.min(share, s + (1 - s) * smoothstep01(Math.abs(t - (settings.start + i * shareSampleDt)) / shareWindow));
    }
    return share;
  };
  const dress = (t: number): B => {
    if (t <= settings.start) return settings.bodyAt(t);
    const { body, r, frames, ok } = fullShare(t);
    if (!r.some((x) => Math.abs(x) > 1e-9)) return body;
    // 取样之间的这一帧自己再量一遍，还露就往下二分
    let share = shareAt(t);
    if (!ok(share)) {
      let [lo, hi] = [0, share];
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2;
        if (ok(mid)) lo = mid;
        else hi = mid;
      }
      share = lo;
    }
    const out = overrides(body, frames, r, share);
    return Object.keys(out).length ? { ...body, bonePose: { ...body.bonePose, ...out } } : body;
  };
  return { dress, deviationAt: cloth.deviationAt, offsets: cloth.offsets };
};
