// S20a 对撞：左边方块雪崩、右边血肉浪撞在一起，白和红的碎块冲上天。第 2 拍白的往右压过去半步。
import { clamp01, easeOutCubic, lerp } from '@engine/core/数学.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { Avalanche, ClashPlume } from '../../冰雪/雪崩.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FleshWave } from '../../血肉/血浪.tsx';
import { clashX } from './镜头.ts';
import { fleshChips, fleshChipMaterial } from '../碎肉.ts';

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const shove = easeOutCubic(clamp01((film - beatAt(20, 2)) / 0.22)) * 9, z = groundUnder('battle')(Math.round(clashX), 0);
    const into = lerp(0.9, 1, easeOutCubic(clamp01(sec / 0.07)));
    return (
      <>
        <Avalanche at={[clashX - 1 + shove, 0, z - 1]} progress={into} film={film} width={124} height={50} />
        <FleshWave film={film} at={[clashX + 38 - 3 * into + shove, 10, z - 4]} yaw={-90} width={120} height={60} progress={0.74} seed={3} />
        <ClashPlume at={[clashX + shove * 0.7, 0, z + 34]} sec={sec - 0.05} height={62} lean={-0.35} />
        <ClashPlume at={[clashX + shove * 0.7, 0, z + 32]} sec={sec - 0.05} height={56} lean={0.4} seed={9} palette={fleshChips} material={fleshChipMaterial()} id={7} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
