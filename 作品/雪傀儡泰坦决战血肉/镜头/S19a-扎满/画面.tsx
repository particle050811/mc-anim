// S19a 扎满：巨山迎面扎满冰锥，冰从伤口往外爬，第 2 拍再往里进一截；山腰刺出一排骨刺，正朝泰坦那边捅。
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceHits, type IceHit } from '../../冰雪/冰锥.tsx';
import { GreenSplash } from '../../冰雪/绿血.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain, onMountain, snapToMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { BoneSpikes } from '../../血肉/骨刺.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';

// 伤口绕山的方位：朝泰坦是 180 度，朝镜头约 220 度
const wounds = [
  [206, 122, 0], [186, 108, 3], [226, 102, 1], [200, 88, 2], [240, 126, 4], [174, 80, 1], [220, 74, 0], [193, 136, 4], [246, 84, 3], [207, 60, 3], [182, 52, 2], [233, 54, 1], [160, 116, 0], [258, 108, 2],
] as const;
const hits: IceHit[] = wounds.map(([angle, height, shape], i) => {
  const a = (angle / 180) * Math.PI, at = onMountain('battle', angle, height), out: V3 = [Math.cos(a), Math.sin(a), 0.35];
  // 都是泰坦那边射来的，从环阵靠里那半边来，在画面里才是横着的、看得出收尖；越靠侧面的越往山里拐，不然擦着面进去
  const way: V3 = [at[0], at[1] - 34 - (i % 3) * 10, at[2] - 40], long = Math.hypot(...way);
  const bite = 0.1 + 0.8 * Math.max(0, (angle - 205) / 50);
  return { at, dir: [way[0] / long - out[0] * bite, way[1] / long - out[1] * bite, way[2] / long - 0.08 * (i % 2)], normal: out, shape, scale: 1, delay: (i % 5) * 0.012 };
});
/** 第 2 拍喷绿血的伤口：朝镜头这半边的，往外、往来路那边溅 */
const cuts = hits.filter((_, i) => wounds[i]![0] > 184 && wounds[i]![0] < 250).map((h) => ({ at: h.at, dir: [h.normal![0] - 0.35 * h.dir[0], h.normal![1] - 0.35 * h.dir[1], 0.55] as V3 }));
const snap = snapToMountain('battle');
const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const push = easeOutCubic(clamp01((film - beatAt(19, 2)) / 0.1));
    return (
      <>
        <FangCrown film={film} at={battleMountain.seat} yaw={-52} gaze={[-10, -12]} flare={8 + 6 * push} />
        <IceHits hits={hits} sec={sec + 0.05} push={push} frost={0.45 + 0.35 * easeOutCubic(sec / 0.5) + 0.2 * push} snap={snap} film={film} />
        {hits.map((h, i) => i % 2 === 0 && <IceBurst key={i} at={h.at} sec={sec + 0.04 - h.delay!} dir={h.normal!} spread={0.7} count={34} speed={[14, 60]} size={[0.4, 2.4]} from={2} seed={i + 3} gravity={10} />)}
        <GreenSplash from={cuts} sec={film - beatAt(19, 2) + 0.02} />
        {hits.map((h, i) => i % 3 === 0 && <IceBurst key={`再${i}`} at={h.at} sec={film - beatAt(19, 2) + 0.02} dir={h.normal!} spread={0.6} count={22} speed={[14, 52]} size={[0.5, 2.8]} from={2} seed={i + 40} gravity={20} life={0.8} />)}
        <BoneSpikes from={[cx + 4, -46, cz - 108]} to={[cx - 34, -30, cz - 106]} progress={clamp01(sec / 0.5)} size={36} lean={54} count={4} spread={10} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
