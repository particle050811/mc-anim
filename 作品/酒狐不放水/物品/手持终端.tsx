// 左手举着的 AE2 无线终端：物品贴图照 item/generated 挤出一像素厚，立在手心，正反两面的屏幕都自己发亮。单位是模型像素，挂在 LeftHandLocator 上。
import React from 'react';
import * as THREE from 'three';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png } from '@engine/model/贴图.ts';
import handheldPng from 'asset:贴图/界面/AE终端/wireless_crafting_terminal';

const layers = [{ tex: png(handheldPng) }];
/** 贴图上屏幕是第 4～11 列、第 5～12 行；亮过 1 才会泛光 */
const screen = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, 2.4), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
/** 屏幕在终端自己的坐标里：正中往下一格，边长半个物品 */
export const terminalScreen = { y: -1 / 16, size: 0.5 } as const;
/** 手捏着下沿；胳膊往前伸直的时候，屏幕立直、正对着外面 */
const seat = { position: [-1.14, -0.5, -3.7], rotation: [1.95, 1, 2.55], scale: 9 } as const;
/** 终端自己的坐标 → 手心：算屏幕落在画面哪里用 */
export const terminalMount = new THREE.Matrix4().makeTranslation(...seat.position).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...seat.rotation))).multiply(new THREE.Matrix4().makeScale(seat.scale, seat.scale, seat.scale));
export const HandTerminal: React.FC = () => (
  <group position={seat.position} rotation={seat.rotation} scale={seat.scale}>
    <ItemSprite layers={layers} emissive={0.35} shadow={false} />
    {[-0.034, 0.034].map((z) => <mesh key={z} position={[0, terminalScreen.y, z]} material={screen}><planeGeometry args={[terminalScreen.size, terminalScreen.size]} /></mesh>)}
  </group>
);
