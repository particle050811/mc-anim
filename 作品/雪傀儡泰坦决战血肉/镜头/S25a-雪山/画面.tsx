// S25a 雪山、S25b 余光共用：巨山没了，是一座干净的雪山，清晨的斜光。山顶半埋着一颗裂了的南瓜头，眼里最后一点光灭掉；风从山尖上吹下一缕雪。
import { useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { HalfBuriedHead } from '../../角色/半埋南瓜.tsx';
import { Spindrift } from '../../冰雪/暴风雪.tsx';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt, realSec } from '../../演出/节拍.ts';
import { headAt, headScene, headSize, headYaw } from './山顶台阶.ts';
import { emberAt } from './镜头.ts';
import { HeadDrift } from './雪堆.tsx';

const cloudMaterials = [new THREE.MeshBasicMaterial({ color: '#ffe3cc' }), new THREE.MeshBasicMaterial({ color: '#e3cfe0' })];
/** 远处低低的几缕方块云，离镜头七百米开外：上半截被晨光照暖，底下一层灰粉。layer 0 是上半截 */
const FarClouds: React.FC<{ sec: number; layer: 0 | 1 }> = ({ sec, layer }) => {
  const boxes = useMemo(() => {
    const r = mulberry32(12), list: { x: number; y: number; z: number; w: number }[] = [];
    for (const [x, z, wide] of [[-560, 330, 190], [-330, 250, 120], [330, 300, 170], [610, 390, 150], [470, 215, 110]] as const) {
      const n = Math.round(wide / 13);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n - 0.5, body = (1 - (2 * u) ** 2) * (0.6 + 0.6 * r());
        for (let j = 0; j < 1 + Math.round(body * 1.6); j++) list.push({ x: x + u * wide * 1.6, y: 720 + 60 * r(), z: z + j * 7 + 4 * r(), w: 12 + 14 * r() });
      }
    }
    return list;
  }, []);
  return <Blocks max={boxes.length} material={cloudMaterials[layer]!} id={30} weight={0} shadow={false} draw={(pen) => { for (const b of boxes) pen.box([b.x + sec * 2.4, b.y - layer * 0.5, b.z - layer * 3.4], [b.w, 14, layer ? 4 : 7], { tile: tiles.snow }); }} />;
};

const picture: ShotPicture = {
  // 南瓜和身边的雪用场景坐标：雪堆的格子要和地形对齐
  world: ({ clock }) => (
    <>
      <HalfBuriedHead at={headScene} yaw={headYaw} size={headSize} glow={2 * emberAt(realSec(clock.film))} color="#ffb45e" sunk={1} snowy />
      <HeadDrift />
    </>
  ),
  content: ({ clock }) => (
    <>
      {/* 推近以后一粒有好几个像素，粒子要细，不然像一把爆米花 */}
      <Spindrift at={[headAt[0] + 14, headAt[1] + 2, headAt[2] + 4]} film={clock.film} span={40} height={9} deep={7} wind={16} size={0.055} swirl={1.6} count={3600} color="#fff1e2" strength={0.75} />
      <FarClouds sec={realSec(clock.film) - beatAt(25)} layer={1} />
      <FarClouds sec={realSec(clock.film) - beatAt(25)} layer={0} />
    </>
  ),
};
export default picture;
