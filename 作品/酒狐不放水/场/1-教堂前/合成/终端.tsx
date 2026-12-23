// AE2 无线终端的界面，从酒狐手里的终端投到半空：点搜索框、打「无尽催化剂」、点它、填 44、下一步、开始，一拍点一下，点到哪哪里就有反应。底图、控件位置照 AE2 15.3.4 的 guis/*.png 和 screens/*.json。
// 催化剂那颗图标从搜出来到按下「开始」一直是同一颗，翻页也不断，按下以后交给 2D 那一镜接着画。界面上的字用系统中文字体（同血条）；库存里的东西和数量是 Agent 填的。
import React, { useLayoutEffect, useRef } from 'react';
import { clamp01, easeOutCubic, lerp } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { PixelSprite, UiText } from '@库/界面/基础.tsx';
import terminalPng from 'asset:贴图/界面/AE终端/terminal';
import amountPng from 'asset:贴图/界面/AE终端/craft_amt';
import reportPng from 'asset:贴图/界面/AE终端/craftingreport';
import { flash, pop, settle, span } from './缓动.ts';
import { flowAtlas } from './贴图.ts';
import { slowed, terminal } from './时刻.ts';
import { dishes, pageHeight, pageWidth } from './版式.ts';
import { boardAt, pinned, type Point } from './面板.ts';

const textColor = '#413f54';
const { opened, search, typed, picked, amount, next, start } = terminal;
type Page = 'terminal' | 'amount' | 'report';
const pages: Record<Page, { file: string; w: number; h: number }> = { terminal: { file: terminalPng, w: 195, h: 168 }, amount: { file: amountPng, w: 176, h: 107 }, report: { file: reportPng, w: 238, h: 206 } };
/** 点完过多久翻页、翻一页多久 */
const turnDelay = 0.05, turnSec = 0.13;
const turnsAt = [picked + turnDelay, next + turnDelay] as const;
/** 一个界面像素在 DOM 里画几个像素，再整块贴到面板上 */
const s = 3;

const Sheet: React.FC<{ file: string; w: number; h: number }> = ({ file, w, h }) => {
  const ref = useRef<HTMLCanvasElement>(null), image: Png = png(file);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const data = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) data.data.set(image.px.subarray(y * image.w * 4, (y * image.w + w) * 4), y * w * 4);
    ctx.putImageData(data, 0, 0);
  }, [image, w, h]);
  return <canvas ref={ref} width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, width: w * s, height: h * s, imageRendering: 'pixelated' }} />;
};
const Label: React.FC<{ x: number; y: number; size?: number; color?: string; right?: boolean; center?: boolean; children: string }> = ({ x, y, size = 8, color = textColor, right, center, children }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, transform: right ? 'translateX(-100%)' : center ? 'translateX(-50%)' : undefined }}><UiText fontSize={size * s} color={color} shadow={color === '#ffffff'} style={{ lineHeight: 1.1 }}>{children}</UiText></div>
);
const Item: React.FC<{ name: string; x: number; y: number; frame?: number; scale?: number; count?: string }> = ({ name, x, y, frame = 0, scale = 1, count }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, width: 16 * s, height: 16 * s, transform: `scale(${scale})` }}>
    <PixelSprite tex={flowAtlas().sources[name]!} size={16 * s} frame={Math.floor(frame)} />
    {count && <div style={{ position: 'absolute', right: -0.5 * s, bottom: -1.5 * s }}><UiText fontSize={6 * s} color="#ffffff" style={{ lineHeight: 1 }}>{count}</UiText></div>}
  </div>
);
const Button: React.FC<{ x: number; y: number; w: number; h?: number; down: boolean; children: string }> = ({ x, y, w, h = 20, down, children }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, width: w * s, height: h * s, boxSizing: 'border-box', background: down ? '#8d9bd8' : '#8b8b8b', border: `${s}px solid #000`, boxShadow: `inset ${s}px ${s}px 0 ${down ? '#555' : '#c6c6c6'}, inset ${-s}px ${-s}px 0 ${down ? '#dfe6ff' : '#555'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <UiText fontSize={8 * s} color="#ffffff" style={{ lineHeight: 1 }}>{children}</UiText>
  </div>
);
const Field: React.FC<{ x: number; y: number; w: number; h: number; lit: number; children: string; size?: number }> = ({ x, y, w, h, lit, children, size = 8 }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, width: w * s, height: h * s, background: `rgb(${lerp(27, 86, lit)},${lerp(27, 92, lit)},${lerp(37, 150, lit)})`, border: `${0.6 * s}px solid ${lit > 0.2 ? '#dfe6ff' : '#8d9bd8'}`, boxSizing: 'border-box' }}><UiText fontSize={size * s} style={{ lineHeight: h / size - 0.1, paddingLeft: 2 * s }}>{children}</UiText></div>
);

const query = '无尽催化剂';
const press = (t: number, at: number) => t >= at - 0.02 && t < at + 0.13;
/** 库存前三行：第几格、什么、多少 */
const stock: readonly (readonly [number, string, string])[] = [[0, 'diamond', '3.2K'], [1, 'gold_ingot', '18K'], [2, 'iron_ingot', '41K'], [3, 'emerald', '2.6K'], [4, 'redstone', '64K'], [5, 'lapis_lazuli', '22K'], [6, 'copper_ingot', '9.1K'], [7, 'amethyst_shard', '1.4K'], [8, 'nether_star', '96'], [9, 'ender_pearl', '4.8K'], [10, 'end_stone_cube', '12K'], [11, 'netherite_scrap', '310'], [12, 'neutron_pile', '7.7K'], [14, 'neutron_ingot', '72'], [15, 'diamond_lattice', '128'], [16, 'crystal_matrix_ingot', '40'], [17, 'wheat', '33K'], [18, 'golden_apple', '640'], [19, 'beef', '2.1K'], [20, 'music_disc_mellohi', '3'], [21, 'porkchop', '1.9K'], [22, 'melon_slice', '15K'], [23, 'bedrock_cube', '44'], [24, 'honey_bottle', '256'], [25, 'egg', '980'], [26, 'pufferfish', '71']];
const heroSlot = 13;

/** 每一下点在哪：时刻、哪一页、框住哪一块（界面像素） */
const targets: readonly { at: number; page: Page; box: readonly [number, number, number, number] }[] = [
  { at: search, page: 'terminal', box: [79, 2.5, 90, 13] }, { at: picked, page: 'terminal', box: [7, 17, 18, 18] }, { at: amount[1], page: 'amount', box: [46, 52, 68, 17] },
  { at: next, page: 'amount', box: [119, 50, 40, 22] }, { at: start, page: 'report', box: [161, 160, 52, 22] },
];
/** 提示点哪儿的白框：先滑过去，点下去亮一下，一圈方框散开 */
const Focus: React.FC<{ t: number; page: Page }> = ({ t, page }) => {
  const i = targets.findIndex((q) => t < q.at + 0.13), now = targets[i < 0 ? targets.length - 1 : i]!;
  if (now.page !== page) return null;
  const before = targets[i - 1], from = before?.page === page ? before.box : ([now.box[0] + 26, now.box[1] + 34, now.box[2], now.box[3]] as const), k = easeOutCubic(span(t, now.at - 0.3, now.at - 0.07)), box = now.box.map((v, n) => lerp(from[n]!, v, k)), hit = t - now.at, lit = hit < -0.02 ? 0.22 : 0.75 * flash(Math.max(0, hit), 12);
  const last = targets.filter((q) => q.page === page && t >= q.at && t < q.at + 0.3).at(-1);
  return (
    <>
      {k > 0 && <div style={{ position: 'absolute', left: box[0]! * s, top: box[1]! * s, width: box[2]! * s, height: box[3]! * s, boxSizing: 'border-box', border: `${s}px solid #fff`, background: `rgba(210,220,255,${lit})`, opacity: k, boxShadow: `0 0 ${5 * s}px rgba(200,212,255,.8)` }} />}
      {last && [0, 0.05].map((d) => { const a = (t - last.at - d) / 0.24, grow = 26 * settle(a, 2) * s; return a <= 0 || a >= 1 ? null : <div key={d} style={{ position: 'absolute', left: last.box[0] * s - grow, top: last.box[1] * s - grow, width: last.box[2] * s + 2 * grow, height: last.box[3] * s + 2 * grow, boxSizing: 'border-box', border: `${2 * s * (1 - a)}px solid #fff` }} />; })}
    </>
  );
};

const TerminalPage: React.FC<{ t: number }> = ({ t }) => {
  const count = Math.floor(clamp01((t - typed[0]) / (typed[1] - typed[0])) * (query.length - 1) + 1e-6) + (t >= typed[0] ? 1 : 0), shown = query.slice(0, count), keySec = (typed[1] - typed[0]) / (query.length - 1);
  return (
    <>
      <Label x={8} y={5}>终端</Label>
      <Field x={80} y={3.5} w={88} h={11} lit={t < search ? 0 : Math.max(flash(t - search, 10), t < typed[1] + keySec && t >= typed[0] ? flash((t - typed[0]) % keySec, 22) : 0)}>{shown + (t >= search && Math.floor((t - search) * 5) % 2 === 0 ? '_' : '')}</Field>
      {/* 每打一个字筛掉一批，剩下的越来越少 */}
      {stock.map(([slot, name, n]) => { const gone = typed[0] + keySec * ((slot * 7) % 3), k = 1 - span(t, gone, gone + 0.09); return k <= 0 ? null : <Item key={slot} name={name} x={8 + 18 * (slot % 9)} y={18 + 18 * Math.floor(slot / 9)} scale={k} count={k === 1 ? n : undefined} />; })}
    </>
  );
};
const AmountPage: React.FC<{ t: number }> = ({ t }) => (
  <>
    <Label x={8} y={5}>选择数量</Label>
    <Field x={47} y={53} w={66} h={15} size={10} lit={Math.max(0, ...amount.map((x) => (t < x ? 0 : flash(t - x, 9))))}>{t < amount[0] ? '1' : t < amount[1] ? '4' : '44'}</Field>
    <Button x={120} y={51} w={38} down={press(t, next)}>下一步</Button>
  </>
);
const ReportPage: React.FC<{ t: number }> = ({ t }) => (
  <>
    <Label x={8} y={6}>合成计划</Label>
    <Label x={53} y={26} size={7} right>合成：44</Label>
    {/* 八样料一样样列出来，后面 2D 那一镜就照这个做 */}
    {dishes.map((d, i) => { const n = i + 1, at = turnsAt[1] + 0.1 + 0.032 * i, k = pop(span(t, at, at + 0.09), 2), x = 9 + 68 * (n % 3), y = 19 + 23 * Math.floor(n / 3); return k <= 0 ? null : <React.Fragment key={d.id}><Label x={x + 44} y={y + 7} size={7} right>合成：44</Label><Item name={d.icon} x={x + 47} y={y + 3} scale={k} frame={t * d.fps} /></React.Fragment>; })}
    <Label x={109} y={167} size={7} center>材料齐全</Label>
    <Button x={6} y={161} w={50} down={false}>取消</Button>
    <Button x={162} y={161} w={50} down={t >= start - 0.02}>开始</Button>
  </>
);

/** 催化剂那颗图标在面板上走到哪（左边沿中点是原点）、放大几倍：库存里那一格 → 搜出来排到第一格 → 数量那一页 → 计划那一页的第一行 */
const heroAt = (t: number) => {
  const spots: readonly (readonly [number, number])[] = [[8 + 18 * (heroSlot % 9) + 8, 18 + 18 * Math.floor(heroSlot / 9) + 8 - 84], [16, 26 - 84], [31, 61 - 53.5], [64, 30 - 103]];
  const steps = [typed[1] - 0.08, turnsAt[0], turnsAt[1]] as const, i = t < steps[0] ? 0 : t < steps[1] ? 1 : t < steps[2] ? 2 : 3;
  const k = i === 0 ? 1 : easeOutCubic(span(t, steps[i - 1]!, steps[i - 1]! + (i === 1 ? 0.12 : 0.17))), from = spots[Math.max(0, i - 1)]!, to = spots[i]!, hop = i === 0 ? 0 : 4 * k * (1 - k);
  return { x: lerp(from[0], to[0], k), y: lerp(from[1], to[1], k) - 9 * hop, scale: 1 + 0.5 * hop + 0.45 * flash(Math.max(0, t - picked), 12) * (t >= picked ? 1 : 0) + 0.35 * flash(Math.max(0, t - amount[1]), 12) * (t >= amount[1] ? 1 : 0) };
};
const layout = (t: number) => {
  const page: Page = t < turnsAt[0] + turnSec / 2 ? 'terminal' : t < turnsAt[1] + turnSec / 2 ? 'amount' : 'report', { w, h } = pages[page];
  const turning = turnsAt.find((x) => t >= x && t < x + turnSec), k = turning === undefined ? 0 : (t - turning) / turnSec, turn = 1.4 * (1 - Math.abs(1 - 2 * k)) ** 1.4;
  const push = targets.reduce((sum, q) => sum + (t < q.at ? 0 : 0.07 * flash(t - q.at, 13)), 0), world = slowed(t);
  return { page, w, h, board: boardAt(t, world, turn, push), still: boardAt(t, world, 0, push) };
};
/** 按下「开始」那一刻图标落在页面哪里、多大：2D 那一镜从这里接过去 */
export const heroSpot = (t: number) => {
  const { still } = layout(t), h = heroAt(t), [x, y] = still.at(h.x, h.y), [x1] = still.at(h.x + 8, h.y), [x0] = still.at(h.x - 8, h.y);
  return { x, y, size: (x1 - x0) * h.scale };
};

/** t 歌里的秒 */
export const CraftingTerminal: React.FC<{ t: number }> = ({ t }) => {
  if (t < opened) return null;
  const { page, w, h, board, still } = layout(t), corner = (x: number, y: number) => board.at(x, y - h / 2), corners = [corner(0, 0), corner(w, 0), corner(w, h), corner(0, h)] as const;
  const hero = heroAt(t), half = 8 * hero.scale, box = [still.at(hero.x - half, hero.y - half), still.at(hero.x + half, hero.y - half), still.at(hero.x + half, hero.y + half), still.at(hero.x - half, hero.y + half)] as const;
  const lit = targets.reduce((sum, q) => sum + (t < q.at ? 0 : flash(t - q.at, 9)), 0), [hx, hy] = board.hand, near = (p: Point, k: number) => `${lerp(hx, p[0], k)},${lerp(hy, p[1], k)}`;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* 终端屏幕打出来的光，一路拉到面板左边沿 */}
      <svg width={pageWidth} height={pageHeight} style={{ position: 'absolute', inset: 0, mixBlendMode: 'screen' }}>
        <defs><linearGradient id="terminalBeam" gradientUnits="userSpaceOnUse" x1={hx} y1={hy} x2={(corners[0][0] + corners[3][0]) / 2} y2={(corners[0][1] + corners[3][1]) / 2}><stop offset="0" stopColor="#cdb8ff" stopOpacity={0.75 + 0.25 * lit} /><stop offset="1" stopColor="#9fb4ff" stopOpacity={0.12 + 0.3 * lit} /></linearGradient></defs>
        <polygon points={[near(corners[0], 0.04), near(corners[0], 1), near(corners[3], 1), near(corners[3], 0.04)].join(' ')} fill="url(#terminalBeam)" />
      </svg>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w * s, height: h * s, transformOrigin: '0 0', transform: pinned(w * s, h * s, corners), filter: `brightness(${0.94 + 0.12 * lit}) drop-shadow(0 0 ${7 * s}px rgba(160,170,255,.75))` }}>
        <Sheet file={pages[page].file} w={w} h={h} />
        {page === 'terminal' ? <TerminalPage t={t} /> : page === 'amount' ? <AmountPage t={t} /> : <ReportPage t={t} />}
        <Focus t={t} page={page} />
      </div>
      {t < start && (
        <div style={{ position: 'absolute', left: 0, top: 0, width: 16 * s, height: 16 * s, transformOrigin: '0 0', transform: pinned(16 * s, 16 * s, box), filter: `drop-shadow(0 0 ${3 * s}px rgba(255,255,255,.9))` }}>
          <PixelSprite tex={flowAtlas().sources.infinity_catalyst!} size={16 * s} frame={Math.floor(4 * (1 + Math.sin(t * 6)) * 0.99)} />
        </div>
      )}
    </div>
  );
};
