// 投射物核对：风矢（鼓风机三种外观、放箭、跟箭、贴地）和追踪迫击炮（齐射、擦过、劈开）几个例子接着排（视图.ts），没有声音。纯模块。
import { checkSeg } from '@engine/段/核对段.ts';
import { timeline } from './视图.ts';

export default checkSeg({ sec: timeline.totalSec });
