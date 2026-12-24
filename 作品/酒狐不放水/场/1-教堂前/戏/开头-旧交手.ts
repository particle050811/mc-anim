// 草稿：旧交手只留 from 以后的
import type { Act } from './类型.ts';
import { foxTrack } from '../../../角色/酒狐姿势.ts';
export const clashFrom = (old: Act, from: number): Act => {
  const later = <T,>(list: readonly T[] | undefined, at: (x: T) => number) => list?.filter((x) => at(x) >= from), after = <T,>(f: ((t: number) => readonly T[]) | undefined) => f && ((t: number) => (t < from ? [] : f(t)));
  const pose = foxTrack(old.fox.poses), start = old.shots.findLast((s) => s.from <= from)!;
  return {
    ...old, from,
    fox: { ...old.fox, poses: [{ t: from, pose: (s) => pose(Math.max(from, s)), ease: 'hold' }, ...old.fox.poses.filter((k) => k.t > from)], faces: [...(old.fox.faces ?? []).filter((k, i, a) => k.t >= from || (a[i + 1]?.t ?? Infinity) > from).map((k) => (k.t < from ? { ...k, t: from, sec: 0 } : k))], trails: later(old.fox.trails, (x) => x.from), cuts: [from, ...(later(old.fox.cuts, (x) => x) ?? [])] },
    her: { ...old.her, bars: old.her.bars.filter((k, i, a) => k.start >= from || (a[i + 1]?.start ?? Infinity) > from).map((k) => (k.start < from ? { ...k, start: from, dest: from } : k)), moves: [...(old.her.moves ?? []).filter((k, i, a) => k.t >= from || (a[i + 1]?.t ?? Infinity) > from).map((k) => (k.t < from ? { ...k, t: from } : k))], faces: [...(old.her.faces ?? []).filter((k, i, a) => k.t >= from || (a[i + 1]?.t ?? Infinity) > from).map((k) => (k.t < from ? { ...k, t: from, sec: 0 } : k))], cuts: [from, ...(later(old.her.cuts, (x) => x) ?? [])] },
    shots: [{ ...start, from }, ...old.shots.filter((s) => s.from > from)],
    casts: later(old.casts, (x) => x.sec), blows: later(old.blows, (x) => x.t), stops: later(old.stops, (x) => x[0]), bursts: later(old.bursts, (x) => x.sec), shocks: later(old.shocks, (x) => x.sec), impacts: later(old.impacts, (x) => x.sec), rocks: later(old.rocks, (x) => x.from), starbursts: later(old.starbursts, (x) => x.sec), puffs: later(old.puffs, (x) => x.sec), gusts: later(old.gusts, (x) => x.sec), marks: later(old.marks, (x) => x.sec),
    ribbons: after(old.ribbons), glows: after(old.glows), lights: after(old.lights), sounds: old.sounds?.filter((s) => { const at = (s as { 在?: { sec?: number } }).在?.sec; return at === undefined || at >= from; }),
  };
};
