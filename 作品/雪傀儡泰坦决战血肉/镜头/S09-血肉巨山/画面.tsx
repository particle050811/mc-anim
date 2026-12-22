// S09 血肉巨山：整座肉山就是原始血肉泰坦。四拍一段戏，每样东西各干各的：
// 山顶獠牙一颗颗依次张开，独眼打出一束光扫过全场，第 2 拍钉在米粒大的主角身上；左边最粗的触手高高扬起，第 3 拍砸在山坡上，震得山腰的孔洞喷孢子；
// 右边一根把一棵云杉连根拔起来举着晃；正面一根从洞里钻出来贴着山往上爬；右前山脚一根在空中卷着慢慢张开，第 4 拍尖对准主角，獠牙冠跟着吼。
import type { V3 } from '@engine/core/坐标.ts';
import { deg, smoothstep } from '@engine/core/数学.ts';
import { facePose } from '../../角色/姿势.ts';
import { mountainOn, onMountain } from '../../地点/巨山.ts';
import { wideKnoll } from '../../地点/舞台表.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, beatSec, hitPulse } from '../../手书/节拍.ts';
import { GazeBeam } from '../../血肉/目光.tsx';
import { UprootedSpruce } from '../../血肉/拔树.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { SporeVents, type Vent } from '../../血肉/喷孢.tsx';
import { crawlPath, grabHold, grabPath, pointPath, SlamChips, slamPath, Tentacle, whipPath, type GrabOptions } from '../../血肉/触手.tsx';
import { Hero } from '../主角.tsx';
import { gazeSpot } from './镜头.ts';

const { seat, crown } = mountainOn('wide');
const on = (angle: number, height: number, out = 0): V3 => onMountain('wide', angle, height, out);
const vent = (angle: number, height: number, size: number, late: number): Vent => {
  const a = (angle / 180) * Math.PI;
  return { at: on(angle, height, -0.6), out: [Math.cos(a), Math.sin(a), 0.42], size, late };
};
const vents: readonly Vent[] = [vent(-128, 62, 5, 0.03), vent(-112, 84, 4.4, 0.08), vent(-78, 74, 5.4, 0.14), vent(-98, 40, 4.4, 0.2), vent(-54, 58, 4.6, 0.26), vent(-90, 116, 3.2, 0.18)];
/** 眼珠的位置：冠前沿 */
const eye: V3 = [crown[0], crown[1] - 14, crown[2]];
const [cut, caught, slammed, roar] = [beatAt(9, 1), beatAt(9, 2), beatAt(9, 3), beatAt(9, 4)];
const slam = { length: 96, cell: 1.6, onto: [on(-153, 74, 3), on(-156, 52, 3), on(-159, 30, 3)], lift: caught, hit: slammed, again: [roar + beatSec * 0.5] };
const grab: GrabOptions = { length: 124, cell: 1.5, phase: 0.6, thick: 2, from: [80, 172, 18], to: [74, 162, 112], girth: 1.9, grip: cut + 0.3, lift: caught, shake: [slammed, roar], tilt: 24 };
/** 主角离镜头太近，触手真指着他就正对镜头、看不出在指：换成画面上同一个位置、山那么远的点 */
const pointed: V3 = [-26, 150, 6];
const crawlRoute: readonly V3[] = [on(-104, 26, -8), on(-101, 34, 2.4), on(-94, 46, 2.4), on(-84, 56, 2.4), on(-74, 68, 2.4), on(-68, 82, 2.4), on(-72, 97, 2.4), on(-82, 110, 2.4)];

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const spot = gazeSpot(film), flat = Math.hypot(spot[0] - eye[0], spot[1] - eye[1]);
    const gaze: [number, number] = [deg(Math.atan2(spot[0] - eye[0], eye[1] - spot[1])), 6 - deg(Math.atan2(eye[2] - spot[2], flat))];
    // 第 1 拍獠牙从左下角起一颗接一颗张开；第 4 拍一齐往外炸开再合住
    const bloom = (turn: number) => {
      const t = film - cut - 0.16 - (((240 - turn + 360) % 360) / 360) * beatSec * 0.9;
      return 17 * smoothstep(0, 0.07, t) + 12 * hitPulse(film, cut + 0.16 + (((240 - turn + 360) % 360) / 360) * beatSec * 0.9, 0.08);
    };
    const bite = smoothstep(roar - 0.2, roar - 0.07, film) * (1 - smoothstep(roar - 0.05, roar, film)), wide = smoothstep(roar - 0.05, roar + 0.02, film);
    const held = grabHold(film, grab);
    return (
      <>
        <FangCrown film={film} at={seat} bow={6 + 8 * wide} gaze={gaze} glow={1.7} pupil={1.3 - 0.85 * smoothstep(caught - 0.03, caught + 0.05, film)} open={1.02 + 0.13 * wide} flare={(turn) => bloom(turn) - 26 * bite + 20 * wide * (0.5 + 0.5 * Math.exp(-Math.max(0, film - roar) / 0.3))} />
        <Tentacle film={film} ink={20} seed={1} radius={[7.4, 1.7]} cell={1.6} path={slamPath(film, on(-149, 98, -6), slam)} belly={[-0.6, 0, -1]} />
        <SlamChips at={slam.onto[1]!} sec={film - slammed} size={4.2} count={70} />
        <Tentacle film={film} ink={21} seed={4} radius={[5.2, 1.2]} cell={1.5} path={grabPath(film, on(-24, 44, -5), grab)} belly={[0.3, 0, -1]} />
        <UprootedSpruce at={held.at} up={held.up} film={film} grip={4} high={20} scale={1.7} drops={[grab.grip + 0.1, slammed, roar]} />
        <Tentacle film={film} ink={22} seed={7} radius={[3.8, 1.1]} cell={1.4} path={crawlPath(film, { length: 74, cell: 1.4, route: crawlRoute, out: [0.05, -1, 0.3], start: cut, beats: 4, from: 0.4, to: 1, arch: 3.4 })} belly={[0, 1, -0.3]} />
        <Tentacle film={film} ink={23} seed={10} radius={[4.4, 0.9]} cell={1.4} path={pointPath(film, on(-50, 20, -4), { length: 96, cell: 1.4, target: pointed, open: cut + 0.2, aimed: roar, out: [0.42, -0.3, 0.88] })} belly={[-1, -0.3, 0]} />
        <Tentacle film={film} ink={24} seed={13} radius={[3, 0.6]} cell={1.3} path={whipPath(film, on(-172, 26, -4), { length: 46, cell: 1.3, lean: [-0.5, -0.1, 0], swing: [0.12, 0, 0], phase: 0.3, curl: 0.8 })} belly={[1, 0, 0]} />
        <SporeVents film={film} vents={vents} burst={slammed} />
        <GazeBeam film={film} from={eye} to={spot} width={13} motes={26} power={smoothstep(0.1, 0.25, sec) * (0.3 + 0.6 * (1 - smoothstep(caught + 0.1, caught + 0.45, film)) + 0.6 * hitPulse(film, caught, 0.16))} />
        <Hero at={wideKnoll} yaw={180} pose={facePose(film)} />
      </>
    );
  },
};
export default picture;
