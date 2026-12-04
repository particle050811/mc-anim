// 6-1-2 收刀：刀由鞘约束着插进去（用户 10-13 放大看到原来的收刀是刀横着穿过身体、从侧面穿进鞘里）。
// 原收刀（史诗战斗 uchigatana_scrap 关键帧）刀和鞘轴线没对上；方块人手臂只有 9 像素、握持点到刀尖 21 像素，照真人把刀尖递到鞘口够不着。
// 照用户给的参考（AI 生成的收刀）分四步：
// 1. 迎刀：左手把鞘绕腰上挂点转成往左后方横出去，鞘口朝右、往前带一点、顺轴线往后抽一点，鞘口离右手正好一把刀长；
// 2. 找鞘口：刀从甩刀收势（新版先横在身体右侧停一下）经身前翻过来，刀尖落进鞘口、刀身顺着鞘轴线横在肚子前；
// 3. 入鞘：刀沿鞘的弧线（同一个弯度）滑进去直到护手贴住鞘口；最后一截手够不着，右手顺着刀柄滑到柄头推进去；
// 4. 松手：鞘连着刀转回腰上原角度，右手松开回到按刀（原版入鞘后马上松，新版按着刀柄说一阵台词再松）。
// 找鞘口、入鞘两段刀由鞘带着画（位置精确），两手用两骨解析 IK 去追刀柄、鞘口。
// 全部在髋坐标系（骨架 hip 插槽：脚底为原点、腰在 z=12、单位像素，跟着转身和前倾、不跟胸扭转）里算；纯函数，只看剧情时刻和当时姿态。
// 时刻的单位由调用方定（`perSec` = 一秒几个单位）：6-4-5 给秒（1）；默认 24 是 6-1-2 还按旧 1/24 秒一格传的，那边改按秒后删默认值
import * as THREE from 'three';
import { bladeInHand, type FigurePose, handMatrix, hipMatrix } from '../角色/骨架.tsx';
import { KATANA_DIMS as katanaDims, SHEATH_HANG_QUAT, SHEATHED_BLADE } from './拔刀剑.tsx';
import { sheathInsertProgress, sheathRecoilOffset, type SheathClickRecoil, type SheathClickSnap, type SheathGeometry, type SheathPhase, type SheathTiming } from './拔刀剑收刀时刻.ts';
import { rad, smoothstep01 } from '../../engine/core/数学.ts';
export { sheathInsertProgress, sheathPhaseAt, sheathRecoilOffset, type SheathClickRecoil, type SheathClickSnap, type SheathGeometry, type SheathPhase, type SheathTiming } from './拔刀剑收刀时刻.ts';
const vec3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const figureHeight = 1.875;

// 原版：时间照原来的 uchigatana_scrap（旧 1/24 秒一格的剧情帧 139 刀从前上方落下、147 入鞘，下一帧娜迦自毁，见 编排.ts 的 `sheathConstraint`、`DIS`），只把刀和鞘对上；按格写，perSec 给 24
export const originalTiming: SheathTiming = { start: 139, tipIn: 142.5, sheathed: 147, release: [147, 153] };

export const SHEATH_MOUNT = [-5.3, 1.6, 12.6] as const;
const sheathMount = vec3(SHEATH_MOUNT[0], SHEATH_MOUNT[1], SHEATH_MOUNT[2]);
// 迎刀：鞘口挪到这里（往前 2.8、往上 0.8，右手按到柄头时小臂才不贴进肚子）、再顺轴线往鞘尾抽 1.5（缩短右手要够的距离），
// 鞘口朝 `receiveDir`（从鞘口指向右手）。右手在 `tipInGrip`（右肩右前下方，胸扭转 15～25° 时伸直能到）
const receiveMouth = vec3(-5.3, 4.4, 13.4);
const tipInGrip = vec3(12.5, 6.5, 19.5);
const receiveDir = tipInGrip.clone().sub(receiveMouth).normalize();
const pullBack = 1.5;
// 刀身横在肚子前不碰身体（离胸口最近约 0.3 像素，在对口那帧身体右前角）；鞘尾离地（6-1-2 的实际姿态）迎刀时约 4 像素，鞘从腰上转过来的半路最低、约 3.4 像素。刀和鞘的弯是同一段圆弧
const arcRadius = katanaDims.arcR;
const bladeLen = katanaDims.tipZ - katanaDims.tsubaZ; // 18.6：刀尖在鞘口 → 护手贴鞘口
// 对口那一刻刀尖已进鞘口多少：握点到鞘口差一点不到一把刀长
const tipInDepth = bladeLen + katanaDims.tsubaZ - receiveMouth.clone().addScaledVector(receiveDir, -pullBack).distanceTo(tipInGrip);
// 新版刀先横在身体右侧（参考的第一拍）：握点在右腰外侧，刀尖朝右、略朝前、水平（世界坐标），刀背朝上
const sideGrip = vec3(11, 0.5, 16);
const sideDir = vec3(1, 0.35, -0.05).normalize();

type ResolvedGeo = {
  receiveMouth: THREE.Vector3;
  receiveDir: THREE.Vector3;
  pullBack: number;
  tipInDepth: number;
  holdLocal: THREE.Vector3;
  maxGripSlide: number;
};

const defaultGeo: ResolvedGeo = {
  receiveMouth,
  receiveDir,
  pullBack,
  tipInDepth,
  holdLocal: vec3(0, 0.8, 3.3),
  maxGripSlide: 3.3,
};

const resolveGeo = (g?: SheathGeometry): ResolvedGeo => {
  if (!g) return defaultGeo;
  const mouth = g.receiveMouth ? vec3(g.receiveMouth[0], g.receiveMouth[1], g.receiveMouth[2]) : receiveMouth;
  const grip = g.tipInGrip ? vec3(g.tipInGrip[0], g.tipInGrip[1], g.tipInGrip[2]) : tipInGrip;
  const dir = grip.clone().sub(mouth).normalize();
  const pb = g.pullBack ?? pullBack;
  const depth = bladeLen + katanaDims.tsubaZ - mouth.clone().addScaledVector(dir, -pb).distanceTo(grip);
  const hold = g.holdLocal ? vec3(g.holdLocal[0], g.holdLocal[1], g.holdLocal[2]) : defaultGeo.holdLocal;
  return { receiveMouth: mouth, receiveDir: dir, pullBack: pb, tipInDepth: depth, holdLocal: hold, maxGripSlide: g.maxGripSlide ?? defaultGeo.maxGripSlide };
};

// 鞘相对挂点的变换（k = 0 挂在腰上 → 1 迎刀）：从佩刀挂法（刃口朝下）走最短转动横到身前，横着时刃口仍朝下、鞘尾往上翘（用户 10-18 画线定），鞘不绕自身轴翻
// recoilPx：合锷「咔」后沿鞘自身 +Z（往鞘尾方向）的微小回弹位移
const sheathXform = (k: number, recoilPx = 0, geo: ResolvedGeo = defaultGeo) => {
  const restQuat = SHEATH_HANG_QUAT;
  const restAxis = vec3(0, 0, -1).applyQuaternion(restQuat); // 鞘口朝外的方向（鞘本地 -Z）
  const turnQuat = new THREE.Quaternion().setFromUnitVectors(restAxis, geo.receiveDir);
  const quat = new THREE.Quaternion().slerp(turnQuat, k).multiply(restQuat);
  const offset = geo.receiveMouth.clone().sub(sheathMount).addScaledVector(vec3(0, 0, 1).applyQuaternion(quat), geo.pullBack).multiplyScalar(k);
  if (recoilPx !== 0) offset.addScaledVector(vec3(0, 0, 1).applyQuaternion(quat), recoilPx);
  return new THREE.Matrix4().compose(offset, quat, vec3(1, 1, 1));
};
// 刀相对鞘：刀离完全入鞘还差 `outLen` 像素（0 = 护手贴鞘口）。完全入鞘 = 拔刀剑.tsx 的 `SHEATHED_BLADE`；往外拉 `outLen` = 绕鞘弧线圆心（鞘本地 (0, R, 0)）转 出/R
export const bladeInSheath = (outLen: number) =>
  new THREE.Matrix4()
    .makeTranslation(0, arcRadius, 0)
    .multiply(new THREE.Matrix4().makeRotationX(outLen / arcRadius))
    .multiply(new THREE.Matrix4().makeTranslation(0, -arcRadius, 0))
    .multiply(SHEATHED_BLADE);

// 两骨解析 IK：让握持点（肩下 4 像素到肘、肘下 5 像素）落到 `target`（胸坐标系），肩在 `shoulder`；返回 [前摆角, roll, 肘]，两组解里挑离 `refAngles` 近的。手臂是 Ry(roll)·Rx(前摆)，肘绕 X 往前折；够不着就伸直指过去
const wrap = (a: number, ref: number) => a + 360 * Math.round((ref - a) / 360);
export const solveArm = (shoulder: THREE.Vector3, target: THREE.Vector3, refAngles: [number, number]): [number, number, number] => {
  const toTarget = target.clone().sub(shoulder);
  const dist = Math.min(8.999, Math.max(1.001, toTarget.length()));
  const elbowRad = Math.acos(Math.min(1, Math.max(-1, (dist * dist - 41) / 40)));
  const vy = 5 * Math.sin(elbowRad);
  const vz = -4 - 5 * Math.cos(elbowRad);
  const solve = (flip: number): [number, number] => {
    const roll = Math.atan2(toTarget.x, toTarget.z) + flip;
    const z2 = toTarget.x * Math.sin(roll) + toTarget.z * Math.cos(roll);
    const swingRad = Math.atan2(z2, toTarget.y) - Math.atan2(vz, vy);
    return [wrap((swingRad * 180) / Math.PI, refAngles[0]), wrap((roll * 180) / Math.PI, refAngles[1])];
  };
  const refDiff = (s: [number, number]) => Math.abs(s[0] - refAngles[0]) + Math.abs(s[1] - refAngles[1]);
  const solA = solve(0);
  const solB = solve(Math.PI);
  const best = refDiff(solA) <= refDiff(solB) ? solA : solB;
  return [best[0], best[1], (elbowRad * 180) / Math.PI];
};

const handBladeMat = (pose: FigurePose, blade: number, side: number) =>
  new THREE.Matrix4()
    .copy(hipMatrix(pose, figureHeight))
    .invert()
    .multiply(handMatrix(pose, figureHeight, 'R'))
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(pose, blade, side)));
const facingQuat = (dir: THREE.Vector3) => {
  const z = dir.clone().normalize();
  const y = vec3(0, 0, 1).addScaledVector(z, -z.z).normalize();
  const x = y.clone().cross(z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
// 两个刀位之间：握持点走二次贝塞尔（中间往 鼓 方向鼓出去），朝向分两段球面插值、经过 经（不给就直接插）
const lerpBlade = (fromMat: THREE.Matrix4, toMat: THREE.Matrix4, progress: number, bulge: THREE.Vector3, via?: THREE.Vector3) => {
  const pa = vec3(0, 0, 0).applyMatrix4(fromMat);
  const pb = vec3(0, 0, 0).applyMatrix4(toMat);
  const qa = new THREE.Quaternion().setFromRotationMatrix(fromMat);
  const qb = new THREE.Quaternion().setFromRotationMatrix(toMat);
  let quat: THREE.Quaternion;
  if (via) {
    const qm = new THREE.Quaternion().setFromUnitVectors(vec3(0, 0, 1).applyQuaternion(qb), via).multiply(qb);
    quat = progress < 0.5 ? qa.clone().slerp(qm, progress * 2) : qm.clone().slerp(qb, progress * 2 - 1);
  } else quat = qa.clone().slerp(qb, progress);
  const ctrl = pa.clone().add(pb).multiplyScalar(0.5).add(bulge);
  const pos = pa.clone().multiplyScalar((1 - progress) ** 2).add(ctrl.multiplyScalar(2 * progress * (1 - progress))).add(pb.clone().multiplyScalar(progress * progress));
  return new THREE.Matrix4().compose(pos, quat, vec3(1, 1, 1));
};

export type SheathResult = {
  sheath: THREE.Matrix4; // 鞘相对挂点
  blade?: THREE.Matrix4; // 刀相对鞘（刀由鞘带着画的那几帧）；没有就是刀在手里（照关键帧）或在鞘里
  bladeOut?: boolean; // 收刀这段里刀出没出鞘（盖掉关键帧的出鞘开关）
};

// 某一时刻的约束目标：鞘的变换、刀（髋坐标系，不在手上时没有）、右手握点和左手扶点（髋坐标系）、胸多拧的角度
const targetsAt = (frame: number, timing: SheathTiming, startBlade: THREE.Matrix4, pitch: number, perSec: number, geo: ResolvedGeo) => {
  const sStart = timing.sheathStart ?? timing.start;
  const k = frame < timing.release[0] ? smoothstep01((frame - sStart) / (timing.tipIn - sStart)) : 1 - smoothstep01((frame - timing.release[0]) / (timing.release[1] - timing.release[0]));
  const recoilPx = sheathRecoilOffset(frame - timing.sheathed, timing.clickRecoil);
  const sheath = sheathXform(k, recoilPx, geo);
  const sheathInHip = new THREE.Matrix4().makeTranslation(sheathMount.x, sheathMount.y, sheathMount.z).multiply(sheath);
  let bladeInHip: THREE.Matrix4 | undefined;
  const insertU = frame < timing.tipIn ? 0 : frame < timing.sheathed ? sheathInsertProgress((frame - timing.tipIn) / (timing.sheathed - timing.tipIn), timing.clickSnap) : 1;
  if (frame >= timing.start && frame < timing.tipIn) {
    // 对口：刀尖已进鞘口 `tipInDepth`，鞘在迎刀位置（用 k = 1 的鞘算目标，到对口帧正好接上）
    const receiveSheathInHip = new THREE.Matrix4().makeTranslation(sheathMount.x, sheathMount.y, sheathMount.z).multiply(sheathXform(1, 0, geo));
    const tipInBlade = receiveSheathInHip.clone().multiply(bladeInSheath(bladeLen - geo.tipInDepth));
    if (timing.side) {
      // 侧向按世界水平给（弓步前倾时髋坐标系是斜的，按髋坐标系给刀尖会扎地）
      const sideBlade = new THREE.Matrix4().compose(sideGrip, new THREE.Quaternion().setFromAxisAngle(vec3(1, 0, 0), -rad(pitch)).multiply(facingQuat(sideDir)), vec3(1, 1, 1));
      if (frame < timing.side[0]) bladeInHip = lerpBlade(startBlade, sideBlade, smoothstep01((frame - timing.start) / (timing.side[0] - timing.start)), vec3(3, 3, 0));
      else if (frame < timing.side[1]) bladeInHip = sideBlade;
      // 从右侧经身前翻过来：刀尖先朝前（按世界略朝上，不扫到弓步前伸的右腿、不戳地），再转到鞘口
      else bladeInHip = lerpBlade(sideBlade, tipInBlade, smoothstep01((frame - timing.side[1]) / (timing.tipIn - timing.side[1])), vec3(0, 4, 3), vec3(0, 1, 0.35).normalize().applyAxisAngle(vec3(1, 0, 0), -rad(pitch)));
    } else {
      // 从甩刀收势经身前翻到鞘口，握持点往前鼓出，刀尖不从头上、身后绕，刃口全程朝下朝外不翻面
      const bulge = timing.bulge ? vec3(timing.bulge[0], timing.bulge[1], timing.bulge[2]) : vec3(3, 6, 0);
      const via = timing.via ? vec3(timing.via[0], timing.via[1], timing.via[2]).normalize() : vec3(0, 1, 0);
      bladeInHip = lerpBlade(startBlade, tipInBlade, smoothstep01((frame - timing.start) / (timing.tipIn - timing.start)), bulge, via);
    }
  } else if (frame >= timing.tipIn && frame < timing.sheathed) {
    const depth = geo.tipInDepth + (bladeLen - geo.tipInDepth) * insertU;
    bladeInHip = sheathInHip.clone().multiply(bladeInSheath(bladeLen - depth));
  }
  // 握持点离鞘口沿刀不到 6.4 像素时右手够不着，顺着刀柄往柄头滑（最多 maxGripSlide）；入鞘后按在刀柄上
  const insertDepth = frame < timing.tipIn ? 0 : frame < timing.sheathed ? geo.tipInDepth + (bladeLen - geo.tipInDepth) * insertU : bladeLen;
  const gripSlide = Math.min(geo.maxGripSlide, Math.max(0, 6.4 - (bladeLen + katanaDims.tsubaZ - insertDepth)));
  const gripPt = vec3(0, 0, -gripSlide).applyMatrix4(bladeInHip ?? sheathInHip.clone().multiply(bladeInSheath(0)));
  // 左手扶鞘：握在鞘口往里几像素、偏刀背一侧的鞘身上（握鞘口上刀尖进口会穿过手）
  const holdPt = geo.holdLocal.clone().applyMatrix4(sheathInHip);
  // 入鞘时胸往左多拧 25°（右肩送到前面）：不拧的话右臂伸直过去贴着肚子，小臂会插进身体；对口前 1/8 秒拧起（不早于 start，免得干扰甩刀）
  const twistLead = Math.min(perSec / 8, Math.max(1e-6, timing.tipIn - timing.start));
  const extraTwist = 25 * smoothstep01((frame - (timing.tipIn - twistLead)) / twistLead) * (1 - smoothstep01((frame - timing.release[0]) / (timing.release[1] - timing.release[0])));
  return { sheath: sheath, sheathInHip: sheathInHip, bladeInHip: bladeInHip, grip: gripPt, holdPt: holdPt, twist: extraTwist };
};

// pose：当帧姿态（会改手臂、胸扭转）；原姿：同一版动作不带收刀约束的姿态（[pose, blade, bladeSide]）
// IK 两组解在手经过肩膀高度时会换边，逐帧各挑各的会一帧翻过去，所以从收刀起点每 1/48 秒解一次、每次挑离上一次近的，一路接到当时（只看时刻，确定性）
export const sheathConstraint = (pose: FigurePose, frame: number, timing: SheathTiming, rawPose: (t: number) => [FigurePose, number, number], perSec = 24): SheathResult => {
  const sStart = timing.sheathStart ?? timing.start;
  if (frame <= sStart || frame >= timing.release[1]) return { sheath: sheathXform(0) };
  const geo = resolveGeo(timing.geometry);
  const [p0, b0, s0] = rawPose(timing.start);
  const pSheath0 = sStart < timing.start ? rawPose(sStart)[0] : p0;
  const startBlade = handBladeMat(p0, b0, s0);
  let refR: [number, number] = [p0.armR, p0.armRRoll];
  let refL: [number, number] = [pSheath0.armL, -pSheath0.armLRoll];
  const solveAt = (framePose: FigurePose, t: number) => {
    const targets = targetsAt(t, timing, startBlade, framePose.pitch, perSec, geo);
    const chestInv = new THREE.Matrix4().makeRotationZ(rad((framePose.twist ?? 0) + targets.twist)).invert();
    const leftSol = solveArm(vec3(-6, 0, 22), targets.holdPt.clone().applyMatrix4(chestInv), refL);
    refL = [leftSol[0], leftSol[1]];
    let rightSol: [number, number, number] = [framePose.armR, framePose.armRRoll, framePose.elbowR ?? 0];
    if (t >= timing.start) {
      rightSol = solveArm(vec3(6, 0, 22), targets.grip.clone().applyMatrix4(chestInv), refR);
      refR = [rightSol[0], rightSol[1]];
    }
    return { g: targets, R: rightSol, L: leftSol };
  };
  const ikStep = perSec / 48;
  for (let t = sStart + ikStep; t < frame; t += ikStep) solveAt(rawPose(t)[0], t);
  const { g: targets, R: rightSol, L: leftSol } = solveAt(pose, frame);
  pose.twist = (pose.twist ?? 0) + targets.twist;
  pose.headYaw -= targets.twist;
  // 松手：两手比鞘转回腰上早 1/24 秒到位
  const handLead = perSec / 24;
  // 甩刀阶段（sStart < frame < start）右手与刀照原关键帧，只让左手先扶鞘迎刀
  const wR = frame < timing.start ? 0 : frame < timing.release[0] ? 1 : 1 - smoothstep01((frame - timing.release[0]) / (timing.release[1] - timing.release[0] - handLead));
  pose.armR += (rightSol[0] - pose.armR) * wR;
  pose.armRRoll += (rightSol[1] - pose.armRRoll) * wR;
  pose.elbowR = (pose.elbowR ?? 0) + (rightSol[2] - (pose.elbowR ?? 0)) * wR;
  // solveArm 假设肩部无绕竖轴自转，IK 接管期间把 armRYaw / armLYaw 同步归零免得手偏离握点
  if (pose.armRYaw) pose.armRYaw *= 1 - wR;
  // 左手扶鞘（左臂的 roll 在骨架里取反：Figure 的 joint 里是 -armLRoll）
  const wL = frame < timing.release[0] ? smoothstep01((frame - sStart) / (timing.tipIn - sStart)) : 1 - smoothstep01((frame - timing.release[0]) / (timing.release[1] - timing.release[0] - handLead));
  pose.armL += (leftSol[0] - pose.armL) * wL;
  pose.armLRoll += (-leftSol[1] - pose.armLRoll) * wL;
  pose.elbowL = (pose.elbowL ?? 0) + (leftSol[2] - (pose.elbowL ?? 0)) * wL;
  if (pose.armLYaw) pose.armLYaw *= 1 - wL;
  if (frame < timing.start) return { sheath: targets.sheath };
  if (!targets.bladeInHip) return { sheath: targets.sheath, bladeOut: false };
  return { sheath: targets.sheath, blade: targets.sheathInHip.clone().invert().multiply(targets.bladeInHip), bladeOut: true };
};

