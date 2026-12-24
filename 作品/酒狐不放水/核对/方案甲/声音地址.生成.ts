// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.break.2";
import sound3 from "asset:音效/block.amethyst_block.hit.1";
import sound4 from "asset:音效/block.amethyst_block.hit.2";
import sound5 from "asset:音效/block.amethyst_block.hit.3";
import sound6 from "asset:音效/block.amethyst_block.hit.4";
import sound7 from "asset:音效/block.amethyst_block.hit.5";
import sound8 from "asset:音效/block.amethyst_block.hit.6";
import sound9 from "asset:音效/block.amethyst_block.hit.7";
import sound10 from "asset:音效/block.amethyst_block.hit.8";
import sound11 from "asset:音效/block.amethyst_block.hit.9";
import sound12 from "asset:音效/block.anvil.land";
import sound13 from "asset:音效/block.chain.hit.4";
import sound14 from "asset:音效/block.metal.hit.1";
import sound15 from "asset:音效/block.metal.hit.2";
import sound16 from "asset:音效/block.metal.hit.3";
import sound17 from "asset:音效/block.metal.hit.4";
import sound18 from "asset:音效/block.metal.hit.5";
import sound19 from "asset:音效/block.respawn_anchor.set_spawn.1";
import sound20 from "asset:音效/create.contraption_assemble.1";
import sound21 from "asset:音效/create.contraption_assemble.2";
import sound22 from "asset:音效/create.contraption_assemble.3";
import sound23 from "asset:音效/create.contraption_assemble.4";
import sound24 from "asset:音效/create.contraption_assemble.5";
import sound25 from "asset:音效/create.crafter_click.1";
import sound26 from "asset:音效/create.crafter_click.2";
import sound27 from "asset:音效/create.crafter_click.3";
import sound28 from "asset:音效/create.crafter_click.4";
import sound29 from "asset:音效/create.crafter_click.5";
import sound30 from "asset:音效/create.crafter_click.6";
import sound31 from "asset:音效/efn.whoosh_light_1";
import sound32 from "asset:音效/efn.whoosh_light_2";
import sound33 from "asset:音效/efn.whoosh_light_4";
import sound34 from "asset:音效/efn.yamato_in";
import sound35 from "asset:音效/entity.firework_rocket.large_blast";
import sound36 from "asset:音效/entity.illusioner.mirror_move.1";
import sound37 from "asset:音效/entity.illusioner.prepare_mirror";
import sound38 from "asset:音效/entity.item.pickup";
import sound39 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound40 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound41 from "asset:音效/item.armor.equip_generic.2";
import sound42 from "asset:音效/item.armor.equip_iron.2";
import sound43 from "asset:音效/item.armor.equip_iron.5";
import sound44 from "asset:音效/item.totem.use";
import sound45 from "asset:音效/ui.button.click";
import sound46 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.break.2": sound2,
    "音效/block.amethyst_block.hit.1": sound3,
    "音效/block.amethyst_block.hit.2": sound4,
    "音效/block.amethyst_block.hit.3": sound5,
    "音效/block.amethyst_block.hit.4": sound6,
    "音效/block.amethyst_block.hit.5": sound7,
    "音效/block.amethyst_block.hit.6": sound8,
    "音效/block.amethyst_block.hit.7": sound9,
    "音效/block.amethyst_block.hit.8": sound10,
    "音效/block.amethyst_block.hit.9": sound11,
    "音效/block.anvil.land": sound12,
    "音效/block.chain.hit.4": sound13,
    "音效/block.metal.hit.1": sound14,
    "音效/block.metal.hit.2": sound15,
    "音效/block.metal.hit.3": sound16,
    "音效/block.metal.hit.4": sound17,
    "音效/block.metal.hit.5": sound18,
    "音效/block.respawn_anchor.set_spawn.1": sound19,
    "音效/create.contraption_assemble.1": sound20,
    "音效/create.contraption_assemble.2": sound21,
    "音效/create.contraption_assemble.3": sound22,
    "音效/create.contraption_assemble.4": sound23,
    "音效/create.contraption_assemble.5": sound24,
    "音效/create.crafter_click.1": sound25,
    "音效/create.crafter_click.2": sound26,
    "音效/create.crafter_click.3": sound27,
    "音效/create.crafter_click.4": sound28,
    "音效/create.crafter_click.5": sound29,
    "音效/create.crafter_click.6": sound30,
    "音效/efn.whoosh_light_1": sound31,
    "音效/efn.whoosh_light_2": sound32,
    "音效/efn.whoosh_light_4": sound33,
    "音效/efn.yamato_in": sound34,
    "音效/entity.firework_rocket.large_blast": sound35,
    "音效/entity.illusioner.mirror_move.1": sound36,
    "音效/entity.illusioner.prepare_mirror": sound37,
    "音效/entity.item.pickup": sound38,
    "音效/irons_spellbooks.spell.gust.charge": sound39,
    "音效/irons_spellbooks.spell.shockwave.cast": sound40,
    "音效/item.armor.equip_generic.2": sound41,
    "音效/item.armor.equip_iron.2": sound42,
    "音效/item.armor.equip_iron.5": sound43,
    "音效/item.totem.use": sound44,
    "音效/ui.button.click": sound45,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound46,
  },
  表: soundTable,
};
export default soundUrl;
