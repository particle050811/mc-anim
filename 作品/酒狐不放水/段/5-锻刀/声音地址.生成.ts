// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.break.2";
import sound3 from "asset:音效/block.amethyst_block.break.3";
import sound4 from "asset:音效/block.amethyst_block.hit.1";
import sound5 from "asset:音效/block.amethyst_block.hit.10";
import sound6 from "asset:音效/block.amethyst_block.hit.11";
import sound7 from "asset:音效/block.amethyst_block.hit.12";
import sound8 from "asset:音效/block.amethyst_block.hit.2";
import sound9 from "asset:音效/block.amethyst_block.hit.3";
import sound10 from "asset:音效/block.amethyst_block.hit.4";
import sound11 from "asset:音效/block.amethyst_block.hit.5";
import sound12 from "asset:音效/block.amethyst_block.hit.6";
import sound13 from "asset:音效/block.amethyst_block.hit.7";
import sound14 from "asset:音效/block.amethyst_block.hit.8";
import sound15 from "asset:音效/block.amethyst_block.hit.9";
import sound16 from "asset:音效/block.anvil.land";
import sound17 from "asset:音效/block.chain.hit.2";
import sound18 from "asset:音效/block.chain.hit.4";
import sound19 from "asset:音效/block.metal.hit.1";
import sound20 from "asset:音效/block.metal.hit.2";
import sound21 from "asset:音效/block.metal.hit.3";
import sound22 from "asset:音效/block.metal.hit.4";
import sound23 from "asset:音效/block.metal.hit.5";
import sound24 from "asset:音效/create.crafter_click.1";
import sound25 from "asset:音效/create.crafter_click.2";
import sound26 from "asset:音效/create.crafter_click.3";
import sound27 from "asset:音效/create.crafter_click.4";
import sound28 from "asset:音效/create.crafter_click.5";
import sound29 from "asset:音效/create.crafter_click.6";
import sound30 from "asset:音效/create.mechanical_press_activation";
import sound31 from "asset:音效/efn.parry.1";
import sound32 from "asset:音效/efn.parry.2";
import sound33 from "asset:音效/efn.parry.3";
import sound34 from "asset:音效/efn.parry.4";
import sound35 from "asset:音效/efn.whoosh_light_2";
import sound36 from "asset:音效/efn.whoosh_light_3";
import sound37 from "asset:音效/efn.yamato_in";
import sound38 from "asset:音效/entity.experience_orb.pickup";
import sound39 from "asset:音效/entity.firework_rocket.large_blast";
import sound40 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound41 from "asset:音效/entity.illusioner.mirror_move.1";
import sound42 from "asset:音效/entity.illusioner.prepare_mirror";
import sound43 from "asset:音效/entity.item.pickup";
import sound44 from "asset:音效/entity.player.attack.knockback.1";
import sound45 from "asset:音效/entity.player.attack.knockback.2";
import sound46 from "asset:音效/entity.player.attack.knockback.4";
import sound47 from "asset:音效/entity.player.levelup";
import sound48 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound49 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound50 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound51 from "asset:音效/epicfight.entity.hit.clash";
import sound52 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound53 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound54 from "asset:音效/item.armor.equip_generic.2";
import sound55 from "asset:音效/item.armor.equip_iron.2";
import sound56 from "asset:音效/item.armor.equip_iron.5";
import sound57 from "asset:音效/item.book.page_turn.1";
import sound58 from "asset:音效/ui.button.click";
import sound59 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound60 from "asset:音效/诡厄巫法/goety.updraft_blast.1";
import sound61 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.break.2": sound2,
    "音效/block.amethyst_block.break.3": sound3,
    "音效/block.amethyst_block.hit.1": sound4,
    "音效/block.amethyst_block.hit.10": sound5,
    "音效/block.amethyst_block.hit.11": sound6,
    "音效/block.amethyst_block.hit.12": sound7,
    "音效/block.amethyst_block.hit.2": sound8,
    "音效/block.amethyst_block.hit.3": sound9,
    "音效/block.amethyst_block.hit.4": sound10,
    "音效/block.amethyst_block.hit.5": sound11,
    "音效/block.amethyst_block.hit.6": sound12,
    "音效/block.amethyst_block.hit.7": sound13,
    "音效/block.amethyst_block.hit.8": sound14,
    "音效/block.amethyst_block.hit.9": sound15,
    "音效/block.anvil.land": sound16,
    "音效/block.chain.hit.2": sound17,
    "音效/block.chain.hit.4": sound18,
    "音效/block.metal.hit.1": sound19,
    "音效/block.metal.hit.2": sound20,
    "音效/block.metal.hit.3": sound21,
    "音效/block.metal.hit.4": sound22,
    "音效/block.metal.hit.5": sound23,
    "音效/create.crafter_click.1": sound24,
    "音效/create.crafter_click.2": sound25,
    "音效/create.crafter_click.3": sound26,
    "音效/create.crafter_click.4": sound27,
    "音效/create.crafter_click.5": sound28,
    "音效/create.crafter_click.6": sound29,
    "音效/create.mechanical_press_activation": sound30,
    "音效/efn.parry.1": sound31,
    "音效/efn.parry.2": sound32,
    "音效/efn.parry.3": sound33,
    "音效/efn.parry.4": sound34,
    "音效/efn.whoosh_light_2": sound35,
    "音效/efn.whoosh_light_3": sound36,
    "音效/efn.yamato_in": sound37,
    "音效/entity.experience_orb.pickup": sound38,
    "音效/entity.firework_rocket.large_blast": sound39,
    "音效/entity.firework_rocket.large_blast_far": sound40,
    "音效/entity.illusioner.mirror_move.1": sound41,
    "音效/entity.illusioner.prepare_mirror": sound42,
    "音效/entity.item.pickup": sound43,
    "音效/entity.player.attack.knockback.1": sound44,
    "音效/entity.player.attack.knockback.2": sound45,
    "音效/entity.player.attack.knockback.4": sound46,
    "音效/entity.player.levelup": sound47,
    "音效/epicfight.entity.hit.blunt.1": sound48,
    "音效/epicfight.entity.hit.blunt.2": sound49,
    "音效/epicfight.entity.hit.blunt.3": sound50,
    "音效/epicfight.entity.hit.clash": sound51,
    "音效/irons_spellbooks.spell.gust.charge": sound52,
    "音效/irons_spellbooks.spell.shockwave.cast": sound53,
    "音效/item.armor.equip_generic.2": sound54,
    "音效/item.armor.equip_iron.2": sound55,
    "音效/item.armor.equip_iron.5": sound56,
    "音效/item.book.page_turn.1": sound57,
    "音效/ui.button.click": sound58,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound59,
    "音效/诡厄巫法/goety.updraft_blast.1": sound60,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound61,
  },
  表: soundTable,
};
export default soundUrl;
