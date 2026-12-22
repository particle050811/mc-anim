// S14 双果：残雪上的怡人花和阴郁果，枝条手从右边一拍一拍探进来，第 3 拍碰到，第 4 拍摘下来。
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FruitPatch } from '../../生物/布景/残雪.tsx';

const picture: ShotPicture = { content: ({ clock }) => <FruitPatch film={clock.film} start={beatAt(14)} /> };
export default picture;
