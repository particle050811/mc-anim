// 通用渲染/调度告警钩子：一套实现同时接入 Claude Code、Antigravity（Gemini App/IDE/agy）与 Gemini CLI（用户 12-07 定）。
// 职责：
// 1. 严格识别并核验接入客户端（claude / antigravity / gemini）及本会话 id，客户端与载荷冲突时拒绝串台；
// 2. 命令守卫（pre-tool）：拦 pkill -f、等待循环里的 pgrep -f、没有上限的 until/while + sleep（.agents/memory/优化/调度.md「盯与等」）；
// 3. 调度告警接入：
//    - Claude Code：沿用 asyncRewake 后台常驻 `anim sched watch --max-sec 300 --source claude --session <id>`，有本会话告警退 2 叫醒模型；
//    - Antigravity / Gemini CLI（同步钩子，不支持 asyncRewake）：每轮快检 `anim sched watch --once --source <client> --session <id>`，
//      同时刷新看守租约，只接收归属本客户端本会话的告警，绝不阻塞也不误告 Claude Code。
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const supportedClients = new Set(['claude', 'antigravity', 'gemini']);
const geminiEventNames = new Set(['BeforeTool', 'AfterTool', 'BeforeAgent', 'AfterAgent', 'BeforeModel', 'AfterModel']);
const allClientEnvKeys = [
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_PID',
  'CLAUDECODE',
  'ANTIGRAVITY_CONVERSATION_ID',
  'ANTIGRAVITY_TRAJECTORY_ID',
  'ANTIGRAVITY_AGENT',
  'GEMINI_SESSION_ID',
  'GEMINI_CLI',
  'CODEX_THREAD_ID',
];

export const alternatives = [
  '杀进程：先 `pgrep -fl <串>` 看清是哪个，再 `kill <pid>`；',
  '等进程结束：`./anim sched wait --pid <pid>`（前台，默认最长 540 秒）或 `kill -0 <pid>` 判活；',
  '等 anim 任务：`./anim sched watch --task \'#<pid>\'`；',
  '等文件、闸空、内存：`./anim sched wait --file <路径> | --gate-empty | --memory <n>`；',
  '盯日志里的某行：用后台日志监听（tail -f | grep --line-buffered，过滤要连失败、告警一起盖住）。',
].join('\n');

export const normalizeClient = (raw) => {
  const v = String(raw ?? '').trim().toLowerCase();
  if (!v || v === 'auto') return 'auto';
  if (v === 'claude' || v === 'claude-code') return 'claude';
  if (v === 'antigravity' || v === 'agy') return 'antigravity';
  if (v === 'gemini' || v === 'gemini-cli') return 'gemini';
  return null;
};

/** 从 stdin 载荷结构判定强来源信号（载荷直接来自宿主进程，优先级高于可能继承的环境变量）。 */
const detectPayloadClient = (payload) => {
  if (!payload || typeof payload !== 'object') return null;
  if ('conversationId' in payload || 'hookEventName' in payload || 'toolCall' in payload || 'workspacePaths' in payload || 'artifactDirectoryPath' in payload)
    return 'antigravity';
  const snakeEvent = typeof payload.hook_event_name === 'string' ? payload.hook_event_name : '';
  if (geminiEventNames.has(snakeEvent) || payload.tool_name === 'run_shell_command')
    return 'gemini';
  if (
    payload.tool_name === 'Bash' ||
    'permission_mode' in payload ||
    String(payload.transcript_path ?? '').includes('.claude') ||
    (snakeEvent && ['PreToolUse', 'PostToolUse', 'UserPromptSubmit', 'Stop', 'SubagentStop'].includes(snakeEvent))
  )
    return 'claude';
  return null;
};

/** 环境变量信号：刻意忽略 CLAUDE_AGENT_SDK_VERSION（Antigravity 也会带）与 CLAUDE_PROJECT_DIR（Gemini CLI 兼容别名）。 */
const detectEnvClient = (env) => {
  if (env.GEMINI_SESSION_ID || env.GEMINI_CLI || env.GEMINI_PROJECT_DIR) return 'gemini';
  if (env.ANTIGRAVITY_CONVERSATION_ID || env.ANTIGRAVITY_AGENT === '1' || env.ANTIGRAVITY_TRAJECTORY_ID) return 'antigravity';
  if (env.CLAUDE_CODE_SESSION_ID || env.CLAUDECODE === '1' || env.CLAUDE_PID || env.CLAUDE_CODE_ENTRYPOINT) return 'claude';
  return null;
};

const sessionForClient = (client, payload, env) => {
  if (client === 'claude') return String(payload?.session_id ?? env.CLAUDE_CODE_SESSION_ID ?? '').trim();
  if (client === 'antigravity') return String(payload?.conversationId ?? env.ANTIGRAVITY_CONVERSATION_ID ?? env.ANTIGRAVITY_TRAJECTORY_ID ?? '').trim();
  if (client === 'gemini') return String(payload?.session_id ?? env.GEMINI_SESSION_ID ?? '').trim();
  return '';
};

/**
 * 确认并核验接入的是哪个客户端：
 * - 若显式指定 --client，必须与 stdin 载荷的强特征不冲突，冲突则直接中止，防止配置接错导致跨客户端误告；
 * - 确认客户端后，只从该客户端专属的字段与环境变量提取 sessionId，绝不混读别的客户端变量。
 */
export const detectHookClient = (payload = {}, env = process.env, explicitRaw = 'auto') => {
  const explicit = normalizeClient(explicitRaw);
  if (explicit === null) {
    return { ok: false, client: null, sessionId: '', shortSession: '', detectedBy: 'invalid', conflict: `不支持的 --client 参数：${explicitRaw}` };
  }
  const payloadClient = detectPayloadClient(payload);
  const envClient = detectEnvClient(env);
  if (explicit !== 'auto') {
    if (payloadClient && payloadClient !== explicit) {
      return {
        ok: false,
        client: null,
        sessionId: '',
        shortSession: '',
        detectedBy: 'conflict',
        conflict: `钩子声明客户端为 ${explicit}，但载荷属于 ${payloadClient}，拒绝串台执行`,
      };
    }
    const sessionId = sessionForClient(explicit, payload, env);
    return {
      ok: true,
      client: explicit,
      sessionId,
      shortSession: sessionId.slice(0, 8),
      detectedBy: payloadClient ? 'explicit+payload' : 'explicit',
      conflict: '',
    };
  }
  const resolved = payloadClient ?? envClient;
  if (!resolved || !supportedClients.has(resolved)) {
    return { ok: false, client: null, sessionId: '', shortSession: '', detectedBy: 'unknown', conflict: '无法确认接入客户端（既无已知载荷特征，也无对应环境变量）' };
  }
  const sessionId = sessionForClient(resolved, payload, env);
  return {
    ok: true,
    client: resolved,
    sessionId,
    shortSession: sessionId.slice(0, 8),
    detectedBy: payloadClient ? 'payload' : 'env',
    conflict: '',
  };
};

export const normalizeEvent = (rawEvent, payload = {}) => {
  const explicit = String(rawEvent ?? '').trim().toLowerCase();
  if (explicit) {
    if (explicit === '前' || explicit === 'pre-tool' || explicit === 'pretooluse' || explicit === 'beforetool') return 'pre-tool';
    if (explicit === '后' || explicit === 'post-tool' || explicit === 'posttooluse' || explicit === 'aftertool') return 'post-tool';
    if (explicit === 'watch' || explicit === 'userpromptsubmit') return 'watch';
    if (explicit === 'poll' || explicit === 'pre-invocation' || explicit === 'preinvocation' || explicit === 'beforeagent') return 'pre-invocation';
    if (explicit === 'post-invocation' || explicit === 'postinvocation') return 'post-invocation';
    if (explicit === 'session-start' || explicit === 'sessionstart') return 'session-start';
    if (explicit === 'stop' || explicit === 'afteragent') return 'stop';
  }
  const hookName = String(payload?.hookEventName ?? payload?.hook_event_name ?? '');
  if (hookName === 'PreToolUse' || hookName === 'BeforeTool') return 'pre-tool';
  if (hookName === 'PostToolUse' || hookName === 'AfterTool') return 'post-tool';
  if (hookName === 'UserPromptSubmit') return 'watch';
  if (hookName === 'SessionStart') return 'session-start';
  if (hookName === 'PreInvocation' || hookName === 'BeforeAgent') return 'pre-invocation';
  if (hookName === 'PostInvocation') return 'post-invocation';
  if (hookName === 'Stop' || hookName === 'AfterAgent') return 'stop';
  return 'watch';
};

const nestedShellRe = /(?:^|[\s;&|(])(?:\S*\/)?(?:ba|z|da|k)?sh(?:\s+-\w+)*\s+-\w*c\s+$|(?:^|[\s;&|(])eval\s+$/;
const timeLimitRe = /\bg?timeout\s+(?:-\S+\s+)*\d\S*\s+\S*$/;

/** 去掉 heredoc 正文和引号里的字（提交说明、文档里写到 pgrep -f、until 不算），只留引号里单独的变量名；`bash -c`、`eval` 后面那段会真执行，另外交出来 */
const splitCommand = (raw) => {
  const scripts = [];
  const source = String(raw ?? '').replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, ' ');
  const text = source.replace(/\\[\s\S]|'[^']*'|"(?:[^"\\]|\\[\s\S])*"/g, (part, offset) => {
    if (part[0] === '\\') return part;
    const inner = part.slice(1, -1);
    const before = source.slice(0, offset);
    if (nestedShellRe.test(before))
      scripts.push({ command: part[0] === '"' ? inner.replace(/\\(["$`\\])/g, '$1') : inner, limited: timeLimitRe.test(before.replace(/\s+-\w*c\s+$/, '')) });
    return part[0] === '"' && /^\$\{?\w+\}?$/.test(inner) ? inner : part[0] + part[0];
  });
  return { text, scripts };
};

export const stripLiterals = (s) => splitCommand(s).text;

/** 取出 until/while 循环（含嵌套）的条件和正文；for 有次数上限，只配对不返回 */
const findLoops = (text) => {
  const loops = [];
  const open = [];
  for (const m of text.matchAll(/(?<=(?:^|[;&|(){}\n!`]|\b(?:do|then|else))\s*)\b(until|while|for|select|do|done)\b/g)) {
    if (m[1] === 'do') {
      const top = open.at(-1);
      if (top && top.bodyAt === undefined) top.bodyAt = m.index;
    } else if (m[1] === 'done') {
      const top = open.pop();
      if (top?.bodyAt !== undefined && (top.kind === 'until' || top.kind === 'while'))
        loops.push({ kind: top.kind, condition: text.slice(top.at + top.kind.length, top.bodyAt), body: text.slice(top.bodyAt, m.index) });
    } else open.push({ kind: m[1], at: m.index });
  }
  return loops;
};

/** 循环有没有次数或时间上限：拿 SECONDS 或循环里自增自减的变量比大小，写在条件里，或在正文里比完就 break */
const isBoundedLoop = ({ kind, condition, body }) => {
  const whole = `${condition}\n${body}`;
  const counters = new Set(['SECONDS', 'EPOCHSECONDS']);
  for (const re of [/\b(\w+)=\$\(\(\s*\$?\{?\1\b\}?\s*[+-]/g, /\(\(\s*(\w+)\s*(?:\+\+|--|[+-]=)/g, /\(\(\s*(?:\+\+|--)(\w+)/g, /\blet\s+(\w+)\s*(?:\+\+|--|[+-]=)/g])
    for (const m of whole.matchAll(re)) counters.add(m[1]);
  const names = [...counters].join('|');
  const compare = `(?:\\b(?:${names})\\b[^;&|\\n]{0,12}?(?:\\s-(?:lt|le|gt|ge|eq|ne)\\b|[<>]=?|==)|(?:\\s-(?:lt|le|gt|ge|eq|ne)|[<>]=?|==)\\s*\\$?\\{?(?:${names})\\b)`;
  // while 里用 || 、until 里用 && 接上限，另一半条件成立时照样停不下来
  if (new RegExp(compare).test(condition) && !condition.includes(kind === 'while' ? '||' : '&&')) return true;
  return new RegExp(`${compare}[^\\n]{0,40}?(?:&&|\\bthen\\b)\\s*\\{?[^\\n}]{0,80}?\\b(?:break|exit|return)\\b`).test(body);
};

const fullMatchRe = (name) => new RegExp(`\\b${name}\\b[^|;&\\n]*\\s-(?:[A-Za-z]*f|-full\\b)`);
const pgrepFullRe = fullMatchRe('pgrep');
const pkillFullRe = fullMatchRe('pkill');
const killByPgrepRe = /\bkill\b[^|;&\n]*(?:\$\(|`)\s*pgrep\b[^|;&\n)`]*\s-(?:[A-Za-z]*f|-full\b)|\bpgrep\b[^|;&\n]*\s-(?:[A-Za-z]*f|-full\b)[^;&\n]*\|\s*xargs\b[^|;&\n]*\bkill\b/;

/** 只看一眼的 pgrep -f、有上限的循环、while read 逐行读都放行（用户 12-24 定） */
export const checkForbiddenCommand = (command, limited = false) => {
  const { text, scripts } = splitCommand(command);
  const reasons = new Set();
  if (pkillFullRe.test(text) || killByPgrepRe.test(text))
    reasons.add('不要按整条命令行匹配来杀进程（pkill -f、kill $(pgrep -f …)）：几个会话共用这台机器，别的会话的 shell、任务命令行里带同一串字也会被杀掉。');
  for (const loop of findLoops(text)) {
    if (/^\s*(?:IFS=\S*\s+)?read\b/.test(loop.condition)) continue;
    if (pgrepFullRe.test(loop.condition) || pgrepFullRe.test(loop.body))
      reasons.add('不要在等待循环里用 pgrep -f 判断进程结束：别的 shell（另一个等待循环、别的会话）命令行里写着同一串字也会匹配到，几个循环互相等，永远停不下来。');
    if (!limited && /\bsleep\b/.test(loop.condition + loop.body) && !isBoundedLoop(loop))
      reasons.add('不要手写没有上限的 until/while + sleep 等待循环（.agents/memory/优化/调度.md「盯与等」）：条件写偏就永远停不下来，资源闸告警也盖不住。');
  }
  for (const script of scripts)
    for (const reason of checkForbiddenCommand(script.command, limited || script.limited)) reasons.add(reason);
  return [...reasons];
};

// 子命令前可以有全局选项（--low-priority、--debug、--work <名>），照样算重活
const heavyJobRe = /(?:^|[\s;&|(])(?:\S*\/)?anim(?:\.cmd)?(?:\s+--(?:low-priority|debug)|\s+--work(?:=|\s+)\S+)*\s+(?:film|still|bench|verify|world\s+(?:bake|pregen|transcode)|extract|mcai)\b/;
export const isHeavyAnimCommand = (command) => heavyJobRe.test(String(command ?? ''));

export const extractToolCommand = (client, payload = {}) => {
  if (client === 'antigravity') {
    const args = payload?.toolCall?.args ?? {};
    const waitMs = Number(args.WaitMsBeforeAsync);
    return {
      command: String(args.CommandLine ?? ''),
      isBackground: Boolean(args.IsDaemon || (Number.isFinite(waitMs) && waitMs > 0 && waitMs <= 1000)),
    };
  }
  const input = payload?.tool_input ?? {};
  return {
    command: String(input.command ?? ''),
    isBackground: Boolean(input.run_in_background),
  };
};

export const formatPreToolResponse = (client, reasons) => {
  if (!reasons.length) {
    if (client === 'antigravity' || client === 'gemini') return { decision: 'allow' };
    return null;
  }
  const reason = `${reasons.join('\n')}\n改用：\n${alternatives}`;
  if (client === 'claude') {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    };
  }
  return { decision: 'deny', reason };
};

export const formatAlertResponse = (client, event, alertText, shortSession, payload = {}) => {
  const tag = `${client}:${shortSession || 'unknown'}`;
  const trimmed = String(alertText ?? '').trim();
  if (client === 'claude') {
    if (!trimmed) return { stdoutJson: null, stderrText: '', exitCode: 0 };
    return {
      stdoutJson: null,
      stderrText: `调度告警 [${tag}]（通用钩子自动盯，不用自己挂 Monitor）：${trimmed}\n看全貌：./anim sched --oneline；处理完接着干，下一次工具调用钩子会自动再挂。\n`,
      exitCode: 2,
    };
  }
  if (client === 'antigravity') {
    if (event === 'post-tool') return { stdoutJson: {}, stderrText: '', exitCode: 0 };
    if (event === 'stop') {
      const normalEnd = !payload?.terminationReason || payload.terminationReason === 'NO_TOOL_CALL';
      if (trimmed && !payload?.continuationActive && normalEnd) {
        return {
          stdoutJson: {
            decision: 'continue',
            reason: `调度告警 [${tag}]（通用钩子同步检）：${trimmed}\n看全貌：./anim sched --oneline`,
          },
          stderrText: '',
          exitCode: 0,
        };
      }
      return { stdoutJson: {}, stderrText: '', exitCode: 0 };
    }
    if (!trimmed) return { stdoutJson: {}, stderrText: '', exitCode: 0 };
    return {
      stdoutJson: {
        injectSteps: [
          {
            systemMessage: {
              systemMessage: `调度告警 [${tag}]（通用钩子同步检）：${trimmed}\n看全貌：./anim sched --oneline`,
            },
          },
        ],
      },
      stderrText: '',
      exitCode: 0,
    };
  }
  if (client === 'gemini') {
    if (event === 'stop') {
      if (trimmed && !payload?.stop_hook_active) {
        return {
          stdoutJson: {
            decision: 'deny',
            reason: `调度告警 [${tag}]（通用钩子同步检）：${trimmed}\n看全貌：./anim sched --oneline`,
          },
          stderrText: '',
          exitCode: 0,
        };
      }
      return { stdoutJson: {}, stderrText: '', exitCode: 0 };
    }
    if (!trimmed) return { stdoutJson: {}, stderrText: '', exitCode: 0 };
    const hookEventName =
      String(payload?.hook_event_name ?? '') ||
      (event === 'session-start' ? 'SessionStart' : event === 'post-tool' ? 'AfterTool' : 'BeforeAgent');
    return {
      stdoutJson: {
        hookSpecificOutput: {
          hookEventName,
          additionalContext: `调度告警 [${tag}]（通用钩子同步检）：${trimmed}\n看全貌：./anim sched --oneline`,
        },
      },
      stderrText: '',
      exitCode: 0,
    };
  }
  return { stdoutJson: null, stderrText: '', exitCode: 0 };
};

/** 构造给子进程 `anim sched watch` 的干净环境：剔除其他客户端的会话变量，只保留已核验的那一个。 */
export const sanitizeChildEnv = (env, client, sessionId) => {
  const next = { ...env };
  for (const k of allClientEnvKeys) delete next[k];
  if (client === 'claude' && sessionId) next.CLAUDE_CODE_SESSION_ID = sessionId;
  else if (client === 'antigravity' && sessionId) {
    next.ANTIGRAVITY_CONVERSATION_ID = sessionId;
    next.ANTIGRAVITY_AGENT = '1';
  } else if (client === 'gemini' && sessionId) {
    next.GEMINI_SESSION_ID = sessionId;
    next.GEMINI_CLI = '1';
  }
  return next;
};

const safeSlug = (s) => String(s ?? '').replace(/[^a-zA-Z0-9._-]/g, '_');

export const isMuted = (client, sessionId, tmpDir = os.tmpdir()) => {
  if (!sessionId) return false;
  const full = safeSlug(sessionId), short = safeSlug(sessionId.slice(0, 8));
  return [
    path.join(tmpDir, `anim-自动盯-${full}.静音`),
    path.join(tmpDir, `anim-sched-hook-${client}-${full}.静音`),
    path.join(tmpDir, `anim-sched-hook-${client}-${short}.静音`),
  ].some((p) => fs.existsSync(p));
};

const isAlive = (pid) => {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
};

/** 查 Claude Code 是否是非交互 `-p/--print`（用户 11-14 定：-p 会同步等 UserPromptSubmit 钩子，必须跳过）。 */
const isNonInteractiveClaude = (env = process.env) => {
  if (process.platform === 'win32') return false;
  let pid = Number(env.CLAUDE_PID) || process.ppid;
  for (let i = 0; i < 6 && pid > 1; i++) {
    const r = spawnSync('ps', ['-o', 'ppid=,args=', '-p', String(pid)], { encoding: 'utf8' });
    const m = (r.stdout ?? '').trim().match(/^(\d+)\s+(.*)$/s);
    if (!m) return false;
    const exe = path.basename((m[2].split(/\s/)[0] ?? '').replace(/\.exe$/i, ''));
    if (exe === 'claude') return /\s(-p|--print)(\s|$)/.test(m[2]);
    pid = Number(m[1]);
  }
  return false;
};

/** 沿父进程链找常驻宿主进程 PID（跳过 sh -c 短命子壳），用于写入同步钩子租约。 */
const findHostPid = (client, env = process.env) => {
  if (client === 'claude' && Number(env.CLAUDE_PID) > 1) return Number(env.CLAUDE_PID);
  if (process.platform === 'win32') return 0;
  let pid = process.ppid;
  for (let i = 0; i < 8 && pid > 1; i++) {
    const r = spawnSync('ps', ['-o', 'ppid=,comm=', '-p', String(pid)], { encoding: 'utf8' });
    const m = (r.stdout ?? '').trim().match(/^(\d+)\s+(.*)$/s);
    if (!m) return 0;
    const base = path.basename(m[2].trim()).replace(/\.exe$/i, '').toLowerCase();
    if (client === 'claude' && base === 'claude') return pid;
    if (client === 'antigravity' && (base === 'agy' || base.startsWith('antigravity'))) return pid;
    if (client === 'gemini' && base === 'gemini') return pid;
    pid = Number(m[1]);
  }
  return 0;
};

const resolveProjectRoot = (client, payload, env) => {
  const byScript = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  if (fs.existsSync(path.join(byScript, 'pipeline', 'cli', 'main.ts'))) return byScript;
  if (client === 'claude' && env.CLAUDE_PROJECT_DIR) return env.CLAUDE_PROJECT_DIR;
  if (client === 'gemini' && env.GEMINI_PROJECT_DIR) return env.GEMINI_PROJECT_DIR;
  if (Array.isArray(payload?.workspacePaths) && payload.workspacePaths[0]) return String(payload.workspacePaths[0]);
  return String(payload?.cwd ?? process.cwd());
};

const emitJson = (obj) => {
  if (obj !== null && obj !== undefined) process.stdout.write(JSON.stringify(obj));
};

const runClaudeWatchLoop = ({ projectRoot, sessionId, shortSession, env }) => {
  const pidFile = path.join(os.tmpdir(), `anim-自动盯-${safeSlug(sessionId)}.pid`);
  // O_EXCL 抢号：同一刻多个 Claude 钩子并发起，每个会话只留一只常驻看守
  const claim = () => {
    try {
      fs.writeFileSync(pidFile, String(process.pid), { flag: 'wx' });
      return true;
    } catch {
      return false;
    }
  };
  if (!claim()) {
    const oldPid = Number(fs.readFileSync(pidFile, 'utf8').trim());
    if (oldPid > 0 && isAlive(oldPid)) return 0;
    fs.rmSync(pidFile, { force: true });
    if (!claim()) return 0;
  }
  const onExit = () => {
    try {
      if (fs.readFileSync(pidFile, 'utf8').trim() === String(process.pid)) fs.rmSync(pidFile);
    } catch {}
  };
  process.on('exit', onExit);
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => process.exit(0));

  const rootPid = findHostPid('claude', env) || process.ppid;
  const entryFile = path.join(projectRoot, 'pipeline', 'cli', 'main.ts');
  const childEnv = sanitizeChildEnv(env, 'claude', sessionId);
  while (isAlive(rootPid)) {
    const r = spawnSync(
      process.execPath,
      [entryFile, 'sched', 'watch', '--max-sec', '300', '--source', 'claude', '--session', shortSession],
      { cwd: projectRoot, encoding: 'utf8', env: childEnv },
    );
    const output = (r.stdout ?? '').trim();
    if (r.status === 0 && output) {
      const res = formatAlertResponse('claude', 'watch', output, shortSession);
      process.stderr.write(res.stderrText);
      return res.exitCode;
    }
    // 124 = 到点重挂；其余异常退出不重试，避免空转
    if (r.status !== 124) break;
  }
  return 0;
};

const runSyncPoll = ({ client, event, projectRoot, sessionId, shortSession, payload, env }) => {
  if (!sessionId || isMuted(client, sessionId)) {
    emitJson(formatAlertResponse(client, event, '', shortSession, payload).stdoutJson);
    return 0;
  }
  const entryFile = path.join(projectRoot, 'pipeline', 'cli', 'main.ts');
  const hostPid = findHostPid(client, env);
  const args = [entryFile, 'sched', 'watch', '--once', '--source', client, '--session', shortSession];
  if (hostPid > 1) args.push('--host-pid', String(hostPid));
  const r = spawnSync(process.execPath, args, {
    cwd: projectRoot,
    encoding: 'utf8',
    env: sanitizeChildEnv(env, client, sessionId),
  });
  const output = r.status === 0 ? (r.stdout ?? '').trim() : '';
  const res = formatAlertResponse(client, event, output, shortSession, payload);
  emitJson(res.stdoutJson);
  if (res.stderrText) process.stderr.write(res.stderrText);
  return res.exitCode;
};

const parseCliArgs = (argv) => {
  let client = 'auto', event = '', whoami = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--client' && argv[i + 1]) client = argv[++i];
    else if (a.startsWith('--client=')) client = a.slice('--client='.length);
    else if (a === '--event' && argv[i + 1]) event = argv[++i];
    else if (a.startsWith('--event=')) event = a.slice('--event='.length);
    else if (a === '--whoami') whoami = true;
    else if (a === '前' || a === '后') event = a;
  }
  return { client, event, whoami };
};

const readStdinJson = () => {
  try {
    if (process.stdin.isTTY) return {};
    const raw = fs.readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const runMain = (argv = process.argv.slice(2), env = process.env) => {
  const opts = parseCliArgs(argv);
  const payload = readStdinJson();
  const id = detectHookClient(payload, env, opts.client);
  const event = normalizeEvent(opts.event, payload);
  const projectRoot = resolveProjectRoot(id.client, payload, env);

  if (opts.whoami) {
    emitJson({
      ok: id.ok,
      client: id.client,
      sessionId: id.sessionId,
      shortSession: id.shortSession,
      detectedBy: id.detectedBy,
      conflict: id.conflict,
      event,
      watchMode: id.client === 'claude' ? 'async-rewake' : id.client ? 'sync-poll' : 'none',
      projectRoot,
    });
    process.stdout.write('\n');
    return id.ok ? 0 : 1;
  }

  if (!id.ok || !id.client) {
    // 识别冲突或无法确认客户端：安全跳过，不跨端误告也不阻断正常工具执行
    if (id.conflict) process.stderr.write(`[anim-sched-hook] ${id.conflict}\n`);
    return 0;
  }

  if (event === 'pre-tool') {
    const { command } = extractToolCommand(id.client, payload);
    const reasons = checkForbiddenCommand(command);
    emitJson(formatPreToolResponse(id.client, reasons));
    return 0;
  }

  if (event === 'post-tool') {
    if (id.client === 'claude') {
      const { command, isBackground } = extractToolCommand(id.client, payload);
      if (isBackground && isHeavyAnimCommand(command)) {
        let alreadyWatching = false;
        try {
          alreadyWatching = /cli\/main\.ts sched watch/.test(execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' }));
        } catch {}
        if (!alreadyWatching) {
          emitJson({
            hookSpecificOutput: {
              hookEventName: 'PostToolUse',
              additionalContext:
                `后台开了 anim 重活，这会儿机器上没有 \`sched watch\` 在跑（当前会话 ${id.client}:${id.shortSession || '?'}）。` +
                '不用自己拿 Monitor 挂：通用告警钩子会在下一次工具调用或用户发话时补挂（子 Agent、非交互 `claude -p` 不挂）；放了 `.静音` 文件停挂的，开工前删掉。' +
                '资源闸等内存、排队长、「请主 Agent 决定」这类告警只写进渲染日志的 stderr，没有 盯 就没人知道（.agents/memory/优化/调度.md「盯与等」）。',
            },
          });
        }
      }
      return 0;
    }
    return runSyncPoll({ client: id.client, event, projectRoot, sessionId: id.sessionId, shortSession: id.shortSession, payload, env });
  }

  if (id.client === 'claude') {
    // Claude Code 子 Agent 共用父会话 session_id，告警归主 Agent 管；非交互 claude -p 不起后台盯
    if (payload?.agent_id || payload?.agent_type) return 0;
    if (isNonInteractiveClaude(env)) return 0;
    if (!id.sessionId || isMuted('claude', id.sessionId)) return 0;
    return runClaudeWatchLoop({ projectRoot, sessionId: id.sessionId, shortSession: id.shortSession, env });
  }

  return runSyncPoll({ client: id.client, event, projectRoot, sessionId: id.sessionId, shortSession: id.shortSession, payload, env });
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runMain();
}
