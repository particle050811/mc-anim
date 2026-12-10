// anim still 短周期常驻热守护的独立子进程入口（由 pipeline/渲/静帧守护.ts 分离拉起，不经过 CLI 任务/运行记录包装）。
import '../环境/别名注册.ts';
import type { RenderLevel } from '../../engine/段/设置值.ts';
import { setSpecifiedWork } from '../环境/作品.ts';
import { runStillDaemonServer } from './静帧守护.ts';

const arg = (flag: string): string | undefined => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const key = arg('--key');
const work = arg('--work');
const segKey = arg('--seg');
const level = (arg('--level') ?? '视频') as RenderLevel;
const scaleRaw = arg('--scale');
const scale = scaleRaw !== undefined ? Number(scaleRaw) : undefined;

if (!key || !work || !segKey) process.exit(2);
setSpecifiedWork(work);
void runStillDaemonServer({ key, level, scale: Number.isFinite(scale) ? scale : undefined, segKey });
