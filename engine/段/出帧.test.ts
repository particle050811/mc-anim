import { describe, expect, it } from 'vitest';
import { sceneStartSecTable } from './出帧.ts';

describe('场内起秒', () => {
  it('老段按清单里同一场首尾相接，隔着别的场也接；场窗口段取窗口起秒；核对段从 0 起', () => {
    const t = sceneStartSecTable([
      { key: '核对-甲', segment: { scene: '核对', sec: 3 } },
      { key: '6-一', segment: { scene: '6-甲', sec: 2.5 } },
      { key: '6-二', segment: { scene: '6-甲', sec: 1.0001 } },
      { key: '6-三', segment: { scene: '6-乙', sec: 4 } },
      { key: '6-四', segment: { scene: '6-甲', sec: 1 } },
      { key: '8-一', segment: { scene: '8-丙', sec: 2, sceneWindow: { startSec: 10, endSec: 12 } } },
      { key: '8-二', segment: { scene: '8-丙', sec: 1 } },
      { key: '核对-乙', segment: { scene: '核对', sec: 1 } },
    ]);
    expect(Object.fromEntries(t)).toEqual({ '核对-甲': 0, '6-一': 0, '6-二': 2.5, '6-三': 0, '6-四': 3.5, '8-一': 10, '8-二': 12, '核对-乙': 0 });
  });
});
