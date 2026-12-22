// S20a 对撞：左边方块雪崩、右边血肉浪撞在一起，白和红的碎块冲上天。
// 红浪是一张嘴：上颚咬在雪崩头上，浪面的眼睛都盯着雪，触手一根接一根扑过去抓，抓着的地方立刻冻白；第 2 拍白浪往上一拱、往右压过去半步，红浪被顶得仰起来，触手碎成冰渣。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { NearSnow } from '../../冰雪/暴风雪.tsx';
import { IceBurst } from '../../冰雪/碎冰.tsx';
import { Avalanche, ClashPlume } from '../../冰雪/雪崩.tsx';
import { groundUnder } from '../../地点/脚下.ts';
import type { ShotPicture } from '../../手书/放映.tsx';
import { beatSec, hitPulse } from '../../手书/节拍.ts';
import { pointPath, slamPath, Tentacle } from '../../血肉/触手.tsx';
import { FleshWave } from '../../血肉/血浪.tsx';
import { fleshChips, fleshChipMaterial } from '../碎肉.ts';
import { clashX, crash, seamShift, shoveBeat } from './镜头.ts';

const floor = groundUnder('battle')(Math.round(clashX), 0);
/** 扑出去抓雪的触手：沿浪宽的位置（正 = 靠镜头这边）、多长、多粗、哪一刻抓到、抓雪崩的哪儿（浪的本地坐标，−y 是往雪那边）、怎么抓 */
const claws: readonly { x: number; long: number; thick: number; hit: number; to: V3; act: '砸' | '戳' }[] = [
  { x: 34, long: 52, thick: 3.4, hit: crash + beatSec * 0.22, to: [30, -74, 40], act: '砸' },
  { x: 14, long: 46, thick: 2.6, hit: crash + beatSec * 0.4, to: [16, -70, 30], act: '戳' },
  { x: 48, long: 44, thick: 2.8, hit: crash + beatSec * 0.58, to: [46, -72, 24], act: '戳' },
  { x: -8, long: 56, thick: 3.6, hit: crash + beatSec * 0.5, to: [-6, -78, 48], act: '砸' },
];

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => {
    const shift = seamShift(film), into = lerp(0.88, 1, easeOutCubic(clamp01(sec / 0.07))), pushed = smoothstep(shoveBeat - 0.05, shoveBeat + 0.12, film), kick = hitPulse(film, shoveBeat, 0.2);
    const bite = 0.2 * smoothstep(crash - 0.02, crash + 0.08, film) * (1 - pushed) + 0.12 * smoothstep(crash + 0.2, crash + 0.42, film) * (1 - pushed);
    return (
      <>
        <group position={[clashX - 4 + shift, 0, floor - 1]} scale={[1, 1, 1 + 0.12 * pushed + 0.05 * kick]}>
          <Avalanche at={[0, 0, 0]} heading={-15} progress={into} film={film} width={124} height={52} />
        </group>
        <FleshWave
          film={film} at={[clashX + 52 - 4 * into + shift, 2, floor - 4]} yaw={-68} width={128} height={70} progress={0.76 - 0.14 * pushed} bite={bite} crowd={1.25} seed={3} arms={4}
          watch={[0, -80, 34]} stare={(i) => smoothstep(-0.05, 0.02, film - crash - 0.05 - 0.07 * i)}
          limbs={(on) => claws.map(({ x, long, thick, hit, to, act }, i) => {
            const root = on(x, 0.02, 0.5), freeze = 1.15 * smoothstep(hit + 0.03, hit + 0.3, film);
            // 碎到六成以后放慢：再往后碎块缩得只剩描边，像一地噪点
            const broken = clamp01((film - shoveBeat - 0.03 * i) / 0.56), shatter = Math.min(broken, 0.6 + 0.3 * (broken - 0.6));
            const path = act === '砸'
              ? slamPath(film, root, { length: long, cell: 1.4, onto: [[to[0], to[1] + 16, to[2] + 6], to], lift: hit - 0.16, hit, phase: i * 0.3 })
              : pointPath(film, root, { length: long, cell: 1.4, target: to, open: hit - 0.4, aimed: hit, out: [0.1, -0.85, 0.5], turns: 1.1, phase: i * 0.3 });
            return <Tentacle key={i} film={film} ink={20 + i} seed={i * 4 + 3} radius={[thick, thick * 0.32]} cell={1.4} freeze={freeze} shatter={shatter} path={path} belly={[0, -0.3, -1]} />;
          })}
        />
        <ClashPlume at={[clashX - 4 + shift * 0.6, -6, floor + 40]} sec={sec - 0.03} height={58} lean={-0.5} />
        <ClashPlume at={[clashX + 6 + shift * 0.6, 4, floor + 40]} sec={sec - 0.03} height={50} lean={0.45} seed={9} palette={fleshChips} material={fleshChipMaterial()} id={7} />
        <ClashPlume at={[clashX + 10 + shift * 0.8, -10, floor + 36]} sec={film - shoveBeat} height={64} lean={0.7} seed={15} />
        <IceBurst at={[clashX + 8, -34, floor + 40]} sec={film - shoveBeat} dir={[0.7, -0.5, 0.5]} spread={0.8} count={170} speed={[18, 90]} size={[0.5, 3.4]} from={12} seed={31} />
        <NearSnow film={film} />
      </>
    );
  },
};
export default picture;
