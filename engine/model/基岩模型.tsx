// 基岩版模型（Bedrock geometry JSON）渲染：Blockbench / GeckoLib / YSM / 车万女仆这些模组的模型都是这个格式。
// 数据由取材配方（旧项目 工具/游戏取材/导出模型.py）从 jar 里照抄出来（骨骼、cube 数值不动），模型 json 和贴图 png 各登记成一个资产。
//
// 坐标换算（都在这个文件里做，导出的 JSON 保持文件原样）：
// - 文件里的单位是像素（16 像素 = 1 格），Y 朝上，模型正面朝 -Z。
// - 文件的 X 轴和渲染用的右手系是反的：读进来时 pivot.x 取负、cube 的 origin.x 变成 -(origin.x + size.x)，
//   旋转角 [x, y, z] 变成欧拉角 (-x, -y, z)、顺序 ZYX（和 Blockbench 读基岩模型的做法一样）。
//   换完以后：+X 是角色的右手边，-Z 是正面。文件里名字带 Right 的骨骼 pivot.x 是负数，就是这个原因。
// - 动画（BonePose）用基岩动画文件的约定：rot 和骨骼自带的 rotation 相加（不是相乘），pos 的 x 同样取负。
//   所以 pose 里的数值可以直接照抄 .animation.json。rot.x 正 = 低头 / 手脚往后摆，rot.y 正 = 往右转。
// - 最外层再转到场景坐标：Z 朝上，正面朝 +Y，右手在 +X，原点 = 模型文件的原点（脚底）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { type EntityTexture, entityTexture } from './贴图方盒.tsx';
import { boneEuler, boneGeometry, type BedrockBone, type BonePose, type N3 } from './基岩骨骼.ts';
import { type BendChain, type PreparedChain, boneMatrixTable, deformBendChain, prepareBendChain } from './连续弯曲.ts';

export { boneGeometry, type BedrockBone, type BedrockCube, type BonePose, type BoneQuad } from './基岩骨骼.ts';
// texture：贴图像素。导出的 JSON 里只有尺寸，组件里用 png() 读贴图资产再填进来
export type BedrockModel = { texW: number; texH: number; bones: BedrockBone[]; texture: EntityTexture };

type Built = {
  roots: string[];
  children: Map<string, string[]>;
  bones: Map<string, BedrockBone>;
  geo: Map<string, THREE.BufferGeometry>;
  mat: THREE.Material;
};
const cache = new WeakMap<BedrockModel, Built>();
const build = (model: BedrockModel): Built => {
  let built = cache.get(model);
  if (built) return built;
  const bones = new Map(model.bones.map((x) => [x.name, x]));
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  const geo = new Map<string, THREE.BufferGeometry>();
  for (const bone of model.bones) {
    if (bone.parent && bones.has(bone.parent)) children.set(bone.parent, [...(children.get(bone.parent) ?? []), bone.name]);
    else roots.push(bone.name);
    const geom = boneGeometry(bone, model.texW, model.texH);
    if (geom) geo.set(bone.name, geom);
  }
  // 游戏里实体模型是镂空不透明、不剔除背面（entityCutoutNoCull）
  const mat = new THREE.MeshStandardMaterial({ map: entityTexture(model.texture), roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide });
  built = { roots, children, bones, geo, mat };
  cache.set(model, built);
  return built;
};

// 模型里某根骨骼 pivot 在场景坐标里的静止位置（格），摆姿态时算挂点、对位用
export const bonePivot = (model: BedrockModel, name: string, scale = 1 / 16): N3 => {
  const pivot = build(model).bones.get(name)!.pivot;
  return [-pivot[0] * scale, -pivot[2] * scale, pivot[1] * scale];
};

/** 一条弯曲链这一刻的网格（连续弯曲.ts）：链上的骨骼缩成 0 就不画（同骨骼的显隐） */
const BentChainMesh: React.FC<{ model: BedrockModel; chain: PreparedChain; pose: Record<string, BonePose>; material: THREE.Material }> = ({ model, chain, pose, material }) => {
  const restMatrix = useMemo(() => boneMatrixTable(model.bones, chain.owners), [model, chain]);
  const geometry = useMemo(() => {
    const current = boneMatrixTable(model.bones, chain.owners, pose);
    if (chain.owners.some((name) => Math.abs(current(name).determinant()) < 1e-12)) return null;
    const { position, normal } = deformBendChain(chain, restMatrix, current);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(chain.uv, 2));
    return g;
  }, [model, chain, pose, restMatrix]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && <mesh geometry={geometry} material={material} castShadow receiveShadow />;
};

export const BedrockModelView: React.FC<{
  model: BedrockModel;
  pose?: Record<string, BonePose>;
  scale?: number; // 一像素是多少格；原版实体是 1/16，YSM 玩家模型还要再乘 ysm.json 的 height_scale（默认 0.7）
  attach?: Record<string, React.ReactNode>; // 挂在某根骨骼上的东西：在该骨骼的坐标系里（原点 = pivot，单位像素，Y 朝上，正面 -Z）
  /** 关节处连续弯的链（连续弯曲.ts）：链上和子孙骨骼的方盒不按刚体画，按这一刻的姿势合成一份弯过的网格 */
  bendChains?: readonly BendChain[];
}> = ({ model, pose = {}, scale = 1 / 16, attach, bendChains }) => {
  const built = useMemo(() => build(model), [model]);
  const chains = useMemo(() => bendChains?.map((c) => prepareBendChain(model, c)) ?? [], [model, bendChains]);
  const bentBones = useMemo(() => new Set(chains.flatMap((c) => c.owners)), [chains]);
  const renderBone = (name: string, parentPivot: number[]): React.ReactNode => {
    const bone = built.bones.get(name)!;
    const bonePose = pose[name];
    const poseScale = bonePose?.scale ?? 1;
    const sv = typeof poseScale === 'number' ? [poseScale, poseScale, poseScale] : poseScale;
    if (sv[0] === 0 && sv[1] === 0 && sv[2] === 0) return null;
    const restRot = bone.rotation ?? [0, 0, 0];
    const ar = bonePose?.rot ?? [0, 0, 0];
    const ap = bonePose?.pos ?? [0, 0, 0];
    const geom = built.geo.get(name);
    return (
      <group
        key={name}
        position={[-(bone.pivot[0] - parentPivot[0]) - ap[0], bone.pivot[1] - parentPivot[1] + ap[1], bone.pivot[2] - parentPivot[2] + ap[2]]}
        rotation={boneEuler([restRot[0] + ar[0], restRot[1] + ar[1], restRot[2] + ar[2]])}
        scale={sv as N3}
      >
        {geom && !bentBones.has(name) && <mesh geometry={geom} material={built.mat} castShadow receiveShadow />}
        {attach?.[name]}
        {built.children.get(name)?.map((c) => renderBone(c, bone.pivot))}
      </group>
    );
  };
  return (
    <group rotation={[Math.PI / 2, 0, 0]} scale={scale}>
      {built.roots.map((n) => renderBone(n, [0, 0, 0]))}
      {chains.map((c) => (
        <BentChainMesh key={c.bones.join('→')} model={model} chain={c} pose={pose} material={built.mat} />
      ))}
    </group>
  );
};
