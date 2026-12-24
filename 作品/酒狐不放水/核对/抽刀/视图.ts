// 抽刀核对：把 戏/双刀-抽刀.ts 那一段单独放一遍，站位、朝向照它以后要接的地方。纯数据，段.ts 也读。
import { onGround, perch } from '../../场/1-教堂前/戏/交接.ts';
import { drawBlade } from '../../场/1-教堂前/戏/双刀-抽刀.ts';
import { headingOf } from '../../场/1-教堂前/轨.ts';

/** 第 10 小节第二拍起冲以后，正好接得上双刀那段迎面第二颗陨石 */
const spot = onGround([5.6, -121, 0]);
export const scene = drawBlade({ at: spot, heading: headingOf(perch[0] - spot[0], perch[1] - spot[1]) });
/** 从第 9 小节第一拍前一点放到冲出去以后 */
export const window = { from: scene.when.start, to: scene.when.dash + 0.35 } as const;
