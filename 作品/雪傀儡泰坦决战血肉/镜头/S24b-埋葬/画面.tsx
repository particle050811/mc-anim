// S24b 埋葬：还是 S23b 那个抱姿，贴到脸跟前。獠牙冠最后抽一下就不动了，泰坦把头靠上去；雪从头顶压下来，最后一条缝里还看得见南瓜眼里一点暖光，然后合上。
import { smoothstep } from '@engine/core/数学.ts';
import { joltAt, slamTo, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { SnowSeal } from '../../冰雪/天塌.tsx';
import { battleMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { spot } from '../主角.tsx';
import { crownYaw, stand, titanAt } from '../S23b-抱住/动作.ts';
import { sealAt, sealToward } from './镜头.ts';

const { seat } = battleMountain;
const picture: ShotPicture = {
  content: ({ clock: { film, sec, k } }) => {
    // 前四成时间雪只往下探一点，脸看得清；然后越压越快，第 4 拍合死
    const shut = 0.14 + 0.2 * smoothstep(0.05, 0.3, sec) + 0.72 * smoothstep(beatAt(24, 4) - 0.36, beatAt(24, 4) + 0.02, film) ** 1.5;
    // 冠最后抽一下；泰坦跟着把头靠过去，不再使劲
    const twitch = joltAt(film, beatAt(24, 3.5), 0.1, 0.06), rest = slamTo(film, beatAt(24, 3.5) + 0.12, 0.2, 0.1);
    const pose = titanAt(film), [hips, chest, head] = pose.pitch ?? [0, 0, 0];
    const leaning: TitanPose = { ...pose, headYaw: (pose.headYaw ?? 0) + 4 * rest - 3 * twitch, pitch: [hips, chest, head - 4 * rest] };
    const ember = (1.2 - 0.35 * k) * (1 - 0.3 * twitch);
    return (
      <>
        <FangCrown film={film} at={seat} yaw={crownYaw + 5 * twitch} bow={-4 * twitch} roll={3 * twitch} split={0.45} ruin={1} ruinSide={1} open={0.8 - 0.55 * rest} fangsLost={14} frost={1} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.3 - 0.2 * rest} />
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={leaning} damage={{ broken: true, chest: 0.5 }} cracked={1.5} glow={{ left: spot(ember, '#ffb057'), right: spot(ember, '#ffb057'), mouth: spot(0.25, '#ff9a48'), crack: spot(0.12, '#ff9a48') }} />
        <SnowSeal at={sealAt} toward={sealToward} close={shut} film={film} gap={23} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
