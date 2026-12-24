// 红圈（4:2～6:2）：她拿自己当饵站进陨石的落点，酒狐把剑升到她头顶落下来钉住两扇翅膀，陨石炸开的同一帧一记居合，头一刀真伤。
// 只总装，纯数据：时刻和走位在 红圈-走位，镜头在 红圈-机位。
import { starts } from './交接.ts';
import { shots } from './红圈-机位.ts';
import { cue, foxAt, frame, herAt, meteorAt, slow } from './红圈-走位.ts';
import { cut, key } from './小工具.ts';
import type { Act, FoxGear } from './类型.ts';

const drawn: FoxGear = { hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }, inSheath: FoxGear = { ...drawn, hold: 'none' };
export const circle: Act = {
  name: '红圈', from: starts.circle, to: starts.trio,
  fox: {
    at: foxAt, gear: (t) => (t >= cue.sheathed && t < cue.hit - 5 * frame ? inSheath : drawn), faces: [{ t: starts.circle, face: 'fierce' }],
    poses: [key(starts.circle + 2 * frame, 'sweepWind'), ...cut(cue.cut, 'sweepWind', 'sweepEnd').slice(1), key(cue.out, 'guard'), key(cue.in, 'sweepWind'), ...cut(cue.sweep, 'sweepWind', 'sweepEnd').slice(1), key(cue.press, 'guard'), key(cue.pinned, 'chopEnd'), key(cue.sheathed, 'noto'), ...slow.keys([key(slow.act(cue.hit) - 5 * frame, 'iai'), key(slow.act(cue.hit), 'sweepEnd', 'snap'), key(slow.act(cue.end) - 2 * frame, 'riseEnd')])],
  },
  her: {
    at: herAt, bars: [{ start: starts.circle, dest: starts.circle + 0.2, pose: '站立' }], faces: [{ t: starts.circle, face: 'smirk' }], cuts: [cue.back], gone: [[cue.smoke + 2 * frame, cue.back], [cue.eyes, cue.wide]],
    moves: [{ t: starts.circle + 8 * frame, pose: 'skid' }, { t: cue.back, pose: 'stomp' }, { t: cue.eyes, pose: 'stomp' }, { t: cue.pinned, pose: 'startle' }, { t: cue.sheathed, pose: 'startle' }, { t: cue.raise, pose: 'callHigh' }, { t: cue.hit, pose: 'callHigh' }, { t: cue.hit + 5 * frame, pose: 'reel', ease: 'snap' }, { t: cue.end, pose: 'reel' }],
  },
  rocks: [{ from: starts.circle, to: cue.end + 0.6, at: meteorAt, size: 4.4, seed: 12, cutAt: cue.hit, cutDir: [0.2, 0.3, 1], quiet: true }],
  shots, health: [[cue.hit, 0.85]], stops: [[cue.hit, 6 * frame]], blinks: [{ out: cue.out, in: cue.in }], blows: [{ t: cue.hit, who: 'her', kind: 'hurt', strength: 1.6 }],
};
