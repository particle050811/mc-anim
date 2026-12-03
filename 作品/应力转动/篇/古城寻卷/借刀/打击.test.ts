// 古城借刀的打中：砸地、撞墙不给反色帧和屏幕裂纹（只给打人最重的几下）；火星落地的地面不高过打中点、落地那几下就在脚底。
import { describe, expect, it } from 'vitest';
import { allHitFx } from './打击.ts';
import { beats } from './戏/全场.ts';

describe('古城借刀的打中', () => {
  it('砸地、撞墙（impact）不反色、不裂屏；打人的终结档才有', () => {
    for (const f of allHitFx) {
      if (f.burst?.kind === 'impact') {
        expect(f.burst.invert).toBeUndefined();
        expect(f.burst.cracks).toBeUndefined();
      }
    }
  });
  it('地面：从不高过打中点；落地都找得到地面，人落地的那几下就在脚底（戏里有几处脚比地高一格，算一格以内；横梁塌下来这种不是人落地，火星落到底下的地面）', () => {
    for (const f of allHitFx) if (f.burst?.ground !== undefined) expect(f.burst.ground).toBeLessThanOrEqual(f.hit.at[2] + 0.05);
    const lands = allHitFx.filter((f) => f.hit.kind === 'land');
    expect(lands.length).toBeGreaterThan(0);
    const feetAt = (f: (typeof lands)[number]) => {
      const b = beats[f.hit.seg], a = f.hit.t;
      return [b.liYing(a).pose.loc, b.huangPan(a).pose.loc, b.liuXinzhong(a).pose.loc, b.warden?.(a).p].some(
        (p) => p && Math.hypot(p[0]! - f.hit.at[0], p[1]! - f.hit.at[1]) < 1.5 && Math.abs(p[2]! - f.hit.at[2]) < 1.5,
      );
    };
    for (const f of lands) {
      expect(f.burst?.ground).toBeDefined();
      if (feetAt(f)) expect(f.hit.at[2] - f.burst!.ground!).toBeLessThan(1.05);
    }
  });
});
