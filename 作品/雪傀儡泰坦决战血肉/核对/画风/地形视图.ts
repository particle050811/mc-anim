import { shotTerrainView } from '../../演出/镜头地形.ts';
import { checkShots } from './镜头表.ts';
import seg from './段.ts';

export default shotTerrainView(seg, checkShots, 0);
