import { expect, it } from 'vitest';
import { titleOpacity } from './旅客头衔.tsx';
import timeline from './时间线.ts';

it('五处成片头衔的维度名与群系名分别全亮 2 秒和 1.8 秒，保留第二行错峰', () => {
  for (const [row, delay, hold, fadeOut] of [
    ['dimension', 0, 2, .5],
    ['biome', .044, 1.8, .35],
  ] as const) {
    const alpha = (time: number) => titleOpacity(time + delay, row, 'film');
    expect(alpha(0)).toBe(0);
    expect(alpha(.125)).toBe(127);
    expect(alpha(.25)).toBe(255);
    expect(alpha(.25 + hold)).toBe(255);
    expect(alpha(.25 + hold + fadeOut / 2)).toBe(127);
    expect(alpha(.25 + hold + fadeOut)).toBe(0);
  }
  expect(titleOpacity(.04, 'dimension', 'film')).toBeGreaterThan(0);
  expect(titleOpacity(.04, 'biome', 'film')).toBe(0);
});

it('接入下界和天堂的前后帧均处在全亮期，后一个镜头中只淡出一次', () => {
  const { roof, nether, turn, sky } = timeline.events;
  for (const cut of [nether.sec - roof.sec, sky.sec - turn.sec]) {
    for (const row of ['dimension', 'biome'] as const) {
      const alpha = (elapsed: number) => titleOpacity(elapsed, row, 'film');
      expect(alpha(cut - 1 / 60)).toBe(255);
      expect(alpha(cut)).toBe(255);
      const rest = Array.from({ length: 100 }, (_, i) => alpha(cut + i / 60));
      expect(rest.every((value, i) => !i || value <= rest[i - 1])).toBe(true);
      expect(rest.at(-1)).toBe(0);
    }
  }
});

it('保留模组默认时长和关闭头衔的试镜选项', () => {
  expect(titleOpacity(3, 'biome', 'native')).toBe(255);
  expect(titleOpacity(3.5, 'biome', 'native')).toBe(0);
  expect(titleOpacity(4, 'dimension', 'native')).toBe(255);
  expect(titleOpacity(5, 'dimension', 'native')).toBe(0);
  expect(titleOpacity(1, 'dimension', 'off')).toBe(0);
  expect(titleOpacity(1, 'biome', 'off')).toBe(0);
});
