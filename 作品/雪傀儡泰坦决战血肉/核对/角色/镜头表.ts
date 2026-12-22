// 核对-角色 的视图：直接用全片镜头的机位、布光和时刻，只把地形换成 布景.tsx 里搭的替身。段内时间依次放各镜的一截，换算回全片秒，摆动和拍点跟成片一样。
import s01 from '../../镜头/S01-净雪/镜头.ts';
import s05 from '../../镜头/S05-肉畜/镜头.ts';
import s11, { eyeCut } from '../../镜头/S11-一颗雪球/镜头.ts';
import s12, { waveHit } from '../../镜头/S12-血浪/镜头.ts';
import s13 from '../../镜头/S13-裂缝/镜头.ts';
import s14 from '../../镜头/S14-双果/镜头.ts';
import s15 from '../../镜头/S15-吃下/镜头.ts';
import s16 from '../../镜头/S16-亮眼/镜头.ts';
import s17 from '../../镜头/S17-泰坦/镜头.ts';
import s18a from '../../镜头/S18a-对峙/镜头.ts';
import s18b from '../../镜头/S18b-环冰/镜头.ts';
import s19b from '../../镜头/S19b-缠臂/镜头.ts';
import s20b from '../../镜头/S20b-光束/镜头.ts';
import s22b from '../../镜头/S22b-炸断/镜头.ts';
import s23a from '../../镜头/S23a-独臂/镜头.ts';
import s23b from '../../镜头/S23b-抱住/镜头.ts';
import s25 from '../../镜头/S25-雪山/镜头.ts';
import type { Shot } from '../../手书/镜头.ts';

type Cut = { shot: Shot; /** 只放到全片第几秒，不给放完 */ until?: number };
const cuts: readonly Cut[] = [{ shot: s01 }, { shot: s05 }, { shot: s11, until: eyeCut }, { shot: s12, until: waveHit }, { shot: s13 }, { shot: s14 }, { shot: s15 }, { shot: s16 }, { shot: s17 }, { shot: s18a }, { shot: s18b }, { shot: s19b }, { shot: s20b }, { shot: s22b }, { shot: s23a }, { shot: s23b }, { shot: s25, until: s25.start + 3.4 }];

export const checkShots: readonly Shot[] = cuts.map(({ shot }) => ({ ...shot, terrain: null }));
/** 每一截在段里从第几秒开始 */
export const cutStarts = cuts.reduce<number[]>((list, { shot, until }) => [...list, list[list.length - 1]! + (until ?? shot.end) - shot.start], [0]);
export const reelEnd = cutStarts[cuts.length]!;

/** 段内秒 → 全片秒 */
export const filmAt = (sec: number) => {
  let i = cuts.length - 1;
  while (i > 0 && sec < cutStarts[i]! - 1 / 120) i--;
  return cuts[i]!.shot.start + sec - cutStarts[i]!;
};
