// S08 睁眼：背后一整面肉墙，第 2 拍裂一道缝往外喷光，第 3 拍睁开一只十几米高的眼睛，左右找了一圈，第 4 拍缩成一条线盯住主角，上下牙一合。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { facePose, mixPose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatSec, hitPulse } from '../../手书/节拍.ts';
import { FleshWall } from '../../血肉/肉墙.tsx';
import { LightBlades } from '../../血肉/裂光.tsx';
import { Hero } from '../主角.tsx';
import { crackBeat, crackLight, eyeOpen, stareBeat, wakeBeat, wallEye } from './镜头.ts';

const eyeSize = 0.92;
/** 眼珠看哪：从一处转到另一处，转着找。时刻、左右、上下 */
const looks = [[wakeBeat, 10, 7], [wakeBeat + beatSec * 0.34, -30, 3], [wakeBeat + beatSec * 0.68, 29, -1], [stareBeat, 0, -8]] as const;
const gazeAt = (film: number): [number, number] => {
  let yaw = looks[0][1] as number, pitch = looks[0][2] as number;
  for (const [at, y, p] of looks.slice(1)) {
    const k = smoothstep(at - 0.2, at + 0.08, film);
    yaw = lerp(yaw, y, k);
    pitch = lerp(pitch, p, k);
  }
  return [yaw, pitch];
};

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    const open = eyeOpen(film), stare = smoothstep(stareBeat - 0.2, stareBeat + 0.14, film);
    // 裂缝那下它一缩脖子；睁眼时被光顶得往后一仰，抬起枝条手挡着；被盯住就僵住不动了
    const jolt = 0.8 * hitPulse(film, crackBeat, 0.35, 0.18) + 1.3 * hitPulse(film, wakeBeat + 0.06, 0.4, 0.18), shield = smoothstep(wakeBeat - 0.1, wakeBeat + 0.3, film);
    const pose = mixPose(facePose(film, { amount: 1 - 0.8 * shield }), { roll: [1.5, 1, -2], pitch: [-3, -4, -7], left: { raise: 26, swing: 52 }, right: { raise: 8, swing: 40 } }, shield);
    return (
      <>
        <Hero at={[0, -0.22 * shield, 0]} yaw={180} pose={{ ...pose, pitch: [pose.pitch![0] - 4 * jolt, pose.pitch![1] - 3 * jolt, pose.pitch![2] - 5 * jolt] }} />
        <FleshWall film={film} at={wallEye} eye={eyeSize} open={open} glow={lerp(2.4, 1.15, smoothstep(wakeBeat - 0.1, wakeBeat + 0.2, film)) + 0.5 * hitPulse(film, stareBeat, 0.4, 0.2)} gaze={gazeAt(film)} pupil={lerp(1.6, 0.34, stare)} snarl={smoothstep(crackBeat - 0.16, crackBeat + 0.2, film) * (1 - smoothstep(wakeBeat - 0.05, wakeBeat + 0.25, film))} />
        <LightBlades film={film} at={[wallEye[0], wallEye[1] - 4.2, wallEye[2] - 0.6 * eyeSize]} along={[6 * eyeSize, 0, 0]} out={[0, -1, 0]} power={crackLight(film)} length={7.4} count={20} spread={88} thick={0.8} seed={3} />
      </>
    );
  },
};
export default picture;
