// 段签首尾帧 160×90 灰度小图滤镜和取帧（段签派生和单测共用，保证两边逐位一致）。
import { config } from '../环境/配置.ts';
import { runCaptureBytes } from '../环境/子进程.ts';

/** 接缝比的小图：160×90 灰度（段签的首尾帧小图也用它，见 验收.ts 的 扫母版） */
export const grayFilter = 'scale=160:90,format=gray';

export const grayFrame = (file: string, frame: number) =>
  runCaptureBytes([config('ffmpeg'), '-v', 'error', '-i', file, '-vf', `select=eq(n\\,${frame}),${grayFilter}`, '-vframes', '1', '-f', 'rawvideo', '-']);
