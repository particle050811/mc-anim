import { shotTerrainView } from '../../手书/镜头地形.ts';
import { shots } from './镜头表.ts';
import seg from './段.ts';

export default shotTerrainView(seg, shots, seg.sceneWindow!.startSec);
