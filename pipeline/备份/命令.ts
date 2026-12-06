// anim backup：把数据根里丢了拿不回来的几块同步到外置盘，默认只预演（做法和为什么在 备份.ts 文件头）。
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { config, dataRoot } from '../环境/配置.ts';
import { commitStatus } from '../环境/路径.ts';
import { utcTime } from '../运行记录/记录.ts';
import { applyBackup, backupDirName, formatPlan, listJavaProcesses, mirrorDirName, parseBlocks, planBackup, probeDisk, recordFileName } from './备份.ts';

const usage = 'backup [--only <块>]… [--apply]';

const help = () =>
  [
    `用法：anim ${usage}`,
    '',
    `把数据根里丢了拿不回来的几块同步到外置盘（用户 12-06 定：插上盘时手动跑，先预演，不自动跑）。盘上 <盘>/${backupDirName}/${mirrorDirName}/ 下照数据根的原路径放。`,
    '盘的挂载点、备份哪几块在配置 backup_disk、backup_blocks（环境变量 ANIM_BACKUP_DISK、ANIM_BACKUP_BLOCKS，或 anim.local.toml；anim env 看现在的值）。',
    '',
    '默认只预演，不写盘：',
    '  - 每块的源、目标、本机大小和文件数，rsync -n 算出要传几个（新的、改了的）、多少，合计和预计耗时；',
    '  - 盘插没插（挂载表里要有这个挂载点）、是不是 exFAT、剩余空间够不够（按簇取整，每个文件另加一簇给 Mac 写的 ._ 文件）；',
    '  - 名字里有没有 exFAT 存不了的字符（: * ? " < > | \\ 和控制字符），有就列出来；',
    '  - 有没有符号链接、特殊文件（exFAT 存不了，不同步），列出来；',
    '  - 有没有 java 进程（取材服务端、Prism 客户端）的命令行或当前目录在要备份的块里：存档正在写时同步会拷到写了一半的文件。',
    '  盘不能用、空间不够、java 在用要备份的块，算 ✗，--apply 拒绝；别的只提示。',
    '',
    `--apply：先照样预演，没有 ✗ 才逐块跑 /usr/bin/rsync -rt --modify-window=1 --stats（不带 -l 跳过符号链接，不带权限属主，不加 --delete：本机删了的盘上照留），`,
    `  跑的时候不让 Mac 闲置睡眠（caffeinate -i）；每块报文件数、传了几个、多少、用时，一块失败接着跑下一块；跑完往盘上 ${backupDirName}/${recordFileName} 追加一行（时间、各块大小和文件数、用时、机器、代码提交）。`,
    '--only <块>：只备这几块（要是配置里有的），可以给几次；比如取材服务端开着时先备别的。',
    '',
    '例：',
    '  anim backup                 先看预演',
    '  anim backup --apply',
    '  anim backup --only 认可参考 --only 发布 --apply',
  ].join('\n');

export const backupCommands: Record<string, Command> = {
  backup: {
    usage,
    note: '把数据根里丢了拿不回来的几块（game、认可参考、发布、archive、run/logs）rsync 到外置盘，只增不删；默认预演（要传多少、盘、exFAT 存不了的名字、符号链接、取材服务端开没开），--apply 才同步、盘上追加备份记录。详见 anim help backup',
    help,
    跑: async (args, runRecord) => {
      const p = parseArgs(args, { toggles: ['--apply'], multiValue: ['--only'] });
      if (p.位置.length) throw new UsageError(`不认识的参数 ${p.位置.join(' ')}`);
      const configured = parseBlocks(config('backup_blocks'));
      const only = p.multiValue['--only'] ?? [];
      const unknown = only.filter((b) => !configured.includes(b));
      if (unknown.length) throw new UsageError(`--only 给的 ${unknown.join('、')} 不在配置 backup_blocks 里（有 ${configured.join('、')}）`);
      const apply = p.toggles.has('--apply');
      const plan = await planBackup({ dataRoot: dataRoot(), disk: config('backup_disk'), blocks: only.length ? configured.filter((b) => only.includes(b)) : configured }, { probeDisk, listJava: listJavaProcesses });
      for (const l of formatPlan(plan, apply)) console.log(l);
      if (!apply || plan.blockers.length) return plan.blockers.length ? 1 : 0;
      console.log('');
      const status = commitStatus();
      const r = await applyBackup(plan, { machine: config('主机'), commit: status ? `${status.commit.slice(0, 8)}${status.dirty ? '（有未提交的改动）' : ''}` : '（不在 git 里）', log: (l) => console.log(l) });
      const sum = r.results.reduce((s, x) => ({ files: s.files + x.files, bytes: s.bytes + x.bytes }), { files: 0, bytes: 0 });
      console.log(`\n${r.ok ? '同步完了' : '有块失败了'}：传了 ${sum.files} 个文件，${r.sec.toFixed(1)} 秒；记录写在 ${r.recordFile}`);
      for (const x of r.results) runRecord.events.push({ time: utcTime(), level: x.ok ? '信息' : '错误', text: `备份 ${x.block}：传 ${x.files} 个、${x.bytes} 字节、${x.sec.toFixed(1)} 秒${x.error ? `；${x.error.slice(0, 300)}` : ''}` });
      runRecord.artifacts.push(r.recordFile);
      return r.ok ? 0 : 1;
    },
  },
};
