import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { retry } from './锁.ts';
// 明细的写入、查看和排队估计共用。名字可能转义重名，筛选后仍要核 JSON 里的标签。
export const detailFilePart = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '_');
export const detailFileTag = (name: string) => /^\d{8}-\d{6}-(.+)-\d+\.json$/.exec(name)?.[1];
export const readJson = <T>(file: string): T | null => { try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}
catch {
    return null;
} };
/** 临时文件不放票目录，避免排队列目录里混入无关临时文件名。 */
export const writeJson = (file: string, value: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = path.join(path.dirname(path.dirname(file)), `.anim-${process.pid}-${randomUUID()}.tmp`);
    try {
        fs.writeFileSync(tmp, JSON.stringify(value) + '\n');
        retry(() => fs.renameSync(tmp, file));
    }
    finally {
        fs.rmSync(tmp, { force: true });
    }
};
export const listFiles = (dir: string) => { try {
    return fs.readdirSync(dir);
}
catch {
    return [];
} };
const hintedAt = new Map<string, number>();
/** 监控类写入（心跳、监测、票状态、告警）失败绝不能杀掉排队或渲染；同名一分钟只说一行。 */
export const promptOnly = (noticeKey: string, fn: () => void) => {
    try {
        fn();
    }
    catch (err) {
        const now = Date.now();
        if (now - (hintedAt.get(noticeKey) ?? 0) < 60000)
            return;
        hintedAt.set(noticeKey, now);
        console.error(`!! ${noticeKey}失败（不影响任务）：${(err as Error).message}`);
    }
};
