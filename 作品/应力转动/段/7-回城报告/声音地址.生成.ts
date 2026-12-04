// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/7-刘心忠-速报城主";
import sound1 from "asset:配音/7-黄叛-活不成";
import sound2 from "asset:音效/block.chest.open";
import sound3 from "asset:音效/block.stone.fall.2";
import sound4 from "asset:音效/block.stone.fall.5";
import sound5 from "asset:音效/block.stone.step.2";
import sound6 from "asset:音效/block.stone.step.5";
import sound7 from "asset:音效/block.wood.step.1";
import sound8 from "asset:音效/block.wood.step.3";
import sound9 from "asset:音效/block.wood.step.5";
import sound10 from "asset:音效/create.cogs";
import sound11 from "asset:音效/efn.whoosh_heavy_1";
import sound12 from "asset:音效/efn.whoosh_heavy_2";
import sound13 from "asset:音效/efn.whoosh_light_1";
import sound14 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound15 from "asset:音效/entity.generic.big_fall";
import sound16 from "asset:音效/entity.generic.small_fall";
import sound17 from "asset:音效/entity.villager.work_cartographer.1";
import sound18 from "asset:音效/entity.villager.work_cartographer.2";
import sound19 from "asset:音效/entity.villager.work_cartographer.3";
import sound20 from "asset:音效/item.armor.equip_generic.3";
import sound21 from "asset:音效/item.armor.equip_iron.2";
import sound22 from "asset:音效/item.armor.equip_iron.4";
import sound23 from "asset:音效/item.book.page_turn.3";
import sound24 from "asset:音效/item.book.put.1";
import sound25 from "asset:音效/item.book.put.2";

const soundUrl: SoundUrl = {
  urls: {
    "配音/7-刘心忠-速报城主": sound0,
    "配音/7-黄叛-活不成": sound1,
    "音效/block.chest.open": sound2,
    "音效/block.stone.fall.2": sound3,
    "音效/block.stone.fall.5": sound4,
    "音效/block.stone.step.2": sound5,
    "音效/block.stone.step.5": sound6,
    "音效/block.wood.step.1": sound7,
    "音效/block.wood.step.3": sound8,
    "音效/block.wood.step.5": sound9,
    "音效/create.cogs": sound10,
    "音效/efn.whoosh_heavy_1": sound11,
    "音效/efn.whoosh_heavy_2": sound12,
    "音效/efn.whoosh_light_1": sound13,
    "音效/entity.firework_rocket.large_blast_far": sound14,
    "音效/entity.generic.big_fall": sound15,
    "音效/entity.generic.small_fall": sound16,
    "音效/entity.villager.work_cartographer.1": sound17,
    "音效/entity.villager.work_cartographer.2": sound18,
    "音效/entity.villager.work_cartographer.3": sound19,
    "音效/item.armor.equip_generic.3": sound20,
    "音效/item.armor.equip_iron.2": sound21,
    "音效/item.armor.equip_iron.4": sound22,
    "音效/item.book.page_turn.3": sound23,
    "音效/item.book.put.1": sound24,
    "音效/item.book.put.2": sound25,
  },
  表: soundTable,
};
export default soundUrl;
