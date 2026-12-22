// S25 雪山：巨山没了，是一座干净的雪山，清晨的斜光。山顶半埋着一颗裂了的南瓜头，眼里最后一点光慢慢灭掉，风从山尖上吹下一缕雪。
import { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, mulberry32 } from '@engine/core/数学.ts';
import { HalfBuriedHead } from '../../角色/半埋南瓜.tsx';
import { Spindrift } from '../../冰雪/暴风雪.tsx';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { emberAt } from './镜头.ts';

const { seat } = mountainOn('wide');
/** 封山包的山顶平台离坐面多高（读地形包量的），南瓜的前脸要探到平台前沿，从山下才看得见 */
const summit = 23;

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
  content: ({ clock }) => (
    <>
      <HalfBuriedHead at={[seat[0], seat[1] - 4, seat[2] + summit]} yaw={-9} size={1.7} glow={clamp01(emberAt(clock.sec))} />
      <Spindrift at={[seat[0] + 10, seat[1] - 6, seat[2] + summit - 2]} film={clock.film} span={46} height={12} wind={16} size={0.5} count={420} color="#fff1e2" strength={0.8} />
      <FarClouds sec={clock.sec} layer={1} />
      <FarClouds sec={clock.sec} layer={0} />
    </>
  ),
};
export default picture;
