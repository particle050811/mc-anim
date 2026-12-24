// 成刀那一下弹出来的界面：左边是这把刀的物品说明，照用户指定的 BV1Sf4y1u7aF 里刚拿到手那一帧（4.0 秒，数都是 0）逐行抄；
// 右边是匠魂的两块附加栏，上面一块写刀名和耐久，下面一块把合成表上所有部件的词条并起来（同名的等级相加）。字的颜色照原版和 部件表.ts。
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill } from 'remotion';
import { clamp01, easeInCubic, easeOutCubic, mod } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { drawSidePane, legibleOnDark } from '@库/界面/匠魂工具台.ts';
import type { TextRun } from '@库/界面/像素字表.ts';
import panelPng from 'asset:贴图/天陨/材料栏';
import { forgeFont } from './工具台.tsx';
import { flashAt, panelsOffAt } from './时刻.ts';
import { parts } from './部件表.ts';

type Ctx = CanvasRenderingContext2D;
/** 一个界面像素两个画面像素（1280×720），4K 下六个点 */
const scale = 2, dots = 6;
const line = 10;

// ── 物品说明 ──
type Line = { runs: readonly TextRun[]; italic?: boolean };
const plain = (text: string, color: string, italic = false): Line => ({ runs: [{ text, color }], italic });
const grey = '#AAAAAA', red = '#AA0000', gold = '#FFAA00', purple = '#AA00AA', blue = '#5555FF', blank = plain('', grey);
/** 名字前半截是走动的彩虹色 */
const rainbow = ['#FF5555', '#FFAA00', '#FFFF55', '#55FF55', '#55FFFF', '#5599FF', '#FF55FF'];
const loreAt = (t: number): readonly Line[] => [
  { runs: [...[...'宇宙最强之刃'].map((text, i) => ({ text, color: rainbow[mod(i - Math.floor(t * 10), rainbow.length)]! })), { text: '「万物终结.无尽星空」', color: blue }] },
  plain('妖', purple), plain('KillCount : 0', grey), plain('ProudSoul : 0', grey), plain('SA:终焉·陨星键', grey), plain('SummonedSword', grey), blank,
  plain('RankAttackDamage', red),
  { runs: [{ text: 'B-SS', color: gold }, { text: '/', color: grey }, { text: 'SSS', color: red }, { text: '/', color: grey }, { text: 'Limit', color: purple }] },
  { runs: [{ text: '+32768.0', color: gold }, { text: '/', color: grey }, { text: '+32768.0', color: red }, { text: '/', color: grey }, { text: '+32778.0', color: purple }] },
  ...['力量', '锋利', '抢夺', '火焰附加', '亡灵杀手', '节肢杀手'].map((name) => plain(`${name} 无限`, grey)),
  ...['“在此解放,宇宙最强之力”', '“拔刀剑的末日到了”', '“啊啊啊啊啊,看见这把刀,我就看见了恐惧。”', '“无尽的星海被划开了!我的天,这是什么!”', '“你永远无法想象刀刃之下,你会成为什么。”'].map((words) => plain(words, purple, true)),
  blank, plain('Creator: Fox', purple, true), blank, plain('攻击伤害 +2', blue), plain('无法破坏', blue),
];
const loreWidth = Math.max(...loreAt(0).map((l) => forgeFont.textWidth(l.runs))) + 2, loreHeight = loreAt(0).length * line + 2;
const write = (ctx: Ctx, { runs, italic }: Line, x: number, y: number) => {
  ctx.save();
  // 原版斜体：一个字的顶上往右一像素、底下往左一像素
  ctx.setTransform(1, 0, italic ? -0.25 : 0, 1, (x + (italic ? 1 : 0)) * dots, y * dots);
  forgeFont.draw(ctx, runs, { x: 0, y: 0 }, 0, 0, grey, dots, { shadow: true });
  ctx.restore();
};
const drawLore = (ctx: Ctx, t: number) => {
  const w = loreWidth, h = loreHeight;
  ctx.setTransform(dots, 0, 0, dots, 0, 0);
  ctx.clearRect(0, 0, w + 10, h + 10);
  ctx.translate(5, 5);
  // 原版提示框：底色 F0100010 缺四个角，里面一圈由亮到暗的紫边
  ctx.fillStyle = 'rgba(16,0,16,0.94)';
  ctx.fillRect(-3, -4, w + 6, h + 8);
  ctx.fillRect(-4, -3, w + 8, h + 6);
  const edge = ctx.createLinearGradient(0, -3, 0, h + 3);
  edge.addColorStop(0, 'rgba(110,40,255,0.75)');
  edge.addColorStop(1, 'rgba(60,0,170,0.7)');
  ctx.fillStyle = edge;
  for (const [x, y, ew, eh] of [[-3, -3, w + 6, 1], [-3, h + 2, w + 6, 1], [-3, -2, 1, h + 4], [w + 2, -2, 1, h + 4]] as const) ctx.fillRect(x, y, ew, eh);
  loreAt(t).forEach((l, i) => write(ctx, l, 5, 5 + i * line + (i ? 2 : 0)));
};

// ── 匠魂附加栏 ──
const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
/** 所有部件的词条并起来：匠魂 3 同名词条等级相加；龙之力显示的是科技等级，不加；没有等级的只写名字 */
export const mergedTraits = (() => {
  const rows = new Map<string, { name: string; color: string; level: number }>();
  for (const p of parts) for (const [text, color] of p.traits) {
    const m = /^(.*?)(?: (I|II|III|IV|V))?$/.exec(text)!, name = m[1]!, level = m[2] ? roman.indexOf(m[2] as 'I') : 0, row = rows.get(name);
    if (!row) rows.set(name, { name, color, level });
    else row.level = name === '龙之力' ? Math.max(row.level, level) : row.level + level;
  }
  return [...rows.values()].map(({ name, color, level }) => ({ text: level ? `${name} ${roman[level]}` : name, color: legibleOnDark(color), key: name === '基岩破坏者' }));
})();
const paneWidth = 152, headHeight = 50, gap = 4, listHeight = 191;
const drawTraits = (ctx: Ctx, t: number) => {
  const panel = png(panelPng), title = (text: string, y: number, color: string) => { const w = forgeFont.textWidth(text), x = (paneWidth - w) / 2; write(ctx, plain(text, color), x, y); ctx.fillStyle = color; ctx.fillRect(x, y + 9, w - 0.5, 0.5); };
  ctx.setTransform(dots, 0, 0, dots, 0, 0);
  ctx.clearRect(0, 0, paneWidth, headHeight + gap + listHeight);
  ctx.imageSmoothingEnabled = false;
  drawSidePane(ctx, panel, 0, paneWidth, true, headHeight);
  title('万物终结.无尽星空', 9, '#f0f0f0');
  write(ctx, { runs: [{ text: '耐久度: ', color: '#aaaaaa' }, { text: '99999999/99999999', color: '#5ff25f' }] }, 10, 23);
  write(ctx, { runs: [{ text: '攻击力: ', color: '#aaaaaa' }, { text: '32768', color: '#ff7a5c' }] }, 10, 33);
  const top = headHeight + gap;
  ctx.save();
  ctx.translate(0, top);
  drawSidePane(ctx, panel, 0, paneWidth, true, listHeight);
  ctx.restore();
  title('特性', top + 9, '#f0f0f0');
  const rows = Math.ceil(mergedTraits.length / 2);
  mergedTraits.forEach(({ text, color, key }, i) => {
    const x = 11 + (i >= rows ? 70 : 0), y = top + 23 + (i % rows) * 10;
    // 后面她就是拿它劈开基岩的，这一条闪一下
    if (key) { ctx.globalAlpha = 0.22 + 0.16 * Math.sin(t * 16); ctx.fillStyle = color; ctx.fillRect(x - 3, y - 1.5, forgeFont.textWidth(text) + 5, 11); ctx.globalAlpha = 1; }
    write(ctx, plain(text, color), x, y);
  });
};

export const Panels: React.FC<{ t: number }> = ({ t }) => {
  const lore = useRef<HTMLCanvasElement>(null), traits = useRef<HTMLCanvasElement>(null), age = t - flashAt, off = clamp01((t - panelsOffAt) / 0.1), shown = age >= 0 && off < 1;
  useLayoutEffect(() => {
    if (!shown) return;
    drawLore(lore.current!.getContext('2d')!, t);
    drawTraits(traits.current!.getContext('2d')!, t);
  }, [t, shown]);
  if (!shown) return null;
  const enter = (late: number) => easeOutCubic((age - late) / 0.11), slide = (late: number, side: number) => side * (46 * (1 - enter(late)) + 90 * easeInCubic(off));
  const w = (loreWidth + 10) * scale, h = (loreHeight + 10) * scale, tall = headHeight + gap + listHeight;
  return (
    <AbsoluteFill>
      <canvas ref={lore} width={(loreWidth + 10) * dots} height={(loreHeight + 10) * dots} style={{ position: 'absolute', left: 30, top: (720 - h) / 2, width: w, height: h, opacity: enter(0.03) * (1 - off), transform: `translateX(${slide(0.03, -1)}px)` }} />
      <canvas ref={traits} width={paneWidth * dots} height={tall * dots} style={{ position: 'absolute', left: 1280 - 34 - paneWidth * scale, top: (720 - tall * scale) / 2, width: paneWidth * scale, height: tall * scale, opacity: enter(0.07) * (1 - off), transform: `translateX(${slide(0.07, 1)}px)` }} />
    </AbsoluteFill>
  );
};
