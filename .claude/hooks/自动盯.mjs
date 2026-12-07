// 兼容转发层：已合并到通用告警钩子 .agents/hooks/sched-hook.mjs（用户 12-07 定）。
// 留此薄入口，避免已在运行中的旧 Claude Code 会话（内存里缓存着旧 settings.json 路径）调用失败。
import { runMain } from '../../.agents/hooks/sched-hook.mjs';

process.exitCode = runMain(['--client', 'claude', '--event', 'watch']);
