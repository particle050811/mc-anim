// 碎肉块的料：冰雪那边的碎块、浪花组件换上这套，飞的就是血肉。
import type * as THREE from 'three';
import { png } from '@engine/model/贴图.ts';
import { makeBlockMaterial, tileStrip } from '../冰雪/材质.ts';

import malignant from 'asset:贴图/血肉方块/malignant_flesh';
import porous from 'asset:贴图/血肉方块/porous_primal_flesh';
import primal from 'asset:贴图/血肉方块/primal_flesh';

const sources = [malignant, primal, porous];
/** 第几格贴图；0 号留空，和冰雪的编号从 1 起一致 */
export const fleshChips = sources.map((_, i) => i + 1);
let material: THREE.Material | null = null;
export const fleshChipMaterial = () => (material ??= makeBlockMaterial(tileStrip(sources.map(png)), sources.length, 'plain'));
