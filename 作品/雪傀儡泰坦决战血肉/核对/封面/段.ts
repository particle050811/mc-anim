// 核对-封面：B 站封面的静帧，一秒一个方案（镜头表.ts）。没有声音。
import { checkSeg } from '@engine/段/核对段.ts';
import { packsOf } from '../../手书/镜头.ts';
import { shots } from './镜头表.ts';

export default checkSeg({ sec: shots.length, terrain: packsOf(shots) });
