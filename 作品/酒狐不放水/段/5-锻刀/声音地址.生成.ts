// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.2";
import sound2 from "asset:音效/block.amethyst_block.hit.1";
import sound3 from "asset:音效/block.amethyst_block.hit.2";
import sound4 from "asset:音效/block.amethyst_block.hit.3";
import sound5 from "asset:音效/block.amethyst_block.hit.4";
import sound6 from "asset:音效/block.amethyst_block.hit.5";
import sound7 from "asset:音效/block.amethyst_block.hit.6";
import sound8 from "asset:音效/block.amethyst_block.hit.7";
import sound9 from "asset:音效/block.amethyst_block.hit.8";
import sound10 from "asset:音效/block.amethyst_block.hit.9";
import sound11 from "asset:音效/block.anvil.land";
import sound12 from "asset:音效/block.chain.hit.4";
import sound13 from "asset:音效/block.metal.hit.1";
import sound14 from "asset:音效/block.metal.hit.2";
import sound15 from "asset:音效/block.metal.hit.3";
import sound16 from "asset:音效/block.metal.hit.4";
import sound17 from "asset:音效/block.metal.hit.5";
import sound18 from "asset:音效/create.crafter_click.1";
import sound19 from "asset:音效/create.crafter_click.2";
import sound20 from "asset:音效/create.crafter_click.3";
import sound21 from "asset:音效/create.crafter_click.4";
import sound22 from "asset:音效/create.crafter_click.5";
import sound23 from "asset:音效/create.crafter_click.6";
import sound24 from "asset:音效/efn.whoosh_light_1";
import sound25 from "asset:音效/efn.whoosh_light_2";
import sound26 from "asset:音效/efn.whoosh_light_4";
import sound27 from "asset:音效/efn.yamato_in";
import sound28 from "asset:音效/entity.illusioner.mirror_move.1";
import sound29 from "asset:音效/entity.illusioner.prepare_mirror";
import sound30 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound31 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound32 from "asset:音效/item.armor.equip_generic.2";
import sound33 from "asset:音效/item.armor.equip_iron.2";
import sound34 from "asset:音效/item.armor.equip_iron.5";
import sound35 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound36 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.2": sound1,
    "音效/block.amethyst_block.hit.1": sound2,
    "音效/block.amethyst_block.hit.2": sound3,
    "音效/block.amethyst_block.hit.3": sound4,
    "音效/block.amethyst_block.hit.4": sound5,
    "音效/block.amethyst_block.hit.5": sound6,
    "音效/block.amethyst_block.hit.6": sound7,
    "音效/block.amethyst_block.hit.7": sound8,
    "音效/block.amethyst_block.hit.8": sound9,
    "音效/block.amethyst_block.hit.9": sound10,
    "音效/block.anvil.land": sound11,
    "音效/block.chain.hit.4": sound12,
    "音效/block.metal.hit.1": sound13,
    "音效/block.metal.hit.2": sound14,
    "音效/block.metal.hit.3": sound15,
    "音效/block.metal.hit.4": sound16,
    "音效/block.metal.hit.5": sound17,
    "音效/create.crafter_click.1": sound18,
    "音效/create.crafter_click.2": sound19,
    "音效/create.crafter_click.3": sound20,
    "音效/create.crafter_click.4": sound21,
    "音效/create.crafter_click.5": sound22,
    "音效/create.crafter_click.6": sound23,
    "音效/efn.whoosh_light_1": sound24,
    "音效/efn.whoosh_light_2": sound25,
    "音效/efn.whoosh_light_4": sound26,
    "音效/efn.yamato_in": sound27,
    "音效/entity.illusioner.mirror_move.1": sound28,
    "音效/entity.illusioner.prepare_mirror": sound29,
    "音效/irons_spellbooks.spell.gust.charge": sound30,
    "音效/irons_spellbooks.spell.shockwave.cast": sound31,
    "音效/item.armor.equip_generic.2": sound32,
    "音效/item.armor.equip_iron.2": sound33,
    "音效/item.armor.equip_iron.5": sound34,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound35,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound36,
  },
  表: soundTable,
};
export default soundUrl;
