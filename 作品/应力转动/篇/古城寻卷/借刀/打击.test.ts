// 古城借刀的打中：砸地、撞墙不给反色帧和屏幕裂纹（只给打人最重的几下）；火星落地的地面不高过打中点、落地那几下就在脚底；旧火花不再配。
import { describe, expect, it } from 'vitest';
import { allHitFx } from './打击.ts';

describe('古城借刀的打中', () => {
  it('砸地、撞墙（impact）不反色、不裂屏；打人的终结档才有', () => {
    for (const f of allHitFx) {
      if (f.burst?.kind === 'impact') {
        expect(f.burst.invert).toBeUndefined();
        expect(f.burst.cracks).toBeUndefined();
      }
      expect(f.sparks).toEqual([]);
    }
  });
  it('地面：从不高过打中点；落地那几下就在脚底（戏里有几处脚比地高一格，算一格以内）', () => {
    for (const f of allHitFx) if (f.burst?.ground !== undefined) expect(f.burst.ground).toBeLessThanOrEqual(f.hit.at[2] + 0.05);
    const lands = allHitFx.filter((f) => f.hit.kind === 'land');
    expect(lands.length).toBeGreaterThan(0);
    for (const f of lands) expect(f.hit.at[2] - f.burst!.ground!).toBeLessThan(1.05);
  });
});
