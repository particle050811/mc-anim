import React from 'react';
import { expect, it, vi } from 'vitest';
import { SegmentStitch, type PictureCut } from './拼段.tsx';
import { RetainTerrainContext } from './画布复用.ts';

const server = 'react-dom/server';
const { renderToStaticMarkup } = (await import(server)) as { renderToStaticMarkup: (el: React.ReactElement) => string };

vi.mock('./时间.tsx', () => ({ useFrameRate: () => 60, useOutputFrame: () => 0 }));
// 逐截读出画面收到的策略。Sequence 的实际换帧由拼段时序和切点渲染验证。
vi.mock('remotion', () => ({ Sequence: ({ children }: { children: React.ReactNode }) => children }));

const Probe = () => React.useContext(RetainTerrainContext) ? '留' : '放';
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
