// S12 血浪：血肉巨浪像一张嘴从它头顶合下来，浪上的眼睛、小嘴、牙、触手各干各的；它张开两条枝条手挡在前面。第 3 拍咬死，全黑里浮出它那两颗红心，右边那颗整颗碎掉，左边那颗跟着碎剩一半，和 S13 接上。
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { openArmsPose, strain } from '../../角色/姿势.ts';
import { Hearts } from '../../角色/红心.tsx';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { pointPath, Tentacle } from '../../血肉/触手.tsx';
import { FleshWave } from '../../血肉/血浪.tsx';
import { Hero } from '../主角.tsx';
import { heartBreak, heartFrom, stand, waveHit, waveLunge, waveMotion } from './镜头.ts';

const cut = beatAt(12);
/** 从浪头上探下来的触手：沿浪宽的位置、多长、多粗、哪一刻探到、冲着主角的哪一边 */
const feelers = [
  { x: -11, long: 38, thick: 1.9, aimed: waveLunge + 0.02, to: [-3.2, 0.6, 1.6] },
  { x: 9, long: 34, thick: 1.6, aimed: waveLunge + beatSec * 0.36, to: [3, 1.6, 3.4] },
  { x: -25, long: 44, thick: 2.4, aimed: waveLunge + beatSec * 0.6, to: [-8, 3, 4] },
  { x: 24, long: 42, thick: 2.1, aimed: waveLunge + beatSec * 0.18, to: [8, 2, 2.6] },
] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const { y, progress, bite } = waveMotion(film), pose = openArmsPose(film, smoothstep(-0.1, 0.5, sec)), cringe = hitPulse(film, waveLunge, 0.45, 0.28), brace = smoothstep(waveHit - 0.3, waveHit - 0.1, film);
    const at: V3 = [stand[0], stand[1] + y, -2];
    return (
      <>
        <Hero at={[stand[0], stand[1] - 0.25 * smoothstep(waveLunge - 0.28, waveLunge + 0.08, film), 0]} yaw={180} pose={{ ...pose, pitch: [pose.pitch![0] - 5 * cringe + 5 * brace, pose.pitch![1] - 4 * cringe + 5 * brace, pose.pitch![2] - 8 * cringe], hop: 0.08 * Math.sin(Math.PI * smoothstep(waveLunge - 0.28, waveLunge + 0.08, film)) }} />
        <FleshWave
          film={film} at={at} width={150} height={46} progress={progress} bite={bite} arms={5} crowd={1.5}
          bare={(t) => smoothstep(0, 0.3, film - cut - 0.1 - 0.5 * t)}
          watch={[0, -y, 3]} stare={(i) => smoothstep(-0.2, 0.06, film - cut - beatSec * [0.42, 1.18, 0.7, 1.42, 0.3, 0.95, 1.6, 0.55, 1.3][i % 9]!)}
          limbs={(on) => feelers.map(({ x, long, thick, aimed, to }, i) => {
            const root = on(x, -0.03, 1), target: V3 = [to[0], to[1] - y, to[2] + 2];
            return <Tentacle key={i} film={film} ink={20 + i} seed={i * 5 + 2} radius={[thick, thick * 0.26]} cell={0.9} path={pointPath(film, root, { length: long, cell: 0.9, target, open: aimed - beatSec * 0.9, aimed, out: [i % 2 ? 0.3 : -0.3, -0.62, -0.66], turns: 1.1, phase: i * 0.27 })} belly={[0, -1, 0.2]} />;
          })}
        />
      </>
    );
  },
  overlay: ({ clock: { film }, page }) => {
    if (film < heartFrom) return null;
    // 先是完整的两颗，一抽一抽地跳；右边那颗碎光，左边那颗跟着碎掉半边，剩下半颗一亮一暗
    const broken = film - heartBreak, fear = 2.5 * smoothstep(heartBreak - 0.25, heartBreak, film) * (broken < 0 ? 1 : 0), kick = hitPulse(film, heartBreak, 0.25, 0.1);
    return (
      <Hearts
        film={film} left={1} shatter={[clamp01((broken - 0.16) / 0.62), clamp01(broken / 0.62)]} blink={broken > 0.3 ? 0.6 : 0} hop={broken < 0 ? 1.2 : 0.4}
        at={[page.width / 2 + fear * strain(film, 3) + 6 * kick * strain(film, 6), page.height / 2 + 7 * kick]} pixel={13 * (1 + 0.18 * kick)} opacity={smoothstep(heartFrom, heartFrom + 0.07, film)}
      />
    );
  },
};
export default picture;
