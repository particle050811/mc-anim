// 运行记录和耗时表：每条 anim 命令结束时写一份 run/运行记录/<UTC>-<命令>-<pid>.json（参数、提交、事件、退出码），
// 并往 run/logs/耗时.tsv 追加一行；渲染等长任务另按段追加，开跑前用它报预计耗时（用户要求长任务先报预计耗时）。
// still、film 渲段的分阶段耗时另记（阶段.ts）。
import fs from 'node:fs';
import path from 'node:path';
import { timingLogPath, runLogDir, config } from '../环境/配置.ts';
import { commitStatus } from '../环境/路径.ts';
import { maskCommand } from '../闸/发起者.ts';
import type { StageRecord } from './阶段.ts';

const headerLine = '开始（UTC）\t标签\t秒\t退出码\t主机\t命令\n';

/** 2026-10-21T09:25:03Z 形式 */
export const utcTime = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');

/** 月日-时分（UTC），预览和交付目录名用 */
export const utcMonthDayTime = (ms = Date.now()) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
};

const oneLine = (s: string) => s.replace(/[\t\r\n]+/g, ' ');

export const recordTiming = (label: string, startMs: number, elapsedSec: number, exitCode: number, command: string, timingFile = timingLogPath()) => {
  fs.mkdirSync(path.dirname(timingFile), { recursive: true });
  const line = `${utcTime(startMs)}\t${oneLine(label)}\t${elapsedSec.toFixed(1)}\t${exitCode}\t${oneLine(config('主机'))}\t${oneLine(command)}\n`;
  if (!fs.existsSync(timingFile)) fs.writeFileSync(timingFile, headerLine + line, 'utf8');
  else fs.appendFileSync(timingFile, line, 'utf8');
};

/** 同一批估时只读一次日志，不跨命令保留。倒着取每个标签最近五次成功的秒数，偶数取较大中位数。 */
export const timingEstimator = (timingFile = timingLogPath()) => {
  let medians: Map<string, number> | undefined;
  return (label: string) => {
    if (!medians) {
      medians = new Map();
      let lines: string[];
      try {
        lines = fs.readFileSync(timingFile, 'utf8').split('\n');
      } catch {
        return null;
      }
      const samples = new Map<string, number[]>();
      for (let i = lines.length - 1; i > 0; i--) {
        const [, name, seconds, exitCode] = lines[i]!.split('\t', 4);
        if (!name || exitCode !== '0' || !seconds || !Number.isFinite(Number(seconds))) continue;
        const recent = samples.get(name) ?? [];
        if (recent.length < 5) recent.push(Number(seconds));
        samples.set(name, recent);
      }
      for (const [name, recent] of samples) medians.set(name, recent.sort((a, b) => a - b)[Math.floor(recent.length / 2)]!);
    }
    return medians.get(label) ?? null;
  };
};

export type RunEvent = { time: string; level: '信息' | '警告' | '错误'; text: string; /** 命令抛出的错（cli/路由.ts）：屏幕上不一定打，这里总记 */ stack?: string };

export class RunRecord {
  task?: string;
  private ended = false;
  command: string;
  params: string[];
  startMs = Date.now();
  events: RunEvent[] = [];
  artifacts: string[] = [];
  /** still、film 渲段的分阶段耗时（阶段.ts）；没有就不写进记录 */
  stage: StageRecord[] = [];

  constructor(command: string, params: string[]) {
    this.command = command;
    this.params = params;
  }

  log(level: RunEvent['level'], messageText: string) {
    this.events.push({ time: utcTime(), level: level, text: messageText });
    if (level !== '信息') console.error(`${level === '警告' ? '!!' : '✗'} ${messageText}`);
  }

  endedAt(exitCode: number) {
    if(this.ended)return;this.ended=true;
    const elapsedSec = (Date.now() - this.startMs) / 1000;
    const commandLine = maskCommand(['anim', this.command, ...this.params]);
    try {
      recordTiming(`anim ${this.command}`, this.startMs, elapsedSec, exitCode, commandLine);
      const dir = runLogDir();
      fs.mkdirSync(dir, { recursive: true });
      const fileName = `${utcTime(this.startMs).replace(/[-:]/g, '').replace('T', '-').replace('Z', '')}-${this.command}-${process.pid}.json`;
      const runRecord = {
        task: this.task,
        command: commandLine,
        startedAt: utcTime(this.startMs),
        sec: Number(elapsedSec.toFixed(1)),
        exitCode: exitCode,
        host: config('主机'),
        platform: `${process.platform}-${process.arch}`,
        node: process.version,
        code: commitStatus(),
        cwd: process.cwd(),
        events: this.events,
        artifacts: this.artifacts,
        ...(this.stage.length ? { stage: this.stage } : {}),
      };
      fs.writeFileSync(path.join(dir, fileName), JSON.stringify(runRecord, null, 2) + '\n', 'utf8');
    } catch (e) {
      console.error(`!! 运行记录没写成：${(e as Error).message}`);
    }
  }
}
