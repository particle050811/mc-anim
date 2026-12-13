// 白闪从 793 移到 812，镜头在第 828 帧重归原时标。只重分配放映时间，
// 轨道中的高度、速度与天体比例仍取同一物理钟。主片和加载计划都用此函数。
import { hermite } from '@engine/core/数学.ts';
import { cloudEnd, spaceCut } from './轨道.ts';

const begin = 33 / 60;
const climb = 42 / 60;
export const jumpSec = 77 / 60;
const rejoin = 93 / 60;
const rate = (spaceCut - cloudEnd) / (jumpSec - climb);

export function ascentClock(filmSec: number) {
  if (filmSec <= begin || filmSec >= rejoin) return filmSec;
  if (filmSec < climb) {
    const span = climb - begin;
    return hermite(begin, span, cloudEnd, span * rate, (filmSec - begin) / span);
  }
  if (filmSec < jumpSec) return cloudEnd + (filmSec - climb) * rate;
  const span = rejoin - jumpSec;
  return hermite(spaceCut, span, rejoin, span, (filmSec - jumpSec) / span);
}
