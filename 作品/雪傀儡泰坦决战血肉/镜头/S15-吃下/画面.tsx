// S15 吃下：第 1、3 拍各咬一口，绿光紫光从刻孔里漏出来。
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { EatingSet } from '../../生物/布景/南瓜嘴边.tsx';
import { innerGlow } from './镜头.ts';

const picture: ShotPicture = { content: ({ clock }) => <EatingSet film={clock.film} start={beatAt(15)} first={beatAt(15, 1)} second={beatAt(15, 3)} glow={innerGlow(clock.film)} /> };
export default picture;
