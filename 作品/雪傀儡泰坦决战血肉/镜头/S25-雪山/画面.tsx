// S25 雪山：巨山没了，是一座干净的雪山，山顶半埋着一颗裂了的南瓜头，眼里最后一点光慢慢灭掉。
import { clamp01 } from '@engine/core/数学.ts';
import { HalfBuriedHead } from '../../角色/半埋南瓜.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { emberAt } from './镜头.ts';

const { crown } = mountainOn('wide');

const picture: ShotPicture = {
  content: ({ clock }) => <HalfBuriedHead at={[crown[0], crown[1] - 6, crown[2] + 18]} yaw={-14} size={1.5} glow={clamp01(emberAt(clock.sec))} />,
};
export default picture;
