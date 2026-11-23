// 魂符核对：库/物品/魂符.tsx 两种状态（空、有女仆）挨着李樱看大小和贴图，一秒一个视图（视图.ts）。正式段没用到魂符，这是它唯一的画面。
import { checkSeg } from '@engine/段/核对段.ts';
import { views } from './视图.ts';

export default checkSeg({ sec: views.length });
