import { endFlightPlan } from '../../场/1-天陨/末地航线.ts';
import timeline from '../../场/1-天陨/时间线.ts';

const leadIn = timeline.events.endIsland.sec - timeline.events.rings.sec;
export const toIsland = (sec: number) => sec - leadIn;

export default endFlightPlan(toIsland);
