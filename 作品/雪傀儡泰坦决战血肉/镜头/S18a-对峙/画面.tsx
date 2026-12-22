// S18a 对峙：左边泰坦的背影，右边整座血肉巨山，中间暴雪和飞起的碎块。泰坦沉着肩，一路把右手举过头顶；地上的大冰块跟着掀起来。
// 巨山五根触手五件事：最大那根抡下来抽向泰坦（第 2 拍到），右边一根连根拔起云杉举着晃，一根卷着松开指住它，一根贴着山面往下爬，一根被掀起来的冰砸中、绷直再蜷起来。
import type { V3 } from '@engine/core/坐标.ts';
import { fromTitan, slamTo, titanChain, titanIdle, titanRaise, type Stand, type TitanPose } from '../../角色/姿势.ts';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { NearSnow, Spindrift } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { battleMountain, onMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../演出/放映.tsx';
import { beatAt } from '../../演出/节拍.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { UprootedSpruce } from '../../血肉/拔树.tsx';
import { crawlPath, grabHold, grabPath, pointPath, slamPath, spasmPath, Tentacle, type GrabOptions } from '../../血肉/触手.tsx';
import { armAt } from '../S17-泰坦/四拍.ts';
import { allLit, eyeBeat } from '../主角.tsx';

const stand: Stand = { at: [0, 0, 0], yaw: 72 };
const [start, beat] = [beatAt(18), beatAt(18, 2)];
const { base: [bx], seat } = battleMountain;
const on = (angle: number, height: number, out = 0) => onMountain('battle', angle, height, out);

/** 泰坦：切进来就沉着肩、两手压在地面，右手一路举上天，到顶以后身子还在往后仰、手指慢慢攥起来 */
const act = (film: number): TitanPose => {
  const idle = titanIdle(film, stand, { amount: 0.4 }), up = titanRaise(film, stand, 'right');
  const sink: TitanPose = {
    ...idle,
    pitch: [8, 11, 10],
    squash: -0.09,
    left: armAt({ stand, hand: [17, -14, 9], elbow: [1, 0.4, 0.3], point: [0.2, -0.7, -0.7], palm: [-0.5, 0.2, -0.8], spread: 0.8, curl: 0.5 }),
    right: armAt({ stand, hand: [-19, -6, 7], elbow: [-1, 0.5, 0.3], point: [-0.3, -0.4, -0.9], palm: [0.6, -0.7, 0], spread: 0.6, curl: 0.6 }),
  };
  const rise: TitanPose = { ...up, squash: 0.06, tilt: [-6, 0], pitch: [-2, -4, -13], left: armAt({ stand, hand: [22, 3, 13], elbow: [1, 0.6, 0.1], point: [0.5, 0.1, -0.85], palm: [-0.5, -0.7, 0], spread: 1, curl: 0.3 }) };
  const reared: TitanPose = { ...rise, tilt: [-10, -2], pitch: [-3, -6, -17], right: { ...rise.right!, hand: fromTitan(stand, [-11, -1, 51.5]), curl: 0.55 } };
  return titanChain(film, stand, sink, [
    { at: beat + 0.03, pose: rise, windup: 0.5, over: 0.12 },
    { at: beatAt(18, 3) + 0.1, pose: reared, windup: 0.62, back: 0, over: 0 },
  ]);
};

/** 抽向泰坦：根在左边的山肩上，梢头停在它头前面半空 */
const strike = { length: 118, cell: 1.8, onto: [[70, 16, 74], [44, 6, 58], [22, -2, 46]] as V3[], lift: start + 0.26, hit: beat };
/** 右边山脚的一棵云杉 */
const tree: GrabOptions = { length: 104, cell: 1.8, thick: 3.4, from: on(-70, 6, 12), to: [bx + 74, -66, 104], girth: 2.6, grip: start + 0.2, lift: beat, shake: [beatAt(18, 2.6)], tilt: 34 };
/** 从肋骨底下钻出来往泰坦那边爬，不挡胸口 */
const crawl = { length: 60, cell: 1.8, route: [on(-138, 64, -9), on(-138, 57, 3), on(-141, 44, 3.4), on(-147, 30, 3.4), on(-154, 16, 3.4), on(-160, 5, 3.4)], out: [-0.86, -0.5, 0.1] as V3, start, beats: 2, from: 0.34, to: 1, arch: 5 };

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const lash = slamTo(film, beat, 0.4, 0.14), erupt = film - beat + 0.03;
    return (
      <>
        <SnowTitan at={stand.at} yaw={stand.yaw} pose={act(film)} glow={allLit(eyeBeat(film))} />
        <FleshBody film={film} stage="battle" watch={[0, 0, 40]} />
        <FangCrown film={film} at={seat} yaw={-52} bow={14 + 8 * lash} gaze={[-10, -20]} glow={1.4} flare={16 * lash} />
        <Tentacle film={film} ink={20} seed={3} radius={[7.6, 1.6]} cell={1.8} path={slamPath(film, on(168, 86, -7), strike)} belly={[-0.6, 0, -1]} shadow={false} />
        <Tentacle film={film} ink={21} seed={4} radius={[6, 1.7]} cell={1.8} path={grabPath(film, on(-52, 62, -7), tree)} belly={[0.4, -0.6, -1]} />
        <UprootedSpruce {...grabHold(film, tree)} film={film} grip={4} high={18} scale={2.3} drops={[tree.lift, ...tree.shake!]} />
        <Tentacle film={film} ink={22} seed={5} radius={[5, 1.2]} cell={1.8} path={pointPath(film, on(112, 124, -6), { length: 84, cell: 1.8, target: [0, 0, 44], open: start, aimed: beat + 0.05, turns: 1.2, out: [-0.45, 0.5, 0.9] })} belly={[-1, 0, -0.4]} />
        <Tentacle film={film} ink={23} seed={6} radius={[4.6, 1.2]} cell={1.8} path={crawlPath(film, crawl)} belly={[0.86, 0.5, 0]} />
        <Tentacle film={film} ink={24} seed={7} radius={[4.8, 1.2]} cell={1.8} path={spasmPath(film, on(-66, 118, -6), { length: 66, cell: 1.8, out: [0.5, -0.75, 0.75], hit: beat + 0.1, curl: 0.5, seed: 4 })} belly={[-0.4, 0.6, -0.6]} />
        <IceBurst at={[bx * 0.36, 4, 6]} sec={0.3 + sec * 0.45} dir={[-0.2, 0, 1]} spread={0.7} count={90} speed={[22, 95]} size={[0.9, 7]} from={16} gravity={5} seed={21} />
        <IceBurst at={[34, -12, 0]} sec={erupt} dir={[0.3, 0, 1]} spread={0.5} count={26} speed={[90, 260]} size={[4.5, 14]} from={18} gravity={40} drag={2.4} seed={33} reach={8} />
        <IceBurst at={[34, -10, 0]} sec={erupt} dir={[0.25, 0, 1]} spread={0.65} count={110} speed={[50, 290]} size={[1, 5]} from={18} gravity={40} drag={2.4} seed={34} />
        <Spindrift at={[40, -6, 0]} film={film} span={75} height={34} size={0.3} swirl={9} count={1300} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
