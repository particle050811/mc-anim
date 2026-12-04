// 核对-爆山级破坏：第 7 条共用底座 4 场景验证（迫击炮巨坑、撞穿厚墙、监守者砸地+音爆巨沟、超高速火箭跳+冲刺）。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
