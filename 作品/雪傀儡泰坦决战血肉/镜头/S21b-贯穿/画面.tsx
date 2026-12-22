// S21b 贯穿：冰枪从獠牙冠头顶扎进去、从眼睛正中劈开，品红的光从裂口一股股喷；第 4 拍枪尖从山腰戳出来，裂纹沿山体爬开，獠牙一颗颗松掉。触手绷直了一下，接着各抽各的，蜷成一团。
import { clamp01, easeOutCubic, lerp, rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceHits, type IceHit } from '../../冰雪/冰锥.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { IceCracks, IceLance } from '../../冰雪/雪阵.tsx';
import { battleMountain, onMountain, snapToMountain } from '../../地点/巨山.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshBody } from '../../血肉/肉身.tsx';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { LightBlades } from '../../血肉/裂光.tsx';
import { SlamChips, spasmPath, Tentacle } from '../../血肉/触手.tsx';
import { cleft, driveAt, driven, exitAt, exitHigh, exitTurn, gush, headAt, hitAt, lanceDir, pointOn, shaftScale, shaftTip, spearDir, spearTip, wayOn } from './动作.ts';

const { seat } = battleMountain;
const snap = snapToMountain('battle');
const outward: V3 = [Math.cos(rad(exitTurn)), Math.sin(rad(exitTurn)), 0.25];
/** 洞口一圈炸出来的冰刺：方位、离山脚多高、大小、比枪尖晚几秒 */
const seamLong = 22;
const wounds = ([[-158, 134, 1.7, 0], [-160, 145, 1.4, 0.03], [178, 141, 1.5, 0.02]] as const).map(([turn, high, scale, delay]): IceHit => ({ at: onMountain('battle', turn, high), dir: spearDir, normal: [Math.cos(rad(turn)), Math.sin(rad(turn)), 0.25], shape: 0, scale, delay }));
/** 枪在里头往下走，外面的皮先裂开：从脖子底下一路裂到洞口 */
const seamAt = (a: number, d: number) => onMountain('battle', lerp(-136, exitTurn + 4, d / seamLong) + a * 14, lerp(154, exitHigh, d / seamLong), 0.3);
/** 从洞口往四面爬；爬到脖子上沿就折下来，不然全挤在同一个高度，成了一条横线 */
const crackAt = (a: number, d: number) => {
  const high = exitHigh + Math.sin(a) * d;
  return onMountain('battle', exitTurn + Math.cos(a) * d * 2.4, Math.max(4, high > 149 ? 149 - 0.6 * (high - 149) : high), 0.3);
};

/** 触手：绕山的方位、离山脚多高、多长、多粗、往外抬多少、卷几圈、根上几成不卷、抽法的种子（2、5、8 往下卷，3、4、7 往上卷） */
const arms = [[146, 143, 56, 4.2, 0.75, 1.3, 0.25, 5], [-34, 144, 54, 4.4, 0.5, 1.3, 0.25, 4], [-58, 122, 46, 3.8, 0.35, 1.3, 0.1, 2], [104, 150, 76, 4, 2.4, 1.2, 0.45, 7]] as const;

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const head = headAt(film), light = gush(film), drive = driven(film);
    return (
      <>
        <FleshBody film={film} stage="battle" pulse={1 - 0.45 * drive} ribs={0.7 * light} bristle={18 * light} />
        <FangCrown film={film} at={seat} {...head} split={cleft(film)} open={1.12} pupil={0.45} gaze={[-3, 4]} glow={1 + 0.5 * light} flare={(turn) => 16 + 12 * light + 6 * Math.sin(turn * 0.11 + film * 9)} slack={(_, seed) => film - driveAt - 0.06 - 0.62 * seed} />
        <IceLance tip={shaftTip(film)} dir={lanceDir} scale={shaftScale} glow={0.2} />
        {drive > 0 && <IceLance tip={spearTip(film)} dir={spearDir} scale={0.4} glow={0.2} id={16} />}
        <LightBlades film={film} at={pointOn(head, [0, -8, 15.5])} along={wayOn(head, [0, 0, 1]).map((x) => x * 9) as V3} out={wayOn(head, [0, -1, 0])} power={0.18 + light} length={30} count={24} spread={80} thick={0.8} />
        <IceHits hits={wounds} sec={film - driveAt} frost={clamp01((film - driveAt) / 0.3)} frostReach={4.5} unit={1} snap={snap} film={film} id={18} bare />
        <IceCracks place={seamAt} grow={clamp01((film - hitAt - 0.14) / (driveAt - hitAt - 0.16)) ** 1.6} reach={seamLong * 1.02} unit={1} count={3} span={[-0.5, 0.5]} glow={0.7} seed={4} id={15} />
        <IceCracks place={crackAt} grow={easeOutCubic(clamp01((film - driveAt) / 0.5))} reach={46} unit={0.8} count={13} glow={0.5} />
        <IceBurst at={pointOn(head, [0, 0, 31])} sec={sec - 0.03} dir={[0.2, -0.4, 1]} spread={0.7} count={80} speed={[24, 90]} size={[0.6, 3.2]} from={7} life={0.8} />
        <IceBurst at={exitAt} sec={film - driveAt} dir={[outward[0], outward[1], 0.3]} spread={0.6} count={70} speed={[40, 130]} size={[0.6, 2.8]} from={6} life={0.55} seed={8} />
        <SlamChips at={exitAt} sec={film - driveAt} size={4.4} count={44} seed={3} />
        {arms.map(([angle, height, long, thick, up, turns, hold, seed], i) => (
          <Tentacle key={i} film={film} ink={20 + i} seed={seed} radius={[thick, thick * 0.22]} cell={1.5} path={spasmPath(film, onMountain('battle', angle, height, -4), { length: long, cell: 1.5, out: [Math.cos(rad(angle)), Math.sin(rad(angle)), up], hit: hitAt + 0.04, curl: 0.85 + 0.12 * i, turns, hold, seed })} belly={[Math.cos(rad(angle)), Math.sin(rad(angle)), 0]} />
        ))}
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
