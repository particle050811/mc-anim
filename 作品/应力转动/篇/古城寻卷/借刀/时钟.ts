// 古城借刀（古城打斗段重做，用户 12-01 整段交给 Agent；12-02 第三版，分镜见 剧本.md）的故事时钟：两场 14 段排在一条「故事秒」上，0 = 6-古城无声 第一帧。纯模块。
// 每段的长度和开头在这里定，段里的戏（戏/<段>.ts）都按段内秒写；场时间线的秒 = 故事秒 − 场起点（场表.ts 换算）。
// 段长都对齐到 1/60 秒（段框架要求窗口起止落在输出帧上）。长度是 Agent 按戏定的（记忆 segment-length-decoupled：段长按戏定）。

export const scenes = { first: '6-古城借刀', second: '7-监守者之怒' } as const;
export type SceneKey = (typeof scenes)[keyof typeof scenes];

/** 段键、所属场、段长（秒）。顺序就是成片顺序（清单.ts 照这个排） */
export const segmentPlan = [
  { key: '6-古城无声', scene: scenes.first, sec: 2.95 },
  // 用户 12-05：上梁、望、搭箭不再快进慢放，按分镜排（上梁砸梁 0.55 秒、主观望 0.3 秒、搭箭拉满 0.3 秒），5.35 → 4.55 秒
  { key: '6-追兵落城', scene: scenes.first, sec: 4.55 },
  { key: '6-风矢借道', scene: scenes.first, sec: 8 },
  { key: '6-破墙追击', scene: scenes.first, sec: 3 }, // 7 → 5.65 → 3 秒：撞五根石柱、跃高台、跃豁口、柱顶连跳改成跑道上一炮弹射撞穿拱门（用户 12-05 嫌跳、撞、加速各三遍）
  { key: '6-拆恼鬼', scene: scenes.first, sec: 9.45 }, // 甩炮那一截全程正常速度、编排成真攻防（用户 12-05：时间缩放敷衍，要编排分镜）
  { key: '6-迫击炮', scene: scenes.first, sec: 9 },
  // 6-第四声、7-监守者钻出 用户 12-05 第 3 条压短：叫完到破土原来 5 秒多，现在 2 秒
  { key: '6-第四声', scene: scenes.first, sec: 4 },
  { key: '7-监守者钻出', scene: scenes.second, sec: 2.8 },
  // 用户 12-05 第 4 条：中箭以后的仰吼前摇压短
  { key: '7-借刀', scene: scenes.second, sec: 3.75 },
  { key: '7-碎盾', scene: scenes.second, sec: 9.3 }, // 碎盾那一顿 16 帧压到 4 帧，段跟着短 12 帧（动作秒段尾不变，接 7-趁乱取卷 不动）
  { key: '7-趁乱取卷', scene: scenes.second, sec: 3.2 },
  { key: '7-交手', scene: scenes.second, sec: 8.8 },
  { key: '7-传送脱身', scene: scenes.second, sec: 256 / 60 },
  { key: '7-撤', scene: scenes.second, sec: 6.2 },
] as const satisfies readonly { key: string; scene: SceneKey; sec: number }[];
export type SegKey = (typeof segmentPlan)[number]['key'];

const snap60 = (x: number) => Math.round(x * 60) / 60;
for (const s of segmentPlan) if (Math.abs(snap60(s.sec) - s.sec) > 1e-9) throw new Error(`段 ${s.key} 的长度 ${s.sec} 秒没对齐到 1/60 秒`);

/** 每段在故事上的 [起, 止) 秒 */
export const segmentSpans: Readonly<Record<SegKey, { start: number; end: number; scene: SceneKey }>> = (() => {
  const out = {} as Record<SegKey, { start: number; end: number; scene: SceneKey }>;
  let t = 0;
  for (const s of segmentPlan) {
    out[s.key] = { start: snap60(t), end: snap60(t + s.sec), scene: s.scene };
    t += s.sec;
  }
  return out;
})();
export const storyEnd = snap60(segmentPlan.reduce((a, s) => a + s.sec, 0));

/** 两场在故事上的起点、长度 */
export const sceneSpans: Readonly<Record<SceneKey, { start: number; end: number }>> = (() => {
  const out = {} as Record<SceneKey, { start: number; end: number }>;
  for (const s of segmentPlan) {
    const span = segmentSpans[s.key];
    const cur = out[s.scene];
    out[s.scene] = cur ? { start: Math.min(cur.start, span.start), end: Math.max(cur.end, span.end) } : { start: span.start, end: span.end };
  }
  return out;
})();

/** 段内秒 → 故事秒 */
export const storyAt = (seg: SegKey, localSec: number) => segmentSpans[seg].start + localSec;
/** 故事秒落在哪一段、段内第几秒（落在段缝上算后一段；超出两头夹到首尾段） */
export const segmentAt = (t: number): { key: SegKey; local: number } => {
  for (let i = segmentPlan.length - 1; i >= 0; i--) {
    const k = segmentPlan[i].key;
    if (t >= segmentSpans[k].start - 1e-9 || i === 0) return { key: k, local: t - segmentSpans[k].start };
  }
  return { key: segmentPlan[0].key, local: t };
};
