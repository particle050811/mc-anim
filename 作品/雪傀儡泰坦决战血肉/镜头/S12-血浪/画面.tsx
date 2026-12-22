// S12 血浪：几十米高的血肉巨浪悬在它头顶合拢，它张开两条枝条手；第 3 拍砸下，全黑里红心碎成半颗。
import { linearstep, smoothstep } from '@engine/core/数学.ts';
import { openArmsPose } from '../../角色/姿势.ts';
import { Hearts } from '../../角色/红心.tsx';
import type { ShotPicture } from '../../手书/放映.tsx';
import { FleshWave } from '../../血肉/血浪.tsx';
import { Hero } from '../主角.tsx';
import { waveHit } from './镜头.ts';

const picture: ShotPicture = {
  content: ({ clock: { film, sec } }) => (
    <>
      <Hero at={[0, 0, 0]} yaw={180} pose={openArmsPose(film, smoothstep(0, 0.3, sec))} />
      <FleshWave film={film} at={[0, 58, -2]} width={150} height={44} progress={0.5 + 0.4 * linearstep(0, waveHit - (film - sec), sec) + 0.1 * smoothstep(waveHit - 0.12, waveHit, film)} />
    </>
  ),
  overlay: ({ clock: { film }, page }) => {
    const t = film - waveHit - 0.2;
    return t < 0 ? null : <Hearts film={film} hearts={[{ fill: 'half', shatter: Math.min(1, t / 0.75) }]} at={[page.width / 2, page.height / 2]} pixel={9} opacity={Math.min(1, t / 0.08)} />;
  },
};
export default picture;
