// S19a 扎满：巨山迎面扎满冰锥，冰从伤口往外爬，第 2 拍再往里进一截；山腰刺出一排骨刺，正朝泰坦那边捅。
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceHits, type IceHit } from '../../冰雪/冰锥.tsx';
import { GreenSplash, GreenTrickle } from '../../冰雪/绿血.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain, onMountain, snapToMountain } from '../../地点/巨山.ts';
import { joltAt } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { BoneSpikes } from '../../血肉/骨刺.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { slamPath, spasmPath, Tentacle } from '../../血肉/触手.tsx';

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
/** 溅完以后顺着山面往下淌的：每个伤口两道，歪着走 */
const trickles = wounds.filter(([angle]) => angle > 184 && angle < 250).flatMap(([angle, height], i) =>
  [-1.6, 2.2].map((aside, j) => Array.from({ length: 15 }, (_, n) => onMountain('battle', angle + aside + 1.1 * Math.sin(n * 0.55 + i * 2 + j), height - 1 - n * 1.35, 0.5))),
);
const snap = snapToMountain('battle');
const [cx, , cz] = battleMountain.crown;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const push = easeOutCubic(clamp01((film - beatAt(19, 2) + 0.02) / 0.08)), reel = joltAt(film, beatAt(19, 2) + 0.03, 0.24, 0.05);
    return (
      <>
        <FleshBody film={film} stage="battle" bristle={16 * push} />
        <FangCrown film={film} at={battleMountain.seat} yaw={-52 + 7 * reel} bow={-15 * reel} roll={5 * reel} gaze={[-10, -12 + 14 * reel]} flare={8 + 6 * push + 10 * reel} />
        <IceHits hits={hits} sec={sec + 0.05} push={push} frost={0.45 + 0.35 * easeOutCubic(sec / 0.5) + 0.2 * push} snap={snap} film={film} />
        {hits.map((h, i) => i % 2 === 0 && <IceBurst key={i} at={h.at} sec={sec + 0.04 - h.delay!} dir={h.normal!} spread={0.7} count={34} speed={[14, 60]} size={[0.4, 2.4]} from={2} seed={i + 3} gravity={10} />)}
        <Tentacle film={film} ink={20} seed={13} radius={[4.4, 1.1]} cell={1.4} path={spasmPath(film, onMountain('battle', 128, 122, -6), { length: 58, cell: 1.4, out: [-0.55, 0.5, 0.8], hit: beatAt(19) + 0.12, curl: 0.55, seed: 2 })} belly={[0.5, -0.4, -0.7]} />
        <Tentacle film={film} ink={21} seed={14} radius={[5, 1.2]} cell={1.4} path={slamPath(film, onMountain('battle', -72, 112, -6), { length: 72, cell: 1.4, onto: [onMountain('battle', -96, 104, 6), onMountain('battle', -118, 92, 7), onMountain('battle', -134, 80, 8)], lift: beatAt(19) + 0.3, hit: beatAt(19, 2) })} belly={[-0.3, 0.9, -0.3]} />
        <GreenSplash from={cuts} sec={film - beatAt(19, 2) + 0.05} speed={[26, 125]} size={[0.45, 1.8]} gravity={100} life={0.8} />
        <GreenTrickle paths={trickles} grow={easeOutCubic(clamp01((film - beatAt(19, 2) - 0.05) / 0.75))} />
        {hits.map((h, i) => i % 3 === 0 && <IceBurst key={`再${i}`} at={h.at} sec={film - beatAt(19, 2) + 0.04} dir={h.normal!} spread={0.6} count={22} speed={[14, 52]} size={[0.5, 2.8]} from={2} seed={i + 40} gravity={20} life={0.8} />)}
        <BoneSpikes from={[cx + 6, -54, cz - 98]} to={[cx - 28, -46, cz - 97]} progress={clamp01(sec / 0.42)} size={34} lean={56} count={4} spread={8} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
