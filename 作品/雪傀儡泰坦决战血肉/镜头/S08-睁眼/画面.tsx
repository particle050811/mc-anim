// S08 睁眼：背后一整面肉墙，第 3 拍睁开一只十几米高的眼睛。
import { smoothstep } from '@engine/core/数学.ts';
import { facePose } from '../../角色/姿势.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { FleshWall } from '../../血肉/肉墙.tsx';
import { Hero } from '../主角.tsx';
import { eyeOpen, wallEye } from './镜头.ts';

const picture: ShotPicture = {
  content: ({ clock: { film } }) => {
    const open = eyeOpen(film);
    return (
      <>
        <Hero at={[0, 0, 0]} yaw={180} pose={facePose(film)} />
        <FleshWall film={film} at={wallEye} eye={0.92} open={open} glow={2.4 - 1.4 * open} gaze={[0, -6]} pupil={1.5 - 0.8 * smoothstep(beatAt(8, 3), beatAt(8, 3) + 0.3, film)} />
      </>
    );
  },
};
export default picture;
