// S16 亮眼：黑里两只眼、一张嘴先后亮起来，退远才看出是一座楼那么高的泰坦。
import type { ShotPicture } from '../../手书/放映.tsx';
import { titanIdle, type Stand } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { spot } from '../主角.tsx';
import { eyeGlow } from './镜头.ts';

const stand: Stand = { at: [0, 0, 0], yaw: 0 };

const picture: ShotPicture = {
  content: ({ clock }) => {
    const g = eyeGlow(clock.film);
    // 画面左边那只先亮：迎面看是它的右眼
    return <SnowTitan at={stand.at} yaw={stand.yaw} pose={titanIdle(clock.film, stand, { amount: 0.4 })} glow={{ right: spot(g.left), left: spot(g.right), mouth: spot(g.mouth * 0.8) }} />;
  },
};
export default picture;
