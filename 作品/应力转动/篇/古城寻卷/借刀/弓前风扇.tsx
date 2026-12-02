// 黄叛弓前的鼓风机虚影和它吹出的风道（风矢：机械动力鼓风机的 EncasedFan ghost、散花风道）。
// 每支箭一个：位置、朝向、显隐由各拍的 bowFans 给（戏/类型.ts 的 BowFanSpec，画面.tsx 换成这里的 BowWindFan），风开多大（转速、快放）跟着那一箭。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/model/parts.tsx';
import { EncasedFan } from '@库/物品/鼓风机.tsx';
import { scatterDuct, AirFlowQuads, ductLength } from '@库/特效/气流.tsx';

export type BowWindFan = {
  visibility: number; // 0～1
  dir: V3; // 风向（= 箭的方向）
  心: V3;
  mouth: V3; // 出风口
  sideLength: number;
  spinStart: number; // 开始转的场时刻
  windStop: number; // 不再出新风的场时刻
  rotSpeedRpm: number; // rpm（风道长度照 ductLength 按边长缩）
  fastForward: number;
  seed: number;
};
const fanQuat = (d: V3) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d[0], d[1], d[2]));

export const BowFans: React.FC<{ t: number; fans: BowWindFan[] }> = ({ t, fans }) => {
  const airflow = fans.flatMap((fan) =>
    scatterDuct({
      seed: fan.seed,
      storyTime: t,
      sideLength: fan.sideLength,
      outlet: fan.mouth,
      windDir: fan.dir,
      rotSpeedRpm: fan.rotSpeedRpm,
      maxDist: ductLength(fan.rotSpeedRpm) * fan.sideLength,
      fastForward: fan.fastForward,
      spawnDist: [0, 0.5 * fan.sideLength],
      start: fan.spinStart + 0.05,
      end: fan.windStop,
    }),
  );
  return (
    <>
      {fans.map((fan) => (
        <group key={fan.seed} position={fan.心} quaternion={fanQuat(fan.dir)} scale={fan.sideLength}>
          <EncasedFan spin={(t - fan.spinStart) * 720 * (fan.rotSpeedRpm / 256)} thickBlades ghost opacity={0.55 * fan.visibility} />
        </group>
      ))}
      {airflow.length > 0 && <AirFlowQuads items={airflow} />}
    </>
  );
};
