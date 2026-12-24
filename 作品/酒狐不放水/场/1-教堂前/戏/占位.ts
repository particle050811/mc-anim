// 占位的戏（纯数据）：这一段还没做出来时先顶着，两个人从上一个交接点匀速走到下一个，侧面一个机位看着。整场载得进来，前后段能照交接点接着做。做好一段就把那个文件整个换掉，这里不用动。
import type { V3 } from '@engine/core/坐标.ts';
import { moveTrack } from '../轨.ts';
import { starts } from './交接.ts';
import { cam, key, lift } from './小工具.ts';
import type { Act, FoxGear } from './类型.ts';

type Spot = { fox: V3; her: V3 };
/** 抽刀以前：右手一把刀，头侧戴着狐狸面具，腰上只有一把的鞘。抽刀以后两只手都有刀，面具已经甩掉 */
const single: FoxGear = { hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }, both: FoxGear = { hold: 'both', weapon: 'dual', sheaths: true };

/** from、to 是场里的秒，start、end 是两头谁站在哪（离地几格） */
export const placeholder = (name: string, from: number, to: number, start: Spot, end: Spot): Act => {
  const foxAt = moveTrack(lift([{ t: from, p: start.fox }, { t: to, p: end.fox, ease: 'smooth' }])), herAt = moveTrack(lift([{ t: from, p: start.her }, { t: to, p: end.her, ease: 'smooth' }]));
  return {
    name, from, to,
    fox: { at: foxAt, poses: [key(from, 'guard'), key(to - 0.1, 'guard')], faces: [{ t: from, face: 'fierce' }], gear: () => (from < starts.draw ? single : both) },
    her: { at: herAt, bars: [{ start: from, dest: from + 0.3, pose: Math.max(start.her[2], end.her[2]) > 0.3 ? '悬停' : '站立' }], faces: [{ t: from, face: 'smirk' }] },
    shots: [{ name: `占位-${name}`, from, cam: (t) => {
      const f = foxAt(t), h = herAt(t), mid: V3 = [(f[0] + h[0]) / 2, (f[1] + h[1]) / 2, (f[2] + h[2]) / 2 + 1.1], far = Math.max(7, Math.hypot(f[0] - h[0], f[1] - h[1]) * 1.15);
      return cam([mid[0] + far * 0.18, mid[1] - far, mid[2] + far * 0.16], mid, 44);
    } }],
  };
};
