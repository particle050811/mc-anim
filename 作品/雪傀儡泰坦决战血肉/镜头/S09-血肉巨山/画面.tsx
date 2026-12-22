// S09 血肉巨山：整座肉山就是原始血肉泰坦，山顶獠牙冠和独眼，山腰几根触手跟着甩；主角在画面下方只有米粒大。
import { facePose } from '../../角色/姿势.ts';
import { mountainOn, onMountain } from '../../地点/巨山.ts';
import { groundUnder } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Tentacle, whipPath } from '../../血肉/触手.tsx';
import { Hero } from '../主角.tsx';
import { heroAt } from './镜头.ts';

const { seat } = mountainOn('wide');
/** 触手：绕山的方位、离山脚多高、多长、早晚 */
const arms = [[-158, 34, 74, 0], [-18, 26, 66, 0.6], [-128, 62, 48, 0.6], [-52, 70, 52, 0.1]] as const;
const ground = groundUnder('wide');

const picture: ShotPicture = {
  content: ({ clock: { film } }) => (
    <>
      <FangCrown film={film} at={seat} bow={6} gaze={[0, -14]} glow={1.3} />
      {arms.map(([angle, height, long, phase], i) => {
        const root = onMountain('wide', angle, height, -6), side = Math.sign(root[0] - seat[0]);
        return <Tentacle key={i} film={film} ink={20 + i} seed={i} radius={[4.6, 1]} cell={1.6} path={whipPath(film, root, { length: long, cell: 1.6, lean: [side * 0.3, -0.15, 0], swing: [0.34, 0, 0], phase })} belly={[-side, 0, 0]} />;
      })}
      <Hero at={[heroAt[0], heroAt[1], ground(heroAt[0], heroAt[1])]} yaw={180} pose={facePose(film)} />
    </>
  ),
};
export default picture;
