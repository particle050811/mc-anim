// S10 仰视：右下角它的背影，头边两颗红心，左上是山顶那只眼睛。
// 它先平视着，切进来才慢慢仰起头；眼睛先望着别处，第 2 拍一跳盯住它；第 3 拍那颗头往下一探，獠牙从缓缓外张猛地撑开，它退半步、把两条枝条手攥到胸前；第 4 拍它往前一顶，站住了。
import { easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { facePose, mixPose, type GolemPose } from '../../角色/姿势.ts';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { mountainOn } from '../../地点/巨山.ts';
import { sway } from '../../手书/摆动.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatAt, hitPulse } from '../../手书/节拍.ts';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { Spores } from '../../生物/孢子.tsx';
import { Hero } from '../主角.tsx';
import { heroAt, loomBeat, meetBeat, standBeat } from './镜头.ts';

const { seat } = mountainOn('lookup');
/** 冠朝镜头这边 */
const yaw = (Math.atan2(seat[0], seat[1]) * -180) / Math.PI;
/** 攥紧：两条枝条手收到身前往上举着，像要挡 */
const clench: GolemPose = { roll: [-2, -3, -4], pitch: [-7, -8, -30], headYaw: 22, left: { raise: 34, swing: 34 }, right: { raise: 30, swing: 30 } };
/** 顶回来：身子往前压，手还举着 */
const defy: GolemPose = { roll: [2, 2, 2], pitch: [7, 6, -40], headYaw: 22, squash: 0.02, left: { raise: 22, swing: 14 }, right: { raise: 18, swing: 12 } };

const picture: ShotPicture = {
  content: ({ clock: { film, sec }, frame }) => {
    const met = smoothstep(meetBeat - 0.07, meetBeat, film), loom = smoothstep(loomBeat - 0.1, loomBeat, film), hit = hitPulse(film, loomBeat, 0.16), stood = smoothstep(standBeat - 0.12, standBeat, film);
    const beat = sway(film, { flip: true, delay: 0.03 }), raised = easeOutCubic((film - beatAt(10) - 0.15) / 0.42);
    const calm = facePose(film, { amount: 0.6 }), looking: GolemPose = { ...calm, pitch: [lerp(1, -3, raised), lerp(1, -5, raised), lerp(6, -25, raised)], headYaw: lerp(-4, 20, raised) };
    const pose = mixPose(mixPose(looking, clench, loom), defy, stood), shiver = 1.4 * loom * (1 - stood) * Math.sin(film * 52);
    // 退半步：抬脚往后跳一小下，落地那一刻正好是拍点；第 4 拍再往前迈回来
    const back = 0.34 * smoothstep(loomBeat - 0.16, loomBeat, film) - 0.44 * smoothstep(standBeat - 0.16, standBeat, film);
    const step = Math.sin(Math.PI * smoothstep(loomBeat - 0.16, loomBeat, film)) + Math.sin(Math.PI * smoothstep(standBeat - 0.16, standBeat, film));
    return (
      <>
        <Hero at={[heroAt[0], heroAt[1] - back, 0]} yaw={172} pose={{ ...pose, roll: [pose.roll![0], pose.roll![1], pose.roll![2] + shiver], hop: 0.13 * step, squash: (pose.squash ?? 0) - 0.07 * hit - 0.05 * hitPulse(film, standBeat, 0.12) }} />
        <FleshBody film={film} stage="lookup" watch={[heroAt[0], heroAt[1], 1.8]} />
        <FangCrown
          film={film} at={seat} yaw={yaw} bow={14 + 7 * met + 12 * loom + 2 * beat} roll={lerp(-6, 0, met) + 2.4 * beat}
          gaze={[lerp(-34, 15, met), lerp(8, -20, met) + 4 * loom]} glow={1.5 + 0.6 * hit} pupil={lerp(1.5, 1.05, met) - 0.7 * loom} open={lerp(0.78, 1, met) + 0.15 * loom}
          flare={3 + 10 * smoothstep(meetBeat, loomBeat - 0.12, film) - 9 * smoothstep(loomBeat - 0.14, loomBeat - 0.05, film) * (1 - loom) + 14 * loom + 14 * hit}
        />
        <Spores film={film} cam={frame.cam} center={[-1.1, 1.5, 2]} size={[9, 8, 6]} count={sec < 0 ? 0 : 150} snow={0.45} seed={4} />
      </>
    );
  },
  overlay: ({ clock: { film }, frame, page }) => {
    const { at, scale } = heartSpot(frame.cam, [heroAt[0] - 0.42, 0, 2.28], page), scared = hitPulse(film, loomBeat, 0.3);
    return <Hearts film={film} hearts={[{ fill: 'full' }, { fill: 'full' }]} at={[at[0] + 5 * scared * Math.sin(film * 70), at[1] - 12 * scared]} pixel={(scale * 0.25) / 9} tilt={-8} hop={2.6} />;
  },
};
export default picture;
