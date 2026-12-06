import type { Command } from '../cli/命令.ts';
import { probeUsage, runProbe } from './探针.ts';

const probeHelp = () =>
  [
    `用法：anim ${probeUsage}`,
    '',
    '在本进程跑一段探针 TS：查一场的全部音效、某一下的时刻、碎块陷没陷地这类一次性的查数，不用自己写加载脚本。脚本可以放在仓库外（草稿、scratchpad）。',
    '- 别名 @engine/、@库/ 照常写；asset:<id> 只认 JSON 资产（按当前作品的资产锁，字节要在数据根；贴图、音频在 Node 里没有意义，碰到报错）。',
    '- Node 直接跑 TS（去类型）：脚本和它引到的模块不能是 .tsx、不能用 enum 这类要转译的写法；画面代码（画面.tsx、three）跑不了。',
    '- 作品里的文件按 process.env.ANIM_WORK_ROOT（当前作品根，--work 可换）拼路径动态 import，本检出根是 process.env.ANIM_CODE_ROOT：换 worktree 不用改脚本。',
    '- process.argv[2] 起是给脚本的参数；退出码是脚本设的 process.exitCode（没设是 0）。只读不写的查数不过闸，脚本自己要渲染、解大视频的照规矩过闸。',
    '',
    '例（列古城借刀两场的全部音效）：',
    "  // 声单.ts",
    "  const root = process.env.ANIM_WORK_ROOT!;",
    "  const { sceneSounds } = await import(`${root}/篇/古城寻卷/借刀/声音.ts`);",
    "  const { sceneSpans } = await import(`${root}/篇/古城寻卷/借刀/时钟.ts`);",
    "  for (const scene of Object.keys(sceneSpans)) for (const x of sceneSounds(scene)) console.log(scene, (sceneSpans[scene].start + x.在.sec).toFixed(3), x.name);",
    '',
    '  anim probe 声单.ts',
  ].join('\n');

export const probeCommands: Record<string, Command> = {
  probe: {
    usage: probeUsage,
    note: '在本进程跑一段探针 TS（认 @engine/、@库/ 别名和 JSON 的 asset:），作品文件按 ANIM_WORK_ROOT 拼路径，详见 anim help probe',
    // 后面的参数归脚本，--help 也归它；只有 anim probe 后面直接跟 --help 时打这里的帮助
    passThrough: true,
    noRecord: true,
    help: probeHelp,
    跑: async (args) => {
      if (args[0] === '--help' || args[0] === '-h') {
        console.log(probeHelp());
        return 0;
      }
      return runProbe(args);
    },
  },
};
