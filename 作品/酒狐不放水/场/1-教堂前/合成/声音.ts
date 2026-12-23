// 合成那一段的声音：终端一拍一下，后面跟着 2D 流程走。纯数据，时间是歌里的秒。
import type { SceneSound } from '../戏/类型.ts';
import { terminal } from './时刻.ts';

export const synthesisSounds: readonly SceneSound[] = [terminal.picked, terminal.next, terminal.start].map((sec, i) => ({ asset: '音效/block.lever.click', 在: { sec }, peakDb: -14, name: `终端点${i}` }));
