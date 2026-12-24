// 院子南头的三棵樱花树 `GateTrees`，只在开头三镜里画，打戏要在这块空地上跑，所以不并进 战场.ts 那片林子。长法、材质都用那边的。
// 一棵罩着酒狐，树干在第一镜的右边；一棵在画外西南边，低低扫过来的火光被它的树冠挡住，她的脸才沉在影子里；一棵在她身后，从教堂的门洞里望出去看得见。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { cutoutDepth } from '../基地/材质.ts';
import { Builder } from '../基地/搭建.ts';
import { buildMeshes } from '../基地/网格.ts';
import { cherry } from './战场.ts';
import { fieldMaterial } from './战场材质.ts';
import { markCrowns } from './战场景.tsx';

/** 树干在哪一格（教堂结构的坐标：x 东、z 南） */
const trees = [{ x: 50, z: 101, seed: 12 }, { x: 25, z: 121, seed: 1 }, { x: 45, z: 117, seed: 14 }] as const;
const grow = ({ x, z, seed }: (typeof trees)[number]) => {
  const b = new Builder([x - 14, 4, z - 14], [x + 14, 30, z + 14]);
  b.part = '院口樱花';
  cherry(b, x, z, seed);
  b.finish();
  return buildMeshes({ grid: b }).parts.map(({ 种类: kind, geometry }) => {
    if (kind === '镂空') markCrowns(geometry, b);
    const m = new THREE.Mesh(geometry, fieldMaterial(kind));
    m.name = `院口樱花-${x}-${kind}`;
    m.castShadow = m.receiveShadow = true;
    if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
    return m;
  });
};
export const GateTrees: React.FC = () => { const meshes = useMemo(() => trees.flatMap(grow), []); return <>{meshes.map((m) => <primitive key={m.name} object={m} />)}</>; };
