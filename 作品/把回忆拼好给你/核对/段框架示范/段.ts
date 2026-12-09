// 段框架示范（.agents/memory/代码/新段.md）：3 秒，一发烟花。段键不写在这里（只在目录名和清单里），段长、画幅由时间线推；
// 每个声音只在这里写一次，时长、峰值来自 anim cues 生成的 声音表，画面.tsx 不 import 声音字节。
import { windowSeg } from '@engine/段/窗口段.ts';
import timeline from './时间线.ts';
import soundTable from './声音表.生成.ts';

export default windowSeg(timeline, {
  start: 'opening',
  end: 'wrapUp',
  soundTable,
  sound: ({ 放: play, events: events }) => [
    play('音效/把回忆拼好给你/entity.firework_rocket.launch', events.launch, -14),
    play('音效/把回忆拼好给你/entity.firework_rocket.large_blast', events.burst, -8),
    play('音效/把回忆拼好给你/entity.firework_rocket.twinkle', events.crackle, { peakDb: -18, name: '火星' }),
    // 私有配乐：不打进包，按 id 现取，数据根里没有就是静音
    play('配乐/把回忆拼好给你-无男声DJ', 0, { 入点秒: 31.26, 增益: 0.5, name: '原声', fadeOutSec: 0.5 }),
  ],
});
