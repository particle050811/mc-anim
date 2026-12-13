import { expect, it } from 'vitest';
import { sceneToGame, type V3 } from '@engine/core/坐标.ts';
import { hitBurstBitGlows, hitBurstDebrisAt, hitBurstFlashGlows } from '@库/特效/打中计划.ts';
import { shockLensAt } from '@库/特效/冲击扭曲状态.ts';
import { cutTime, scars } from './地壳.ts';
import type { Realm } from './地形包.ts';
import { moonInk } from './月爆反色.ts';
import { landings, landingCameraTime, landingInk, landingLights, landingRig, landingShocks } from './落地计划.ts';
import timeline from './时间线.ts';

const events = timeline.events;
const starts: Record<Realm, number> = {
  earth: events.earth.sec, nether: events.nether.sec, end: events.endIsland.sec, sky: events.sky.sec,
};
const realms = Object.keys(starts) as Realm[];

it('仅月爆、林地、天堂的主击翻黑白，第一帧白底黑影，下一帧黑底白线', () => {
  const ink: [number, string][] = [];
  for (let f = 0; f < Math.round(events.out.sec * 60); f++) {
    const sec = f / 60;
    const moon = moonInk(sec - events.rupture.sec);
    if (moon) ink.push([f, moon.mode]);
    for (const realm of realms) {
      const frame = landingInk(realm, sec - starts[realm]);
      if (frame) ink.push([f, frame.mode]);
    }
  }
  expect(ink).toEqual([
    [879, 'invert'], [880, 'threshold'], [1302, 'invert'], [1303, 'threshold'], [2511, 'invert'], [2512, 'threshold'],
  ]);
  expect(moonInk(0, 0)).toBeNull();
  expect(moonInk(1 / 60, 1)).toBeNull();
});

it('地层接触只有一个反冲，近处火星和受光碎屑在主击后延续，副箭仅照本地', () => {
  for (const realm of realms) {
    const [site, ...others] = scars(realm);
    const hit = landings[realm], t = site.at;
    expect(landingInk(realm, t, false)).toBeNull();
    expect(landingInk(realm, t + 1 / 60, 1)).toBeNull();
    if (realm === 'earth' || realm === 'sky') expect(landingInk(realm, t, 1)?.mode).toBe('invert');
    expect(cutTime(realm, site.x, site.z)).toBeCloseTo(t, 7);
    expect(hit.cracks?.sec).toBe(t);
    expect(hit.impacts).toHaveLength(1);
    expect(hitBurstFlashGlows(hit, t - 1 / 60)).toHaveLength(0);
    expect(hitBurstFlashGlows(hit, t).length).toBeGreaterThan(8);
    expect(hitBurstFlashGlows(hit, t + .28)).toHaveLength(0);
    const flakes = hitBurstDebrisAt(hit, t + .1);
    expect(flakes.length).toBeGreaterThan(90);
    expect(flakes.some(c => c.p[2] > hit.at[2] + .35)).toBe(true);
    expect(hitBurstBitGlows(hit, t + .1).length).toBeGreaterThan(300);
    expect(hitBurstBitGlows(hit, t + .4).length).toBeGreaterThan(20);
    expect(landingLights(realm, t)).toHaveLength(2);
    for (const other of others) {
      expect(landingInk(realm, other.at)).toBeNull();
      expect(landingLights(realm, other.at).some(l => l.at[0] === other.x && l.at[2] === other.z)).toBe(true);
    }
    const offset: V3 = [-16609.5, 46, -1399.5];
    const shocks = landingShocks(realm, offset);
    expect(shocks).toHaveLength(2);
    for (const shock of shocks) {
      expect(sceneToGame(shock.at)).toEqual(sceneToGame(hit.at, offset));
      expect(shockLensAt(shock, shock.sec + .01)?.rim.some(v => v > .06)).toBe(true);
    }
  }
});

it('机位只在命中后短暂放慢，保持时间递增，十二帧追上原镜头', () => {
  const camera = { pos: [0, -11, 8] as V3, tgt: [0, 0, 2] as V3, lens: 32 };
  for (const realm of realms) {
    const t = scars(realm)[0].at;
    expect(landingRig(realm, t, camera)).not.toEqual(camera);
    expect(landingRig(realm, t + .25, camera)).toBe(camera);
    let last = t;
    for (let f = 1; f <= 12; f++) {
      const sec = t + f / 60;
      const next = landingCameraTime(realm, sec);
      expect(next).toBeGreaterThan(last);
      expect(next).toBeLessThanOrEqual(sec);
      last = next;
    }
    expect(last).toBeCloseTo(t + .2, 7);
  }
});
