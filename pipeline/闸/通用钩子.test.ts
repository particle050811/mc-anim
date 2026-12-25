import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectCallerIdentity, readCaller } from './发起者.ts';
import { checkWatch, isWatchRecordAlive, resolveSchedulerEnv, type TaskInfo } from './任务.ts';
import {
  checkForbiddenCommand,
  detectHookClient,
  extractToolCommand,
  formatAlertResponse,
  formatPreToolResponse,
  isHeavyAnimCommand,
  normalizeEvent,
  sanitizeChildEnv,
} from '../../.agents/hooks/sched-hook.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');
const hookScript = path.join(repoRoot, '.agents', 'hooks', 'sched-hook.mjs');
const claudeGuardShim = path.join(repoRoot, '.claude', 'hooks', '盯与等.mjs');

describe('发起者客户端识别（Claude Code / Antigravity / Gemini / Codex）', () => {
  it('各自环境变量准确识别，不受干扰变量误判', () => {
    // Antigravity 环境会带 CLAUDE_AGENT_SDK_VERSION，绝不能误判成 claude
    expect(detectCallerIdentity({ ANTIGRAVITY_AGENT: '1', ANTIGRAVITY_CONVERSATION_ID: '1097dff2-cf70-4268-ba0b-907714290096', CLAUDE_AGENT_SDK_VERSION: '1.0.0' })).toEqual({
      source: 'antigravity',
      session: '1097dff2',
    });
    // Gemini CLI 会设 CLAUDE_PROJECT_DIR 兼容别名，绝不能误判成 claude
    expect(detectCallerIdentity({ GEMINI_SESSION_ID: 'abcd9876-0000', CLAUDE_PROJECT_DIR: '/tmp/x' })).toEqual({
      source: 'gemini',
      session: 'abcd9876',
    });
    expect(detectCallerIdentity({ CLAUDE_CODE_SESSION_ID: '1a4c2448-aaaa' })).toEqual({
      source: 'claude',
      session: '1a4c2448',
    });
    expect(detectCallerIdentity({ CODEX_THREAD_ID: 'cdx12345-9999' })).toEqual({
      source: 'codex',
      session: 'cdx12345',
    });
    expect(detectCallerIdentity({})).toEqual({ source: '人', session: '' });
  });

  it('嵌套调用时按最近祖先进程裁决真实发起客户端', () => {
    const nestedEnv = {
      CLAUDE_CODE_SESSION_ID: 'clau1111-xxxx',
      ANTIGRAVITY_CONVERSATION_ID: 'ag222222-yyyy',
      ANTIGRAVITY_AGENT: '1',
    };
    expect(detectCallerIdentity(nestedEnv, ['zsh', '/Users/p/.local/bin/agy', 'claude'])).toEqual({
      source: 'antigravity',
      session: 'ag222222',
    });
    expect(detectCallerIdentity(nestedEnv, ['zsh', 'claude', '/Applications/Antigravity.app/Contents/MacOS/Antigravity'])).toEqual({
      source: 'claude',
      session: 'clau1111',
    });
  });
});

describe('同步钩子租约与 checkWatch', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-hook-lease-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it('已登记活跃同步钩子租约的 Antigravity 会话不报 盯未挂', () => {
    const now = Date.now();
    const caller = readCaller({ ANTIGRAVITY_CONVERSATION_ID: 'ag888888-1234' }, [], dir, false);
    const e = resolveSchedulerEnv({ lockDir: dir, caller, nowMs: () => now });
    const watchDir = path.join(e.schedulerDir, '盯');
    fs.mkdirSync(watchDir, { recursive: true });
    fs.writeFileSync(
      path.join(watchDir, 'hook-antigravity-ag888888.json'),
      JSON.stringify({ pid: 999999, hostPid: process.pid, source: 'antigravity', session: 'ag888888', mode: 'hook', updatedAt: now - 1000 }),
    );
    const info: TaskInfo = { task: 'T1', start: now, heartbeat: now, initiator: caller, decl: { kind: 'still' }, host: e.localHost };
    checkWatch(e, info);
    expect(fs.existsSync(path.join(e.schedulerDir, '未挂-ag888888.json'))).toBe(false);
    expect(isWatchRecordAlive({ pid: 999999, hostPid: process.pid, source: 'antigravity', session: 'ag888888', mode: 'hook', updatedAt: now - 10_000_000 }, now)).toBe(false);
  });
});

describe('通用钩子 sched-hook.mjs 协议与客户端校验', () => {
  it('按载荷和环境准确识别 Claude Code / Antigravity / Gemini CLI，拒绝串台', () => {
    const ag = detectHookClient(
      { conversationId: '1097dff2-cf70', hookEventName: 'PreInvocation' },
      { CLAUDE_CODE_SESSION_ID: 'should-not-leak' },
      'antigravity',
    );
    expect(ag).toMatchObject({ ok: true, client: 'antigravity', shortSession: '1097dff2', detectedBy: 'explicit+payload' });

    const conflict = detectHookClient(
      { conversationId: '1097dff2-cf70', hookEventName: 'PreInvocation' },
      { CLAUDE_CODE_SESSION_ID: '1a4c2448' },
      'claude',
    );
    expect(conflict.ok).toBe(false);
    expect(conflict.conflict).toContain('拒绝串台');

    const gemini = detectHookClient(
      { session_id: 'gm555555-aaaa', hook_event_name: 'BeforeAgent' },
      { CLAUDE_PROJECT_DIR: '/tmp/alias' },
      'auto',
    );
    expect(gemini).toMatchObject({ ok: true, client: 'gemini', shortSession: 'gm555555', detectedBy: 'payload' });

    const claude = detectHookClient(
      { session_id: 'cl999999-bbbb', hook_event_name: 'PreToolUse', tool_name: 'Bash' },
      { ANTIGRAVITY_CONVERSATION_ID: 'should-not-leak' },
      'auto',
    );
    expect(claude).toMatchObject({ ok: true, client: 'claude', shortSession: 'cl999999', detectedBy: 'payload' });
  });

  it('sanitizeChildEnv 剔除其余客户端会话变量，只留当前已核验客户端', () => {
    const dirty = {
      PATH: '/usr/bin',
      CLAUDE_CODE_SESSION_ID: 'cl1',
      ANTIGRAVITY_CONVERSATION_ID: 'ag1',
      ANTIGRAVITY_AGENT: '1',
      GEMINI_SESSION_ID: 'gm1',
      CODEX_THREAD_ID: 'cx1',
    };
    const forAg = sanitizeChildEnv(dirty, 'antigravity', 'ag-clean');
    expect(forAg.ANTIGRAVITY_CONVERSATION_ID).toBe('ag-clean');
    expect(forAg.CLAUDE_CODE_SESSION_ID).toBeUndefined();
    expect(forAg.GEMINI_SESSION_ID).toBeUndefined();
    expect(forAg.CODEX_THREAD_ID).toBeUndefined();

    const forClaude = sanitizeChildEnv(dirty, 'claude', 'cl-clean');
    expect(forClaude.CLAUDE_CODE_SESSION_ID).toBe('cl-clean');
    expect(forClaude.ANTIGRAVITY_CONVERSATION_ID).toBeUndefined();
    expect(forClaude.ANTIGRAVITY_AGENT).toBeUndefined();
  });

  it.each([
    'pgrep -fl vitest | cut -c1-160',
    'n=$(pgrep -f chrome-headless-shell | wc -l); echo $n',
    'for i in 1 2 3; do pgrep -f film || break; sleep 1; done',
    'while IFS= read -r f; do echo "$f"; sleep 0.1; done < list',
    'while read a; do echo $a; done < l; for i in 1 2; do sleep 1; done',
    'i=0; while [ "$i" -lt 5 ]; do i=$((i+1)); sleep 1; done',
    'until grep -q ok log; do sleep 6; [ $((SECONDS)) -gt 400 ] && break; done',
    'until [ -s a.jpg ] || (( ++n > 60 )); do sleep 1; done',
    "timeout 60 bash -c 'until [ -s a.jpg ]; do sleep 1; done'",
    "cat > 说明.md <<'EOF'\npkill -f chrome\nEOF",
    'git commit -m "钩子：bash -c 里的 pkill -f 也拦"',
  ])('守卫放行只查看和有上限的写法：%s', (command) => {
    expect(checkForbiddenCommand(command)).toEqual([]);
  });

  it.each([
    ['pkill -f chrome', /杀进程/],
    ['pkill --full chrome', /杀进程/],
    ['bash -c "pkill -f chrome"', /杀进程/],
    ["zsh -lc 'echo 1; pkill -9 -f chrome'", /杀进程/],
    ['kill $(pgrep -f chrome)', /杀进程/],
    ['pgrep -f chrome | xargs kill -9', /杀进程/],
    ['while pgrep -f "film 1" >/dev/null; do :; done', /pgrep -f/],
    ['until [ -s a.jpg ] || ! pgrep -f r.sh; do sleep 5; done', /没有上限/],
    ['until [ -f x ]; do sleep 5; done', /没有上限/],
    ['until [ $(ls | wc -l) -ge 5 ]; do sleep 5; done', /没有上限/],
    ['i=0; while [ ! -f x ] || [ $i -lt 5 ]; do i=$((i+1)); sleep 1; done', /没有上限/],
    ['while true; do for i in 1 2; do echo $i; done; sleep 5; done', /没有上限/],
    ["bash -c 'while true; do sleep 5; done'", /没有上限/],
  ])('守卫拦下误杀和停不下来的写法：%s', (command, reason) => {
    expect(checkForbiddenCommand(command).join('\n')).toMatch(reason);
  });

  it('PreToolUse 守卫按三端协议返回拒绝/放行，引号和 heredoc 里的字不误拦', () => {
    expect(checkForbiddenCommand('pkill -f anim')).toHaveLength(1);
    expect(checkForbiddenCommand('while true; do sleep 5; done')).toHaveLength(1);
    expect(checkForbiddenCommand('git commit -m "不要写 pgrep -f 和 while do sleep done"')).toHaveLength(0);
    expect(isHeavyAnimCommand('./anim --low-priority film 6-斩娜迦')).toBe(true);
    expect(isHeavyAnimCommand('./anim sched --oneline')).toBe(false);

    const denyReasons = checkForbiddenCommand('pkill -f chrome');
    expect(formatPreToolResponse('claude', denyReasons)).toMatchObject({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' },
    });
    expect(formatPreToolResponse('claude', [])).toBeNull();
    expect(formatPreToolResponse('antigravity', denyReasons)).toMatchObject({ decision: 'deny' });
    expect(formatPreToolResponse('antigravity', [])).toEqual({ decision: 'allow' });
    expect(formatPreToolResponse('gemini', [])).toEqual({ decision: 'allow' });

    expect(extractToolCommand('antigravity', { toolCall: { args: { CommandLine: './anim still a 0', WaitMsBeforeAsync: 500 } } })).toEqual({
      command: './anim still a 0',
      isBackground: true,
    });
    expect(normalizeEvent('', { hookEventName: 'PreInvocation' })).toBe('pre-invocation');
    expect(normalizeEvent('', { hook_event_name: 'AfterAgent' })).toBe('stop');
  });

  it('告警响应严格遵循各端格式并防 Stop 死循环', () => {
    const claudeAlert = formatAlertResponse('claude', 'watch', '12-07T05:00:00Z 排队长 #9', 'cl123456');
    expect(claudeAlert.exitCode).toBe(2);
    expect(claudeAlert.stderrText).toContain('[claude:cl123456]');

    const agPre = formatAlertResponse('antigravity', 'pre-invocation', '12-07T05:00:00Z 静帧重复失败 #9', 'ag123456');
    expect(agPre.exitCode).toBe(0);
    expect((agPre.stdoutJson as { injectSteps?: Array<{ systemMessage?: { systemMessage?: string } }> }).injectSteps?.[0]?.systemMessage?.systemMessage).toContain('[antigravity:ag123456]');

    expect(formatAlertResponse('antigravity', 'stop', '告警', 'ag123456', { terminationReason: 'NO_TOOL_CALL', continuationActive: false }).stdoutJson).toMatchObject({
      decision: 'continue',
    });
    // continuationActive 为真或非正常结束时不二次续跑，防死循环
    expect(formatAlertResponse('antigravity', 'stop', '告警', 'ag123456', { terminationReason: 'NO_TOOL_CALL', continuationActive: true }).stdoutJson).toEqual({});
    expect(formatAlertResponse('antigravity', 'stop', '告警', 'ag123456', { terminationReason: 'USER_CANCELED', continuationActive: false }).stdoutJson).toEqual({});

    const gmBefore = formatAlertResponse('gemini', 'pre-invocation', '12-07T05:00:00Z 负载 机器', 'gm123456', { hook_event_name: 'BeforeAgent' });
    expect(gmBefore.stdoutJson).toMatchObject({ hookSpecificOutput: { hookEventName: 'BeforeAgent' } });
    expect(formatAlertResponse('gemini', 'stop', '告警', 'gm123456', { stop_hook_active: true }).stdoutJson).toEqual({});
  });

  it('真实子进程冒烟：通用脚本与 .claude 兼容薄入口都能正确识别与拦截', () => {
    const whoami = spawnSync(process.execPath, [hookScript, '--client', 'gemini', '--whoami'], {
      input: JSON.stringify({ session_id: 'gm777777-0000', hook_event_name: 'BeforeAgent' }),
      encoding: 'utf8',
      env: { PATH: process.env.PATH },
    });
    expect(whoami.status).toBe(0);
    expect(JSON.parse(whoami.stdout)).toMatchObject({ ok: true, client: 'gemini', shortSession: 'gm777777', watchMode: 'sync-poll' });

    const shimDeny = spawnSync(process.execPath, [claudeGuardShim, '前'], {
      input: JSON.stringify({ session_id: 'cl888888-0000', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'pkill -f anim' } }),
      encoding: 'utf8',
      env: { PATH: process.env.PATH },
    });
    expect(shimDeny.status).toBe(0);
    expect(JSON.parse(shimDeny.stdout)).toMatchObject({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' },
    });
  });
});
