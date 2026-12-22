// 核对-地形导览：选点里的舞台一秒一个（镜头表.ts），换了地形包、挪了选点以后出一遍静帧就知道哪里不对。没有声音。
import { checkSeg } from '@engine/段/核对段.ts';
import { packsOf } from '../../演出/镜头.ts';
import { shots } from './镜头表.ts';

export default checkSeg({ sec: shots.length, terrain: packsOf(shots) });
