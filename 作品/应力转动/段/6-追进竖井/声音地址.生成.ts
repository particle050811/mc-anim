// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.chain.hit.1";
import sound1 from "asset:音效/block.chain.hit.2";
import sound2 from "asset:音效/block.chain.hit.3";
import sound3 from "asset:音效/block.chain.hit.4";
import sound4 from "asset:音效/block.grindstone.use.1";
import sound5 from "asset:音效/block.grindstone.use.2";
import sound6 from "asset:音效/block.metal.hit.1";
import sound7 from "asset:音效/block.metal.hit.2";
import sound8 from "asset:音效/block.metal.hit.3";
import sound9 from "asset:音效/block.metal.hit.4";
import sound10 from "asset:音效/block.stone.step.1";
import sound11 from "asset:音效/block.stone.step.2";
import sound12 from "asset:音效/block.stone.step.3";
import sound13 from "asset:音效/block.stone.step.4";
import sound14 from "asset:音效/block.stone.step.5";
import sound15 from "asset:音效/block.stone.step.6";
import sound16 from "asset:音效/block.wood.hit.1";
import sound17 from "asset:音效/block.wood.hit.2";
import sound18 from "asset:音效/block.wood.step.1";
import sound19 from "asset:音效/create.cogs";
import sound20 from "asset:音效/create.fwoomp";
import sound21 from "asset:音效/efn.whoosh_heavy_1";
import sound22 from "asset:音效/efn.whoosh_heavy_2";
import sound23 from "asset:音效/efn.whoosh_light_1";
import sound24 from "asset:音效/efn.whoosh_light_2";
import sound25 from "asset:音效/epicfight.sfx.entity_move";
import sound26 from "asset:音效/item.armor.equip_iron.1";
import sound27 from "asset:音效/item.armor.equip_iron.2";
import sound28 from "asset:音效/item.armor.equip_iron.3";
import sound29 from "asset:音效/item.armor.equip_iron.4";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.chain.hit.1": sound0,
    "音效/block.chain.hit.2": sound1,
    "音效/block.chain.hit.3": sound2,
    "音效/block.chain.hit.4": sound3,
    "音效/block.grindstone.use.1": sound4,
    "音效/block.grindstone.use.2": sound5,
    "音效/block.metal.hit.1": sound6,
    "音效/block.metal.hit.2": sound7,
    "音效/block.metal.hit.3": sound8,
    "音效/block.metal.hit.4": sound9,
    "音效/block.stone.step.1": sound10,
    "音效/block.stone.step.2": sound11,
    "音效/block.stone.step.3": sound12,
    "音效/block.stone.step.4": sound13,
    "音效/block.stone.step.5": sound14,
    "音效/block.stone.step.6": sound15,
    "音效/block.wood.hit.1": sound16,
    "音效/block.wood.hit.2": sound17,
    "音效/block.wood.step.1": sound18,
    "音效/create.cogs": sound19,
    "音效/create.fwoomp": sound20,
    "音效/efn.whoosh_heavy_1": sound21,
    "音效/efn.whoosh_heavy_2": sound22,
    "音效/efn.whoosh_light_1": sound23,
    "音效/efn.whoosh_light_2": sound24,
    "音效/epicfight.sfx.entity_move": sound25,
    "音效/item.armor.equip_iron.1": sound26,
    "音效/item.armor.equip_iron.2": sound27,
    "音效/item.armor.equip_iron.3": sound28,
    "音效/item.armor.equip_iron.4": sound29,
  },
  表: soundTable,
};
export default soundUrl;
