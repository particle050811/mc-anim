// AE2 无线终端的界面：搜「无尽催化剂」、填 44、下一步、开始，一拍点一下。底图、控件位置照 AE2 15.3.4 的 guis/*.png 和 screens/*.json。
// 界面上的字用系统中文字体（同血条）。库存里别的格子放催化剂的材料，数量是 Agent 填的。
import React, { useLayoutEffect, useRef } from 'react';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { PixelSprite, UiText } from '@库/界面/基础.tsx';
import terminalPng from 'asset:贴图/界面/AE终端/terminal';
import amountPng from 'asset:贴图/界面/AE终端/craft_amt';
import reportPng from 'asset:贴图/界面/AE终端/craftingreport';
import catalystPng from 'asset:贴图/物品/无尽/infinity_catalyst';
import handheldPng from 'asset:贴图/界面/AE终端/wireless_crafting_terminal';
import ingotPng from 'asset:贴图/物品/无尽/infinity_ingot';
import { ItemPlate } from '../../物品/物品片.tsx';
import { b } from './走位.ts';

const textColor = '#413f54';
const Sheet: React.FC<{ file: string; w: number; h: number; s: number }> = ({ file, w, h, s }) => {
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
const Label: React.FC<{ x: number; y: number; s: number; size?: number; color?: string; right?: boolean; center?: boolean; children: string }> = ({ x, y, s, size = 8, color = textColor, right, center, children }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, transform: right ? 'translateX(-100%)' : center ? 'translateX(-50%)' : undefined }}><UiText fontSize={size * s} color={color} shadow={color === '#ffffff'} style={{ lineHeight: 1.1 }}>{children}</UiText></div>
);
/** 物品图标：动画帧竖排，0.1 秒一帧 */
export const ItemIcon: React.FC<{ file: string; x: number; y: number; s: number; sec: number; size?: number; count?: string }> = ({ file, x, y, s, sec, size = 16, count }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, width: size * s, height: size * s }}>
    <PixelSprite tex={png(file)} size={size * s} frame={(sec * 10) % 9} />
    {count && <div style={{ position: 'absolute', right: -0.5 * s, bottom: -2 * s }}><UiText fontSize={size * 0.44 * s} color="#ffffff" style={{ lineHeight: 1 }}>{count}</UiText></div>}
  </div>
);
const Button: React.FC<{ x: number; y: number; w: number; h?: number; s: number; down: boolean; children: string }> = ({ x, y, w, h = 20, s, down, children }) => (
  <div style={{ position: 'absolute', left: x * s, top: y * s, width: w * s, height: h * s, boxSizing: 'border-box', background: down ? '#8d9bd8' : '#8b8b8b', border: `${s}px solid #000`, boxShadow: `inset ${s}px ${s}px 0 ${down ? '#dfe6ff' : '#c6c6c6'}, inset ${-s}px ${-s}px 0 #555`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <UiText fontSize={8 * s} color="#ffffff" style={{ lineHeight: 1 }}>{children}</UiText>
  </div>
);
const Cursor: React.FC<{ x: number; y: number; s: number; down: boolean }> = ({ x, y, s, down }) => (
  <svg style={{ position: 'absolute', left: x * s, top: y * s, transform: `scale(${down ? 0.82 : 1})`, transformOrigin: '0 0' }} width={12 * s} height={16 * s} viewBox="0 0 12 16"><path d="M0 0 L0 13 L3.2 10.2 L5.4 15 L7.6 14 L5.4 9.4 L9.6 9.2 Z" fill="#fff" stroke="#000" strokeWidth={1} /></svg>
);

const query = '无尽催化剂';
const opened = b(20, 0.4), typed = [b(20, 0.8), b(20, 1.8)] as const, picked = b(20, 2), amount = [b(20, 2.6), b(20, 3)] as const, next = b(20, 4), start = b(20, 5);
const closed = start + 0.24;
const press = (t: number, at: number) => t >= at - 0.03 && t < at + 0.11;

/** t 场里的秒；画在画面右半边 */
export const CraftingTerminal: React.FC<{ t: number; width: number; height: number }> = ({ t, width, height }) => {
  if (t < opened || t >= closed) return null;
  const s = height / 270, k = easeOutCubic(clamp01((t - opened) / 0.14)), out = clamp01((t - start - 0.12) / 0.12);
  const page = t < picked + 0.07 ? 'terminal' : t < next + 0.07 ? 'amount' : 'report';
  const [w, h] = page === 'terminal' ? [195, 168] : page === 'amount' ? [176, 107] : [238, 206];
  const shown = query.slice(0, Math.floor(clamp01((t - typed[0]) / (typed[1] - typed[0])) * query.length + 1e-6)), found = shown.length === query.length;
  const digits = t < amount[0] ? '1' : t < amount[1] ? '4' : '44', center = width * 0.72;
  return (
    <div style={{ position: 'absolute', left: center - (w * s) / 2, top: (height - h * s) / 2 + 10 * s, width: w * s, height: h * s, opacity: k * (1 - out), transform: `translateY(${(1 - k) * 14 * s}px)` }}>
      {page === 'terminal' && (
        <>
          <Sheet file={terminalPng} w={w} h={h} s={s} />
          <Label x={8} y={5} s={s}>终端</Label>
          <div style={{ position: 'absolute', left: 80 * s, top: 3.5 * s, width: 88 * s, height: 11 * s, background: '#1b1b25', border: `${0.6 * s}px solid #8d9bd8`, boxSizing: 'border-box' }}><UiText fontSize={8 * s} style={{ lineHeight: 1.05, paddingLeft: 2 * s }}>{shown + (Math.floor(t * 4) % 2 ? '_' : '')}</UiText></div>
          {found && <ItemIcon file={catalystPng} x={8} y={18} s={s} sec={t} />}
          {found && <Label x={24.5} y={29} s={s} size={4.4} color="#ffffff" right>合成</Label>}
          {!found && [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (i % 3 === 0 ? <ItemIcon key={i} file={ingotPng} x={8 + 18 * i} y={18} s={s} sec={t + i * 0.2} count={`${2 + i}`} /> : null))}
          <Cursor x={16 + 60 * (1 - easeOutCubic(clamp01((t - typed[1]) / (picked - typed[1]))))} y={26 + 40 * (1 - easeOutCubic(clamp01((t - typed[1]) / (picked - typed[1]))))} s={s} down={press(t, picked)} />
        </>
      )}
      {page === 'amount' && (
        <>
          <Sheet file={amountPng} w={w} h={h} s={s} />
          <Label x={8} y={5} s={s}>选择数量</Label>
          <ItemIcon file={catalystPng} x={23} y={53} s={s} sec={t} />
          <div style={{ position: 'absolute', left: 47 * s, top: 53 * s, width: 66 * s, height: 15 * s, background: '#1b1b25', border: `${0.6 * s}px solid #8d9bd8`, boxSizing: 'border-box' }}><UiText fontSize={10 * s} style={{ lineHeight: 1.2, paddingLeft: 3 * s }}>{digits}</UiText></div>
          <Button x={120} y={51} w={38} s={s} down={press(t, next)}>下一步</Button>
          <Cursor x={138 - 30 * (1 - easeOutCubic(clamp01((t - amount[1]) / (next - amount[1]))))} y={62 + 24 * (1 - easeOutCubic(clamp01((t - amount[1]) / (next - amount[1]))))} s={s} down={press(t, next)} />
        </>
      )}
      {page === 'report' && (
        <>
          <Sheet file={reportPng} w={w} h={h} s={s} />
          <Label x={8} y={6} s={s}>合成计划</Label>
          <ItemIcon file={catalystPng} x={56} y={22} s={s} sec={t} />
          <Label x={54} y={27} s={s} size={7} right>合成：44</Label>
          <Label x={109} y={164} s={s} size={7} center>材料齐全</Label>
          <Button x={6} y={161} w={50} s={s} down={false}>取消</Button>
          <Button x={162} y={161} w={50} s={s} down={press(t, start)}>开始</Button>
          <Cursor x={186 - 26 * (1 - easeOutCubic(clamp01((t - next - 0.1) / (start - next - 0.12))))} y={172 - 30 * (1 - easeOutCubic(clamp01((t - next - 0.1) / (start - next - 0.12))))} s={s} down={press(t, start)} />
        </>
      )}
    </div>
  );
};

/** 4-03 屏幕下方那一格：催化剂的数从 0 跳到 44，再并成 4 个无尽锭 */
export const CatalystSlot: React.FC<{ t: number; width: number; height: number; arrived: number; merged: number }> = ({ t, width, height, arrived, merged }) => {
  if (arrived <= 0) return null;
  const s = height / 270, bump = 1 + 0.16 * Math.max(0, 1 - ((t * 11) % 1) * 3) * (arrived < 44 ? 1 : 0), pop = merged > 0 ? 1 + 0.35 * Math.exp(-merged * 9) : bump;
  return (
    <div style={{ position: 'absolute', left: width / 2 - 13 * s, top: height - 40 * s, width: 26 * s, height: 26 * s, transform: `scale(${pop})`, background: 'rgba(20,16,30,0.62)', border: `${s}px solid #d8d8e8`, boxSizing: 'border-box' }}>
      <ItemIcon file={merged > 0 ? ingotPng : catalystPng} x={3} y={3} s={s} sec={t} size={18} count={merged > 0 ? '4' : String(arrived)} />
    </div>
  );
};

/** 左手举着的无线终端：物品贴图立在手心，屏幕朝着她的脸。单位是模型像素 */
export const HandTerminal: React.FC = () => <group position={[0, -1.5, -3.2]} rotation={[-0.5, 0, 0]}><ItemPlate file={handheldPng} size={9} /></group>;
