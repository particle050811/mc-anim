// S08 睁眼：背后一整面肉墙，第 2 拍裂一道缝往外喷光，第 3 拍睁开一只十几米高的眼睛，眼珠一落就盯住它。
import { smoothstep } from '@engine/core/数学.ts';
import { facePose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { FleshWall } from '../../血肉/肉墙.tsx';
import { LightBlades } from '../../血肉/裂光.tsx';
import { Hero } from '../主角.tsx';
import { crackLight, eyeOpen, wallEye } from './镜头.ts';

const wake = beatAt(8, 3), eyeSize = 0.92;

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    const open = eyeOpen(film), look = smoothstep(wake + 0.2, wake + 0.3, film);
    // 裂缝、睁眼那两下它被震得往后一仰
    const jolt = hitPulse(film, beatAt(8, 2), 0.12) + 1.5 * hitPulse(film, wake, 0.16), pose = facePose(film);
    return (
      <>
        <Hero at={[0, 0, 0]} yaw={180} pose={{ ...pose, pitch: [1 - 4 * jolt, 1 - 3 * jolt, -5 * jolt] }} />
        <FleshWall film={film} at={wallEye} eye={eyeSize} open={open} glow={open < 0.3 ? 2.4 : 1.15} gaze={[14 * (1 - look), 6 - 12 * look]} pupil={1.7 - 1.05 * look} />
        <LightBlades film={film} at={[wallEye[0], wallEye[1] - 4.4, wallEye[2] - 0.7 * eyeSize]} along={[6.4 * eyeSize, 0, 0]} out={[0, -1, 0]} power={crackLight(film)} length={7} count={30} spread={86} thick={0.5} seed={3} />
      </>
    );
  },
};
export default picture;
