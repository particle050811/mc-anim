import { shotTerrainView } from '../../手书/镜头地形.ts';
import { views } from './镜头表.ts';
import seg from './段.ts';

// 几个视图都不用地形包
export default shotTerrainView(seg, views, 0);
