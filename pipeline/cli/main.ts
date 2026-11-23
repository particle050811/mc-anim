import os from 'node:os';
import { unreadableEnvError } from '../环境/环境变量名.ts';
import { oldNameError } from './旧名.ts';

// 入口先查两样，查到就报错退出 2、不执行，快路径和完整路由都走这一处：
// 环境里读不回来的变量名（Node 一起 Worker 就段错误，见 环境/环境变量名.ts）；旧的中文命令、参数（旧名.ts）
const entryError = unreadableEnvError() ?? oldNameError(process.argv.slice(2));
// 整个 anim 进程降到 nice 10，子进程（tsc、vitest、pyright、浏览器、ffmpeg）跟着继承：几个 Agent 同时跑 check、still 会占满 CPU，前台语音输入、编辑器跟着卡（用户 11-23 定）。
// studio（用户在浏览器里看）、mcai（开游戏、录制）照常。Windows 上 10 是「低于正常」
if (!['studio', 'mcai'].includes(process.argv.slice(2).find((a) => !a.startsWith('-')) ?? '')) {
    try {
        os.setPriority(Math.max(os.getPriority(), 10));
    }
    catch {
        // 没权限改就照常跑
    }
}
if (entryError) {
    console.error(entryError);
    process.exitCode = 2;
}
// 调度快路径不加载 Remotion、作品注册和全命令表；全局参数、帮助、调试走完整路由，行为才和别的命令一样。
else if (process.argv[2] === 'sched' && process.env.ANIM_DEBUG !== '1' && !process.argv.slice(3).some(a => /^(--work|--debug|--help|-h)(=.*)?$/.test(a))) {
    const { runScheduler, usage } = await import('../闸/命令.ts');
    const { UsageError: usageError } = await import('./参数.ts');
    try {
        process.exitCode = await runScheduler(process.argv.slice(3));
    }
    catch (e) {
        console.error(e instanceof usageError ? `${e.message}\n用法：anim ${usage}` : (e as Error).message);
        process.exitCode = e instanceof usageError ? 2 : 1;
    }
}
else
    await import('./全部命令.ts');
export {};
