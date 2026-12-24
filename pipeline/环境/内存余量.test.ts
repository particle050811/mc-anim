import { describe, expect, it } from 'vitest';
import { readyBytesOf, watchHeadroom } from './内存余量.ts';

const gb = 2 ** 30;
const pagesOf = (sizeGb: number) => Math.round((sizeGb * gb) / 16384);
const vmStat = (o: { freeGb: number; purgeableGb?: number; fileGb?: number; inactiveGb?: number; swapouts?: number }) => `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                              ${pagesOf(o.freeGb)}.
Pages inactive:                          ${pagesOf(o.inactiveGb ?? 0)}.
Pages speculative:                       ${pagesOf(0.1)}.
Pages purgeable:                         ${pagesOf(o.purgeableGb ?? 0)}.
File-backed pages:                       ${pagesOf(o.fileGb ?? 0)}.
Swapouts:                                ${o.swapouts ?? 0}.
`;
const noHeat = async () => ({ thermalLevel: null });

describe('马上能用的内存', () => {
  it('空页、可丢弃页全算，文件缓存留 1.5 GB 不算，不活跃的匿名页不算', () => {
    expect(readyBytesOf(vmStat({ freeGb: 3, purgeableGb: 0.5, fileGb: 4, inactiveGb: 9 })) / gb).toBeCloseTo(6, 2);
    expect(readyBytesOf(vmStat({ freeGb: 1, fileGb: 1, inactiveGb: 9 })) / gb).toBeCloseTo(1, 2);
  });

  it('往交换区写的速度按两次读数算，头一次没有；压力、交换区、发热一并给', async () => {
    let at = 1000;
    let swapouts = 100;
    const read = watchHeadroom({
      mac: true,
      now: () => at,
      readThermal: async () => ({ thermalLevel: 2 }),
      run: async (cmd, args) => (cmd === 'vm_stat' ? vmStat({ freeGb: 5, swapouts }) : args.includes('vm.swapusage') ? 'total = 2048.00M  used = 512.00M  free = 1536.00M  (encrypted)' : '1\n'),
    });
    const first = await read();
    expect(first).toMatchObject({ swapOutPerSec: null, swapUsedBytes: 512 * 2 ** 20, pressure: 1, thermalLevel: 2 });
    at += 2000;
    swapouts += 6400;
    expect((await read())!.swapOutPerSec).toBe((6400 * 16384) / 2);
  });

  it('读不出 vm_stat、不是 macOS：给 null，由调用方当不够处理', async () => {
    expect(await watchHeadroom({ mac: true, run: async () => '', readThermal: noHeat })()).toBeNull();
    expect(await watchHeadroom({ mac: false, run: async () => vmStat({ freeGb: 20 }), readThermal: noHeat })()).toBeNull();
  });

  it('温度读不了不影响内存读数', async () => {
    const read = watchHeadroom({ mac: true, run: async (cmd) => (cmd === 'vm_stat' ? vmStat({ freeGb: 5 }) : ''), readThermal: async () => { throw new Error('没有探针'); } });
    expect(await read()).toMatchObject({ swapUsedBytes: null, pressure: null, thermalLevel: null });
  });
});
