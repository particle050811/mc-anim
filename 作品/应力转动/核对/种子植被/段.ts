// 只用于主世界植被验收。取材命令随地形版本表登记，无角色、无声。
import { checkSeg } from '@engine/段/核对段.ts';
import { duration, packs } from './机位.ts';

export default checkSeg({ sec: duration, terrain: packs });
