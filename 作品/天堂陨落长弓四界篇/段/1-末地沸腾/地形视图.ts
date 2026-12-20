import { endFlightPlan } from '../../场/1-天陨/末地航线.ts';
import { orbitLead, orbitTime } from '../../场/1-天陨/末地时钟.ts';

// 远域着色器使用原环带时钟，区段预取从段内零秒进入，两者对齐外岛的同一零点。
export const toIsland = (sec: number) => sec - orbitLead;

export default endFlightPlan(sec=>toIsland(orbitTime(sec)));
