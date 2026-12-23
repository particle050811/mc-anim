// 盖好招式的骨骼加这一刻的脸 → <GirlYaBoLun holdWand /> 的属性：握点照招式挪，袍摆给抬起来的腿让开，胸前两条长带不插进裙摆，换嘴型。正片（她的演出.ts）和核对段都走这里。
import { blendLayers } from '@engine/anim/基岩动画.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { animSkeletonTable, GirlYaBoLunCreature, type GirlYaBoLunProps } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { bindFrontBands } from '@库/角色/亚波伦/前襟让裙摆.ts';
import { hemYieldLeg } from '@库/角色/亚波伦/袍摆让腿.ts';
import { faceBones, herFaces, type HerFacePose } from './亚波伦表情.ts';
import { slideOf, type Bones } from './亚波伦骨架.ts';
import { mouthAttach } from './亚波伦嘴.tsx';

type Dressed = Required<Pick<GirlYaBoLunProps, 'pose' | 'sec' | 'act'>>;
const model = GirlYaBoLunCreature.definition.model as Parameters<typeof hemYieldLeg>[0];
const clearBands = bindFrontBands(model);
/** 长带最多再往前撩这么多度：人往后倒、腿甩在前面时带根已经在裙摆后面，怎么撩都让不开，由它飘在前面 */
const bandLimit = 34;
export const wearMoves = <P extends Dressed>(props: P, bones: Bones, face: HerFacePose = herFaces.calm) => {
  const table = blendLayers([{ skeleton: animSkeletonTable(props.sec, props.act) }, { skeleton: bones }], 'TLM'), hem = hemYieldLeg(model, table).bonePose, bands: Record<string, BonePose> = {};
  for (const [bone, { rot }] of Object.entries(clearBands({ ...table, ...hem }))) { const own = bones[bone]?.rot ?? [0, 0, 0]; bands[bone] = { rot: [Math.max(own[0]! - bandLimit, rot![0]!), own[1]!, own[2]!] }; }
  // bone25 是包里的面纱，这张贴图上本来全透明，只剩边上几道细线，不画
  const bonePose: Record<string, BonePose> = { ...bones, ...hem, ...bands, bone25: { scale: 0 }, ...faceBones(face) };
  return { ...props, gripOffset: slideOf(bones), bonePose, attach: mouthAttach(face.mouth) };
};
