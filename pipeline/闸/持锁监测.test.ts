import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readMachineSnapshot, readMachineSnapshotParallel, type MachineSnapshot } from './机器.ts';
import { passRenderGate, type GateEnv } from './闸.ts';
import { resolveSchedulerEnv } from './任务.ts';
import { readCaller } from './发起者.ts';
import { readSchedulerEvents } from './调度日志.ts';
vi.mock('./机器.ts', async (actual) => ({ ...await actual<typeof import('./机器.ts')>(), readMachineSnapshot: vi.fn(), readMachineSnapshotParallel: vi.fn() }));
const fakeMachine = (gate: number, thermalLevel: number, load = 1): MachineSnapshot => ({ load, cores: 10, gate: gate, pressure: 1, free: 1e9, compressed: 0, swap: 0, swapOut: 0, GPU: 0, thermal: thermalLevel, chipMaxTemp: 50, thermalLevel: thermalLevel, disk: 1e11, orphans: 0, processes: '' });
let dir: string;
beforeEach(() => { vi.resetAllMocks(); dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-持锁监测-')); });
afterEach(() => { vi.useRealTimers(); fs.rmSync(dir, { recursive: true, force: true }); });
it('持锁 30 秒心跳必须现读，不能沿用领票快照，新的发热与高负载告警同步打到 stderr', async () => {
  let now = Date.now();
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const e: GateEnv = { ...resolveSchedulerEnv({ lockDir: dir, caller: readCaller({}, [], dir, false) }), nowMs: () => now, memFloor: 30, readMemory: () => ({ grandTotal: 100, free: 80, freePercent: 80, swapTotal: 0, swapUsed: 0 }), readPressure: () => 1, load1Min: () => 0, watchIdleCores: () => () => null, readFootprintGb: async () => null, coreCount: () => 10, sleep: vi.fn(async () => {}), clearOrphans: () => [], readMachine: readMachineSnapshot };
  vi.mocked(readMachineSnapshotParallel).mockResolvedValue(fakeMachine(80, 0, 1));
  vi.mocked(readMachineSnapshot).mockReturnValue(fakeMachine(45, 3, 25));
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    await passRenderGate(async () => {
      expect(readMachineSnapshot).not.toHaveBeenCalled();
      now += 30_000;
      vi.advanceTimersByTime(30_000);
      expect(readMachineSnapshot).toHaveBeenCalledOnce();
      expect(readSchedulerEvents(e.logDir).find(x => x.event === '告警' && x.type === '发热')).toBeDefined();
      // 持续超 2×核数满 3 分钟触发机器负载告警并打印到 stderr
      for (let i = 0; i < 6; i++) {
        now += 30_000;
        vi.advanceTimersByTime(30_000);
      }
      expect(readSchedulerEvents(e.logDir).find(x => x.event === '告警' && x.type === '负载')).toBeDefined();
    }, () => {}, e, { kind: 'render' });
    expect(readMachineSnapshotParallel).toHaveBeenCalledOnce();
    const errs = errSpy.mock.calls.map(c => String(c[0])).join('\n');
    expect(errs).toContain('!! 告警 发热 机器');
    expect(errs).toContain('!! 告警 负载 机器');
    expect(errs).toContain('anim sched yield');
  } finally {
    errSpy.mockRestore();
  }
});
