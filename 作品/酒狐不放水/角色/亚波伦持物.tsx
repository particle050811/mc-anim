// 亚波伦手上、蛛腿上另外挂的东西：杖交给蛛腿拿着时把它从右手挪到蛛腿捏着的地方；手贴着脸时染成脸的肤色。平时杖照 <GirlYaBoLun holdWand /> 拿在右手里，手是贴图上的灰白，这里什么都不给。
import React from 'react';
import * as THREE from 'three';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { GirlYaBoLunCreature } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { gripPoint, heldStaffMatrix, NetherWand } from '@库/物品/下界魔杖.tsx';
import { slideOf, wandLine, type Bones } from './亚波伦骨架.ts';

const model = GirlYaBoLunCreature.definition.model as { bones: readonly BedrockBone[] }, scale = GirlYaBoLunCreature.definition.scale!;
/** 杖自己的空间（一格的物品）放到她身上缩成多大 */
const wandScale = 16 * scale;

/** 手露在袖口外面的那一截方块（小臂的骨骼坐标，像素；模型两只手都偏在同一边），比模型的大一丝，正好盖住 */
const handBlock = new THREE.BoxGeometry(2.54, 2.1, 2.54).translate(-0.08, -5.63, 0.5), gloveGray = new THREE.Color('#d9d8d8'), faceSkin = new THREE.Color('#f6ded2');
/** 贴图上手是灰白的，贴在脸边像两块方糖：手挨着脸的动作里染成脸的肤色（招式表的 bare 记染几成），别的时候不动 */
const bareHands = (share: number) => { const hand = <mesh geometry={handBlock} castShadow receiveShadow><meshStandardMaterial color={gloveGray.clone().lerp(faceSkin, share)} roughness={0.9} /></mesh>; return { RightForeArm: hand, LeftForeArm: hand }; };

/** table 是盖好招式以后的整张骨骼表 */
export const handAttach = (bones: Bones, table: Readonly<Record<string, BonePose>>): Record<string, React.ReactNode> => {
  const share = bones.bare?.pos?.[0] ?? 0, hands = share > 0 ? bareHands(share) : {};
  if ((bones.carry?.pos?.[6] ?? 0) <= 0) return hands;
  // 杖绕自己那根轴转多少照它在手里的样子，只把方向从手里那条线转到现在这条线：交接时不会突然翻个面
  // wandLine 给的是没算整个身子倾斜的身体坐标，这里两根骨骼的矩阵也都不算它；画的时候挂在 UpBody 底下，自然跟着斜
  const line = wandLine(bones), inHand = wandLine({ ...bones, carry: {} }), held = new THREE.Quaternion(), upright = { ...table, MAllBody: {} };
  skeletonMatrix(model, 'RightHandLocator', upright, scale).multiply(heldStaffMatrix()).decompose(new THREE.Vector3(), held, new THREE.Vector3());
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...inHand.axis), new THREE.Vector3(...line.axis)).multiply(held);
  const at = new THREE.Matrix4().compose(new THREE.Vector3(...line.grip), turn, new THREE.Vector3(wandScale, wandScale, wandScale)).multiply(new THREE.Matrix4().makeTranslation(-gripPoint[0], slideOf(bones) - gripPoint[1], -gripPoint[2]));
  const matrix = skeletonMatrix(model, 'UpBody', upright, scale).invert().multiply(at);
  return { ...hands, RightHandLocator: <group />, UpBody: <group matrix={matrix} matrixAutoUpdate={false}><NetherWand /></group> };
};
