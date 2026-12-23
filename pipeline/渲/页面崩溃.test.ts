import cp from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { excerptCrashText, openBrowserWithWatchdog, PageCrashError } from './页面崩溃.ts';

describe('摘原文', () => {
  it('从 V8 的 Fatal error 行起摘', () => {
    const fullText = '[1110/080612.6:ERROR:foo.cc:1] 无关\n#\n# Fatal error in ../../v8/src/objects/js-objects.cc, line 3350\n# Debug check failed: TrustedCast\n#\n';
    expect(excerptCrashText(fullText)).toBe('# Fatal error in ../../v8/src/objects/js-objects.cc, line 3350\n# Debug check failed: TrustedCast\n#');
  });
  it('Chromium 的 FATAL 行也算', () => {
    expect(excerptCrashText('[123:456:FATAL:render_frame.cc(10)] Check failed: x.')).toMatch(/^\[123:456:FATAL/);
  });
  it('普通报错不算', () => {
    expect(excerptCrashText('[1110/080612.6:ERROR:base/apple/mach_port_rendezvous_mac.cc:256] bootstrap_look_up\nRuntimeEnabledFeature not recognized')).toBeNull();
  });
});

describe('盯着浏览器', () => {
  // 拿一个往 stderr 写崩溃原文、自己不退的 node 当浏览器
  const open = (script: string) => {
    const closed: number[] = [];
    return openBrowserWithWatchdog(async () => cp.spawn(process.execPath, ['-e', `${script}; setInterval(() => {}, 1000)`], { stdio: ['ignore', 'ignore', 'pipe'] }), process.execPath, (p) => { closed.push(p.pid!); p.kill(); }, 50).then((o) => ({ ...o, closed }));
  };
  it('崩了就关浏览器、报原文，那一步一直不返回也报', async () => {
    const { watchdog, closed, browser } = await open("setTimeout(() => console.error('# Fatal error in js-objects.cc, line 3350'), 50)");
    await expect(watchdog.pack(() => new Promise(() => {}))).rejects.toBeInstanceOf(PageCrashError);
    expect(closed).toEqual([browser.pid]);
    expect(watchdog.原文()).toMatch(/js-objects/);
  });
  it('没崩就原样返回、原样报错', async () => {
    const { watchdog, browser } = await open('0');
    await expect(watchdog.pack(async () => 7)).resolves.toBe(7);
    await expect(watchdog.pack(async () => { throw new Error('别的错'); })).rejects.toThrow('别的错');
    browser.kill();
  });
});
