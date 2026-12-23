// anim film 开渲前的快检：出到交付的有违规不渲、退出 1，草稿照出；--no-preflight 不查；只渲一部分段时把别的段交过去。收尾的整屏闪光只在这次渲过画面时扫。
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunRecord } from '../运行记录/记录.ts';

const mock = vi.hoisted(() => ({ preflight: vi.fn(async (_o: { otherSegs?: readonly string[] }): Promise<string[]> => []), assembleFilm: vi.fn(async (_segs: unknown, _o: { runRecord: RunRecord }) => ({ film: '片.mp4', manifest: { fps: 60, totalFrameCount: 600 } })), assembleCutFilm: vi.fn(async () => ({ film: '短版.mp4', manifest: { fps: 60, totalFrameCount: 600 } })), scanFilm: vi.fn(async () => ({ fps: 60, mean: [0.5, 0.5], change: [0, 0], flashRate: { perSec: 0, frame: 0 } })) }));
vi.mock('../检查/开渲前.ts', () => ({ preflight: mock.preflight, preflightRules: ['load'] }));
vi.mock('../出片/拼成片.ts', async (actual) => ({ ...(await actual<object>()), assembleFilm: mock.assembleFilm }));
vi.mock('../出片/剪成片.ts', async (actual) => ({ ...(await actual<object>()), assembleCutFilm: mock.assembleCutFilm, resolveCutFile: (x: string) => x, cutFilmName: () => '剪辑' }));
vi.mock('../验收/整屏亮度.ts', async (actual) => ({ ...(await actual<object>()), scanFilm: mock.scanFilm }));
vi.mock('../段框架/自动.ts', () => ({ runCuesBeforeRender: async () => ({}), checkSelectedSegCues: () => {} }));
vi.mock('../环境/作品.ts', async (actual) => ({ ...(await actual<object>()), workName: () => '测试', workRoot: () => path.join('/作品', '测试') }));
vi.mock('../运行记录/阶段.ts', () => ({ measureStage: (_log: unknown, _label: string, _stage: string, fn: () => unknown) => fn(), stageSummary: () => '' }));
vi.mock('../清单/清单.ts', () => {
  const segs = ['7-甲', '7-乙'].map((key) => ({ key, 目录: path.join('/作品', '测试', '段', key) }));
  return { loadAllSegments: async () => segs, selectSegs: async (keys: string[]) => segs.filter((s) => keys.includes(s.key)) };
});

const { composeCommands } = await import('./命令.ts');
const film = (...args: string[]) => composeCommands.film!.跑(args, { stage: [] } as unknown as RunRecord);

beforeEach(() => {
  vi.clearAllMocks();
  mock.preflight.mockResolvedValue([]);
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});

describe('anim film 开渲前快检', () => {
  it('过了照渲；别的段的目录交给快检', async () => {
    expect(await film('7-甲')).toBeUndefined();
    expect(mock.preflight).toHaveBeenCalledWith({ otherSegs: ['段/7-乙'] });
    expect(mock.assembleFilm).toHaveBeenCalledTimes(1);
  });

  it('没过：正式出片、剪辑表都停下、退出 1，--no-preflight 照渲；草稿提醒完照出', async () => {
    mock.preflight.mockResolvedValue(['load  段.ts  雷拖过了片尾']);
    expect(await film('7-甲')).toBe(1);
    expect(await film('--cut', '短版')).toBe(1);
    expect([mock.assembleFilm, mock.assembleCutFilm].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    expect(vi.mocked(console.error).mock.calls.flat().join('\n')).toContain('雷拖过了片尾');
    for (const draft of [['--draft'], ['--name', '工作-试']]) await film('7-甲', ...draft);
    await film('7-甲', '--no-preflight');
    expect(mock.assembleFilm).toHaveBeenCalledTimes(3);
  });
});

describe('anim film 收尾的整屏闪光', () => {
  it('这次渲过画面才扫；只接切片、太长的片子不扫；没量成只警告', async () => {
    await film('7-甲');
    expect(mock.scanFilm).not.toHaveBeenCalled();
    const rendered = (frames: number) => async (_segs: unknown, o: { runRecord: RunRecord }) => {
      o.runRecord.stage.push({ label: 'x', stage: '出帧', startedAt: '', sec: 1 });
      return { film: '片.mp4', manifest: { fps: 60, totalFrameCount: frames } };
    };
    mock.assembleFilm.mockImplementationOnce(rendered(600)).mockImplementationOnce(rendered(60_000)).mockImplementationOnce(rendered(600));
    await film('7-甲');
    expect(mock.scanFilm).toHaveBeenCalledWith('片.mp4', 60);
    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).toContain('整屏白闪 0 处');
    await film('7-甲');
    expect(mock.scanFilm).toHaveBeenCalledTimes(1);
    mock.scanFilm.mockRejectedValueOnce(new Error('解不了'));
    const log = vi.fn();
    await composeCommands.film!.跑(['7-甲'], { stage: [], log } as unknown as RunRecord);
    expect(log).toHaveBeenCalledWith('警告', expect.stringContaining('解不了'));
  });
});
