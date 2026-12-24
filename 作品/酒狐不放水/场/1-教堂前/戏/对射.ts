// 对射（2:2～4:2，一镜到底）：远的怎么变近。她拿弓压着射，酒狐被顶得往后退；她抽空朝天射一支红箭召陨石，酒狐才腾出手亮出八把剑；她去打剑，他脚下空了，冲进来，十字劈开大火球，顺着扎在她翅膀上的那把剑瞬步到她跟前。这里只总装，纯数据。
import { blinks, starts } from './交接.ts';
import { shots } from './对射-机位.ts';
import { foxAt, herAt } from './对射-走位.ts';
import { key } from './小工具.ts';
import type { Act } from './类型.ts';

export const salvo: Act = {
  name: '对射', from: starts.salvo, to: starts.circle,
  fox: { at: foxAt, poses: [key(starts.salvo, 'guard'), key(starts.circle - 0.1, 'guard')], faces: [{ t: starts.salvo, face: 'fierce' }], gear: () => ({ hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }) },
  her: { at: herAt, bars: [{ start: starts.salvo, dest: starts.salvo + 0.3, pose: '悬停' }], faces: [{ t: starts.salvo, face: 'smirk' }] },
  shots,
  blinks: [{ out: blinks.toHer[0], in: blinks.toHer[1] }],
};
