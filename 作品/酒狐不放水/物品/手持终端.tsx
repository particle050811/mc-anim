// 左手举着的 AE2 无线终端：物品贴图照 item/generated 挤出一像素厚，立在手心，屏幕朝着她的脸；屏幕那一块自己发亮。单位是模型像素，挂在 LeftHandLocator 上。
import React from 'react';
import * as THREE from 'three';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png } from '@engine/model/贴图.ts';
import handheldPng from 'asset:贴图/界面/AE终端/wireless_crafting_terminal';

const layers = [{ tex: png(handheldPng) }];
/** 贴图上屏幕是第 4～11 列、第 5～12 行；亮过 1 才会泛光 */
const screen = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, 2.4), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
export const HandTerminal: React.FC = () => (
  <group position={[0, -1.5, -3.2]} rotation={[-0.5, 0, 0]} scale={9}>
    <ItemSprite layers={layers} emissive={0.35} shadow={false} />
    {[-0.034, 0.034].map((z) => <mesh key={z} position={[0, -1 / 16, z]} material={screen}><planeGeometry args={[0.5, 0.5]} /></mesh>)}
  </group>
);
