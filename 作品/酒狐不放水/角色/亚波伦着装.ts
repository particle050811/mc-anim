// 盖好招式的骨骼加这一刻的脸 → <GirlYaBoLun holdWand /> 的属性：握点照招式挪，袍摆给抬起来的腿让开，胸前两条长带搭在裙子上，换嘴型、瞪大眼，杖交给蛛腿时挪过去。正片（她的演出.ts）和核对段都走这里。
import { blendLayers } from '@engine/anim/基岩动画.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { animSkeletonTable, GirlYaBoLunCreature, type GirlYaBoLunProps } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { hemYieldLeg } from '@库/角色/亚波伦/袍摆让腿.ts';
import { faceBones, herFaces, type HerFacePose } from './亚波伦表情.ts';
import { downIn, slideOf, type Bones } from './亚波伦骨架.ts';
import { handAttach } from './亚波伦持物.tsx';
import { faceAttach } from './亚波伦贴脸.tsx';
import { drapeBands } from './亚波伦长带.ts';

type Dressed = Required<Pick<GirlYaBoLunProps, 'pose' | 'sec' | 'act'>>;
const model = GirlYaBoLunCreature.definition.model as Parameters<typeof hemYieldLeg>[0];
const drape = drapeBands(model);
export const wearMoves = <P extends Dressed>(props: P, bones: Bones, face: HerFacePose = herFaces.calm) => {
  const table = blendLayers([{ skeleton: animSkeletonTable(props.sec, props.act) }, { skeleton: bones }], 'TLM'), hem = hemYieldLeg(model, table).bonePose, bands = drape({ ...table, ...hem }, downIn(bones));
  // bone25 是包里的面纱，这张贴图上本来全透明，只剩边上几道细线，不画
  const bonePose: Record<string, BonePose> = { ...bones, ...hem, ...bands, bone25: { scale: 0 }, ...faceBones(face) };
  return { ...props, gripOffset: slideOf(bones), bonePose, attach: { ...faceAttach(face), ...handAttach(bones, table) } };
};
