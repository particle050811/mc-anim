// 亚波伦手上、蛛腿上另外挂的东西：杖交给蛛腿拿着时把它从右手挪到蛛腿捏着的地方；两只手伸出来的食指。平时杖照 <GirlYaBoLun holdWand /> 拿在右手里，这里什么都不给。
import React from 'react';
import * as THREE from 'three';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { GirlYaBoLunCreature } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { gripPoint, heldStaffMatrix, NetherWand } from '@库/物品/下界魔杖.tsx';
import { vNorm, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { pointing, slideOf, wandLine, type Bones } from './亚波伦骨架.ts';

const model = GirlYaBoLunCreature.definition.model as { bones: readonly BedrockBone[] }, scale = GirlYaBoLunCreature.definition.scale!;
/** 杖自己的空间（一格的物品）放到她身上缩成多大 */
const wandScale = 16 * scale;
const glove = new THREE.MeshStandardMaterial({ color: '#d9d8d8', roughness: 0.9 }), up = new THREE.Vector3(0, 1, 0);
/** 食指：从手心里伸出来，指尖正好停在 to。模型的手是一个方块，没有手指 */
const finger = new THREE.BoxGeometry(0.8, 1, 0.8).translate(0, -0.5, 0);
const fingers = (bones: Bones) => pointing(bones).map(({ from, to, out }, i) => {
  const way = vSub(to, from), length = Math.hypot(...way);
  return <mesh key={i} geometry={finger} material={glove} castShadow receiveShadow position={[from[0] + way[0] * out, from[1] + way[1] * out, from[2] + way[2] * out]} quaternion={new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...vNorm(way)))} scale={[1, length * out, 1]} />;
});

/** table 是盖好招式以后的整张骨骼表 */
export const handAttach = (bones: Bones, table: Readonly<Record<string, BonePose>>): Record<string, React.ReactNode> => {
  const pointed = fingers(bones);
  if ((bones.carry?.pos?.[6] ?? 0) <= 0) return pointed.length ? { UpBody: <>{pointed}</> } : {};
  // 杖绕自己那根轴转多少照它在手里的样子，只把方向从手里那条线转到现在这条线：交接时不会突然翻个面
  // wandLine 给的是没算整个身子倾斜的身体坐标，这里两根骨骼的矩阵也都不算它；画的时候挂在 UpBody 底下，自然跟着斜
  const line = wandLine(bones), inHand = wandLine({ ...bones, carry: {} }), held = new THREE.Quaternion(), upright = { ...table, MAllBody: {} };
  skeletonMatrix(model, 'RightHandLocator', upright, scale).multiply(heldStaffMatrix()).decompose(new THREE.Vector3(), held, new THREE.Vector3());
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...inHand.axis), new THREE.Vector3(...line.axis)).multiply(held);
  const at = new THREE.Matrix4().compose(new THREE.Vector3(...line.grip), turn, new THREE.Vector3(wandScale, wandScale, wandScale)).multiply(new THREE.Matrix4().makeTranslation(-gripPoint[0], slideOf(bones) - gripPoint[1], -gripPoint[2]));
  const matrix = skeletonMatrix(model, 'UpBody', upright, scale).invert().multiply(at);
  return { RightHandLocator: <group />, UpBody: <>{pointed}<group matrix={matrix} matrixAutoUpdate={false}><NetherWand /></group></> };
};
