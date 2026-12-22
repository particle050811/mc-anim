// S25a、S25b 南瓜身边补的雪，高低在 山顶台阶.ts。用场景坐标，格子和地形对齐，放在画面的 world 里；描边号跟地形一样，接缝上才没有线。
import { hash2 } from '@engine/core/噪声.ts';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import { terrainInk } from '../../演出/后期.ts';
import { snowColumns } from './山顶台阶.ts';

export const HeadDrift: React.FC = () => (
  <Blocks
    max={snowColumns.length}
    {...terrainInk}
    draw={(pen) => {
      for (const p of snowColumns) pen.box([p.x, p.y, (p.low + p.top) / 2], [1, 1, p.top - p.low], { tile: hash2(Math.floor(p.x), Math.floor(p.y), 5) > 0.86 ? tiles.powder : tiles.snow, tall: p.top - p.low, whiten: 0.35 });
    }}
  />
);
