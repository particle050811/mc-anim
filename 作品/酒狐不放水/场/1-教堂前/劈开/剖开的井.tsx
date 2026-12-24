// 镜头跟着断链从柱子升到亚波伦脚下的那一路：把地底从链子跟前竖着剖开，看得见链子穿过下界岩、基岩，一直连到她脚底。
// 地形、灯、岩浆湖都是 地下.tsx 那一套，石头只留链子这边往东的；地面上的场地照画，镜头平着升出地面时两边正好接上。
import React from 'react';
import * as THREE from 'three';
import { baseMaterial } from '../../../地点/基地/材质.ts';
import { buildMeshes } from '../../../地点/基地/网格.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { buildUnderground } from '../地下洞.ts';
import { Underground } from '../地下.tsx';

/** 剖在哪一列：井宽四格（x 50～54），留下东边三格，链子在当中 */
const openX = 51;
let built: THREE.Mesh[] | undefined;
const rock = () => {
  if (built) return built;
  const g = buildUnderground(), wide = g.size[0], gone = openX - g.min[0];
  for (let i = 0; i < g.cells.length; i++) if (i % wide < gone) g.cells[i] = 0;
  return (built = buildMeshes({ grid: g }).parts.map(({ 种类: kind, geometry }) => { const m = new THREE.Mesh(geometry, baseMaterial(kind)); m.frustumCulled = false; return m; }));
};
/** eyeZ 镜头多高：灯跟着镜头走，剖面上只有跟前这一段亮，出了地面就收掉 */
export const OpenShaft: React.FC<{ sec: number; eyeZ: number }> = ({ sec, eyeZ }) => (
  <>
    <Underground sec={sec} rock={rock} />
    <pointLight position={[pillar.x - 5, -pillar.z - 1.5, Math.min(eyeZ, 5)]} color="#d8b6ff" intensity={eyeZ < -3 ? 16 : 34} distance={13} decay={1.4} />
  </>
);
