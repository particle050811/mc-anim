// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.break.2";
import sound3 from "asset:音效/block.amethyst_block.break.3";
import sound4 from "asset:音效/block.amethyst_block.hit.1";
import sound5 from "asset:音效/block.amethyst_block.hit.2";
import sound6 from "asset:音效/block.amethyst_block.hit.3";
import sound7 from "asset:音效/block.amethyst_block.hit.4";
import sound8 from "asset:音效/block.amethyst_block.hit.5";
import sound9 from "asset:音效/block.amethyst_block.hit.6";
import sound10 from "asset:音效/block.amethyst_block.hit.7";
import sound11 from "asset:音效/block.amethyst_block.hit.8";
import sound12 from "asset:音效/block.anvil.land";
import sound13 from "asset:音效/block.chain.hit.1";
import sound14 from "asset:音效/block.chain.hit.2";
import sound15 from "asset:音效/block.chain.hit.3";
import sound16 from "asset:音效/block.chain.hit.4";
import sound17 from "asset:音效/block.chain.hit.5";
import sound18 from "asset:音效/block.chain.hit.6";
import sound19 from "asset:音效/block.metal.hit.1";
import sound20 from "asset:音效/block.metal.hit.2";
import sound21 from "asset:音效/block.metal.hit.3";
import sound22 from "asset:音效/block.metal.hit.4";
import sound23 from "asset:音效/block.metal.hit.5";
import sound24 from "asset:音效/block.metal.hit.6";
import sound25 from "asset:音效/cataclysm.strongswingattack.1";
import sound26 from "asset:音效/create.crafter_click.1";
import sound27 from "asset:音效/create.crafter_click.2";
import sound28 from "asset:音效/create.crafter_click.3";
import sound29 from "asset:音效/create.crafter_click.4";
import sound30 from "asset:音效/create.crafter_click.5";
import sound31 from "asset:音效/create.crafter_click.6";
import sound32 from "asset:音效/create.mechanical_press_activation";
import sound33 from "asset:音效/efn.parry.1";
import sound34 from "asset:音效/efn.parry.2";
import sound35 from "asset:音效/efn.parry.3";
import sound36 from "asset:音效/efn.parry.4";
import sound37 from "asset:音效/efn.whoosh_heavy_3";
import sound38 from "asset:音效/efn.whoosh_light_2";
import sound39 from "asset:音效/efn.whoosh_light_3";
import sound40 from "asset:音效/entity.experience_orb.pickup";
import sound41 from "asset:音效/entity.firework_rocket.large_blast";
import sound42 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound43 from "asset:音效/entity.illusioner.mirror_move.1";
import sound44 from "asset:音效/entity.illusioner.prepare_mirror";
import sound45 from "asset:音效/entity.item.pickup";
import sound46 from "asset:音效/entity.player.attack.knockback.1";
import sound47 from "asset:音效/entity.player.attack.knockback.2";
import sound48 from "asset:音效/entity.player.attack.knockback.3";
import sound49 from "asset:音效/entity.player.attack.knockback.4";
import sound50 from "asset:音效/entity.player.levelup";
import sound51 from "asset:音效/entity.warden.heartbeat.1";
import sound52 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound53 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound54 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound55 from "asset:音效/epicfight.entity.hit.clash";
import sound56 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound57 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound58 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound59 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";
import sound60 from "asset:音效/item.armor.equip_iron.2";
import sound61 from "asset:音效/item.armor.equip_iron.5";
import sound62 from "asset:音效/item.book.page_turn.1";
import sound63 from "asset:音效/ui.button.click";
import sound64 from "asset:音效/诡厄巫法/goety.updraft_blast.1";
import sound65 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound66 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.break.2": sound2,
    "音效/block.amethyst_block.break.3": sound3,
    "音效/block.amethyst_block.hit.1": sound4,
    "音效/block.amethyst_block.hit.2": sound5,
    "音效/block.amethyst_block.hit.3": sound6,
    "音效/block.amethyst_block.hit.4": sound7,
    "音效/block.amethyst_block.hit.5": sound8,
    "音效/block.amethyst_block.hit.6": sound9,
    "音效/block.amethyst_block.hit.7": sound10,
    "音效/block.amethyst_block.hit.8": sound11,
    "音效/block.anvil.land": sound12,
    "音效/block.chain.hit.1": sound13,
    "音效/block.chain.hit.2": sound14,
    "音效/block.chain.hit.3": sound15,
    "音效/block.chain.hit.4": sound16,
    "音效/block.chain.hit.5": sound17,
    "音效/block.chain.hit.6": sound18,
    "音效/block.metal.hit.1": sound19,
    "音效/block.metal.hit.2": sound20,
    "音效/block.metal.hit.3": sound21,
    "音效/block.metal.hit.4": sound22,
    "音效/block.metal.hit.5": sound23,
    "音效/block.metal.hit.6": sound24,
    "音效/cataclysm.strongswingattack.1": sound25,
    "音效/create.crafter_click.1": sound26,
    "音效/create.crafter_click.2": sound27,
    "音效/create.crafter_click.3": sound28,
    "音效/create.crafter_click.4": sound29,
    "音效/create.crafter_click.5": sound30,
    "音效/create.crafter_click.6": sound31,
    "音效/create.mechanical_press_activation": sound32,
    "音效/efn.parry.1": sound33,
    "音效/efn.parry.2": sound34,
    "音效/efn.parry.3": sound35,
    "音效/efn.parry.4": sound36,
    "音效/efn.whoosh_heavy_3": sound37,
    "音效/efn.whoosh_light_2": sound38,
    "音效/efn.whoosh_light_3": sound39,
    "音效/entity.experience_orb.pickup": sound40,
    "音效/entity.firework_rocket.large_blast": sound41,
    "音效/entity.firework_rocket.large_blast_far": sound42,
    "音效/entity.illusioner.mirror_move.1": sound43,
    "音效/entity.illusioner.prepare_mirror": sound44,
    "音效/entity.item.pickup": sound45,
    "音效/entity.player.attack.knockback.1": sound46,
    "音效/entity.player.attack.knockback.2": sound47,
    "音效/entity.player.attack.knockback.3": sound48,
    "音效/entity.player.attack.knockback.4": sound49,
    "音效/entity.player.levelup": sound50,
    "音效/entity.warden.heartbeat.1": sound51,
    "音效/epicfight.entity.hit.blunt.1": sound52,
    "音效/epicfight.entity.hit.blunt.2": sound53,
    "音效/epicfight.entity.hit.blunt.3": sound54,
    "音效/epicfight.entity.hit.clash": sound55,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound56,
    "音效/irons_spellbooks.spell.gust.charge": sound57,
    "音效/irons_spellbooks.spell.shockwave.cast": sound58,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound59,
    "音效/item.armor.equip_iron.2": sound60,
    "音效/item.armor.equip_iron.5": sound61,
    "音效/item.book.page_turn.1": sound62,
    "音效/ui.button.click": sound63,
    "音效/诡厄巫法/goety.updraft_blast.1": sound64,
    "音效/诡厄巫法/goety.wind_blast.1": sound65,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound66,
  },
  表: soundTable,
};
export default soundUrl;
