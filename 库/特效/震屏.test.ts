// 震屏、打击停顿：时间的纯函数（同一秒算两遍一样）、命中那一帧就晃（帧时刻相减带浮点误差也算进去）、晃完原样返回机位；停顿和反函数互逆。
import { describe, expect, it } from 'vitest';
import type { Cam } from '../../engine/core/机位.ts';
import { actionToWallSec, cameraShake, hitStop, shakeCam, shakePresets, type HitStop, type Impact } from './震屏.ts';

// 往 +Y 看：画面右边是 +X
const cam: Cam = { pos: [0, -10, 2], tgt: [0, 0, 1], lens: 30 };

describe('震屏', () => {
  const impacts: Impact[] = [{ ...shakePresets.heavy, sec: 0.4, dir: [1, 0, 0] }];
  it('冲击之前、晃完以后原样返回同一个机位对象', () => {
    expect(shakeCam(cam, 0.39, impacts)).toBe(cam);
    expect(shakeCam(cam, 0.4 + shakePresets.heavy.durationSec, impacts)).toBe(cam);
  });
  it('命中那一帧（0.4 秒写成 1.4 − 1）就晃，头一下往 dir 投到画面上的方向甩；同一秒算两遍一样', () => {
    const sec = 1.4 - 1;
    expect(sec).toBeLessThan(0.4);
    const o = cameraShake(cam, sec, impacts);
    expect(o.tgt[0]).toBeGreaterThan(0);
    expect(cameraShake(cam, sec, impacts)).toEqual(o);
    expect(shakeCam(cam, 0.45, impacts)).toEqual(shakeCam(cam, 0.45, impacts));
  });
  it('打击停顿：停住的几帧动作时间不走，停完接着走；rate 慢放；反函数互逆；重叠就报错', () => {
    const stops: HitStop[] = [
      { sec: 1, holdSec: 0.05 },
      { sec: 2, holdSec: 0.1, rate: 0.25 },
    ];
    expect(hitStop(0.5, stops)).toBe(0.5);
    expect(hitStop(1.03, stops)).toBeCloseTo(1, 12);
    expect(hitStop(1.5, stops)).toBeCloseTo(1.45, 12);
    expect(hitStop(2.05, stops)).toBeCloseTo(1.9625, 12);
    expect(hitStop(3, stops)).toBeCloseTo(2.875, 12);
    for (const a of [0.2, 1, 1.2, 1.95, 1.97, 2.5]) expect(hitStop(actionToWallSec(a, stops), stops)).toBeCloseTo(a, 9);
    expect(() =>
      hitStop(1, [
        { sec: 1, holdSec: 0.5 },
        { sec: 1.2, holdSec: 0.1 },
      ]),
    ).toThrow();
  });
});
