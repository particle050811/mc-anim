// 漫行四镜（S01～S04）的共用机位：侧拍，胸口高，下半身切出画外；主角走得比镜头快一点，一镜里在画面上往右挪一截，四镜接起来从左走到右（参考片 0～10.5 秒）。
import type { Cam } from '@engine/core/机位.ts';
import { lerp } from '@engine/core/数学.ts';
import { stepAt } from '../演出/摆动.ts';
import { liveCam } from '../演出/卡点.ts';
import type { ShotClock } from '../演出/镜头.ts';

const lens = 46;
const away = 4.3;
/** 主角那一层画面有多宽（米） */
export const walkWidth = (away * 36) / lens;
/** 一拍一步，一步多远（米） */
const strideM = 0.42;

/** 主角在舞台 x 上的位置：一拍一步，落脚时慢一点，中间不停 */
export const walkX = (clock: ShotClock, startFilm: number) => (stepAt(clock.film).travelled - stepAt(startFilm).travelled) * strideM;

/** from、to：镜头开头和结尾，主角在画面的几分之几处 */
/** low：抬高往下看，露出脚边和身后两米地（S03 的脚印） */
export const walkCam = (clock: ShotClock, startFilm: number, from: number, to: number, low = false): Cam => {
  // 镜头匀速平移，主角一步一步地走
  const steady = (clock.sec / 0.6491) * strideM;
  const x = steady - (lerp(from, to, clock.k) - 0.5) * walkWidth;
  return liveCam(low ? { pos: [x, -away, 1.75], tgt: [x, 0, 0.98], lens: 38 } : { pos: [x, -away, 1.18], tgt: [x, 0, 1.42], lens }, clock.k, clock.film, { punch: 0.006, push: 0.02 });
};
