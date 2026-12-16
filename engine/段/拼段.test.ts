import React from 'react';
import { expect, it, vi } from 'vitest';
import { SegmentStitch, type PictureCut } from './拼段.tsx';
import { NextCanvasFrame } from './画布复用.ts';

const server = 'react-dom/server';
const { renderToStaticMarkup } = (await import(server)) as { renderToStaticMarkup: (el: React.ReactElement) => string };

const clock = vi.hoisted(() => ({ frame: 0, local: 0 }));
vi.mock('./时间.tsx', () => ({ useFrameRate: () => 60, useOutputFrame: () => 0, useCurrentSec: () => clock.local / 60 }));
// 逐截读出画面收到的策略。Sequence 的实际换帧由拼段时序和切点渲染验证。
vi.mock('remotion', () => ({ Internals: { useTimelinePosition: () => clock.frame }, Sequence: ({ children }: { children: React.ReactNode }) => children }));

const Probe = () => React.useContext(NextCanvasFrame) < Infinity ? '留' : '放';
const stitch = (...parts: React.ComponentType[]) => {
  const cuts: PictureCut[] = parts.map((picture, i) => ({ picture, segment: String(i), 从: 0, dest: 1 }));
  return React.createElement(SegmentStitch, { cuts, perSec: 60 });
};

it('单截或最外层末截不再留一份供下一张画布使用的网格', () => {
  expect(renderToStaticMarkup(stitch(Probe))).toBe('放');
  expect(renderToStaticMarkup(stitch(Probe, Probe, Probe))).toBe('留留放');
});

it('嵌套时只要外层还有后续画布，内层末截也要留', () => {
  const Inner = () => stitch(Probe, Probe);
  expect(renderToStaticMarkup(stitch(Inner, Inner))).toBe('留留留放');
});

it('把截边界换成段帧，外层切得更早时以外层为准', () => {
  const Read = () => String(React.useContext(NextCanvasFrame)) + ' ';
  const cuts: PictureCut[] = [
    { picture: Read, segment: '甲', 从: 10, dest: 15 },
    { picture: Read, segment: '乙', 从: 4, dest: 9 },
    { picture: Read, segment: '丙', 从: 0, dest: 10 },
  ];
  const movie = React.createElement(SegmentStitch, { cuts, perSec: 24 });
  expect(renderToStaticMarkup(movie)).toBe('12 25 Infinity ');
  expect(renderToStaticMarkup(React.createElement(NextCanvasFrame.Provider, { value: 18 }, movie))).toBe('12 18 18 ');
  clock.frame = 15;
  clock.local = 7.25;
  try {
    expect(renderToStaticMarkup(movie)).toBe('20 32 Infinity ');
  } finally {
    clock.frame = clock.local = 0;
  }
});
