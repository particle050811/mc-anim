// 锻造台和成弓共用无尽贪婪的动图帧序。这里只取物品贴图，三维弓身、弦的着色和遮罩由展示镜头加载。
import { animated } from '@库/物品/无尽动图.ts';
import idle from 'asset:贴图/天陨/待机';
import early from 'asset:贴图/天陨/蓄力初';
import mid from 'asset:贴图/天陨/蓄力中';
import full from 'asset:贴图/天陨/蓄力满';
import catalyst from 'asset:贴图/天陨/无尽催化剂';

export const catalystAt = animated(catalyst);
const bows = [idle, early, mid, full].map(animated);
export const bowAt = (sec: number, phase = 0) => bows[phase](sec);
