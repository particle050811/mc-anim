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
import sound13 from "asset:音效/block.glass.break.2";
import sound14 from "asset:音效/block.growing_plant.crop";
import sound15 from "asset:音效/block.lava.ambient";
import sound16 from "asset:音效/block.metal.break.1";
import sound17 from "asset:音效/block.metal.hit.1";
import sound18 from "asset:音效/block.metal.hit.2";
import sound19 from "asset:音效/block.metal.hit.3";
import sound20 from "asset:音效/block.metal.hit.4";
import sound21 from "asset:音效/block.metal.hit.5";
import sound22 from "asset:音效/block.metal.hit.6";
import sound23 from "asset:音效/block.respawn_anchor.deplete.1";
import sound24 from "asset:音效/block.respawn_anchor.set_spawn.1";
import sound25 from "asset:音效/block.stone.step.4";
import sound26 from "asset:音效/block.water.ambient";
import sound27 from "asset:音效/cataclysm.heavy_smash";
import sound28 from "asset:音效/cataclysm.remnant_shockwave";
import sound29 from "asset:音效/create.contraption_assemble.1";
import sound30 from "asset:音效/create.contraption_assemble.2";
import sound31 from "asset:音效/create.contraption_assemble.3";
import sound32 from "asset:音效/create.contraption_assemble.4";
import sound33 from "asset:音效/create.contraption_assemble.5";
import sound34 from "asset:音效/create.crafter_click.1";
import sound35 from "asset:音效/create.crafter_click.2";
import sound36 from "asset:音效/create.crafter_click.3";
import sound37 from "asset:音效/create.crafter_click.4";
import sound38 from "asset:音效/create.crafter_click.5";
import sound39 from "asset:音效/create.crafter_click.6";
import sound40 from "asset:音效/create.crafter_craft";
import sound41 from "asset:音效/create.depot_plop.1";
import sound42 from "asset:音效/create.depot_plop.2";
import sound43 from "asset:音效/create.depot_plop.3";
import sound44 from "asset:音效/create.depot_plop.4";
import sound45 from "asset:音效/create.funnel_flap.1";
import sound46 from "asset:音效/create.funnel_flap.2";
import sound47 from "asset:音效/create.funnel_flap.3";
import sound48 from "asset:音效/create.funnel_flap.4";
import sound49 from "asset:音效/create.mechanical_press_activation";
import sound50 from "asset:音效/create.slime_added.1";
import sound51 from "asset:音效/create.spout.1";
import sound52 from "asset:音效/efn.whoosh_light_1";
import sound53 from "asset:音效/efn.whoosh_light_2";
import sound54 from "asset:音效/efn.whoosh_light_4";
import sound55 from "asset:音效/entity.experience_orb.pickup";
import sound56 from "asset:音效/entity.firework_rocket.large_blast";
import sound57 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound58 from "asset:音效/entity.generic.big_fall";
import sound59 from "asset:音效/entity.generic.eat.3";
import sound60 from "asset:音效/entity.generic.explode.2";
import sound61 from "asset:音效/entity.illusioner.cast_spell.1";
import sound62 from "asset:音效/entity.illusioner.mirror_move.1";
import sound63 from "asset:音效/entity.item.pickup";
import sound64 from "asset:音效/entity.player.attack.knockback.1";
import sound65 from "asset:音效/entity.player.levelup";
import sound66 from "asset:音效/entity.warden.sonic_charge.1";
import sound67 from "asset:音效/entity.warden.sonic_charge.2";
import sound68 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound69 from "asset:音效/item.bone_meal.use.2";
import sound70 from "asset:音效/item.book.page_turn.1";
import sound71 from "asset:音效/item.shield.break";
import sound72 from "asset:音效/item.totem.use";
import sound73 from "asset:音效/ui.button.click";
import sound74 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound75 from "asset:音效/诡厄巫法/goety.quick_growing_vine_burst.1";
import sound76 from "asset:音效/诡厄巫法/goety.teleport_orb_throw";
import sound77 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";
import sound78 from "asset:音效/酒狐不放水/ambient.soul_sand_valley.loop";
import sound79 from "asset:音效/酒狐不放水/projecte.item.petransmute";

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
    "音效/block.glass.break.2": sound13,
    "音效/block.growing_plant.crop": sound14,
    "音效/block.lava.ambient": sound15,
    "音效/block.metal.break.1": sound16,
    "音效/block.metal.hit.1": sound17,
    "音效/block.metal.hit.2": sound18,
    "音效/block.metal.hit.3": sound19,
    "音效/block.metal.hit.4": sound20,
    "音效/block.metal.hit.5": sound21,
    "音效/block.metal.hit.6": sound22,
    "音效/block.respawn_anchor.deplete.1": sound23,
    "音效/block.respawn_anchor.set_spawn.1": sound24,
    "音效/block.stone.step.4": sound25,
    "音效/block.water.ambient": sound26,
    "音效/cataclysm.heavy_smash": sound27,
    "音效/cataclysm.remnant_shockwave": sound28,
    "音效/create.contraption_assemble.1": sound29,
    "音效/create.contraption_assemble.2": sound30,
    "音效/create.contraption_assemble.3": sound31,
    "音效/create.contraption_assemble.4": sound32,
    "音效/create.contraption_assemble.5": sound33,
    "音效/create.crafter_click.1": sound34,
    "音效/create.crafter_click.2": sound35,
    "音效/create.crafter_click.3": sound36,
    "音效/create.crafter_click.4": sound37,
    "音效/create.crafter_click.5": sound38,
    "音效/create.crafter_click.6": sound39,
    "音效/create.crafter_craft": sound40,
    "音效/create.depot_plop.1": sound41,
    "音效/create.depot_plop.2": sound42,
    "音效/create.depot_plop.3": sound43,
    "音效/create.depot_plop.4": sound44,
    "音效/create.funnel_flap.1": sound45,
    "音效/create.funnel_flap.2": sound46,
    "音效/create.funnel_flap.3": sound47,
    "音效/create.funnel_flap.4": sound48,
    "音效/create.mechanical_press_activation": sound49,
    "音效/create.slime_added.1": sound50,
    "音效/create.spout.1": sound51,
    "音效/efn.whoosh_light_1": sound52,
    "音效/efn.whoosh_light_2": sound53,
    "音效/efn.whoosh_light_4": sound54,
    "音效/entity.experience_orb.pickup": sound55,
    "音效/entity.firework_rocket.large_blast": sound56,
    "音效/entity.firework_rocket.large_blast_far": sound57,
    "音效/entity.generic.big_fall": sound58,
    "音效/entity.generic.eat.3": sound59,
    "音效/entity.generic.explode.2": sound60,
    "音效/entity.illusioner.cast_spell.1": sound61,
    "音效/entity.illusioner.mirror_move.1": sound62,
    "音效/entity.item.pickup": sound63,
    "音效/entity.player.attack.knockback.1": sound64,
    "音效/entity.player.levelup": sound65,
    "音效/entity.warden.sonic_charge.1": sound66,
    "音效/entity.warden.sonic_charge.2": sound67,
    "音效/irons_spellbooks.spell.gust.charge": sound68,
    "音效/item.bone_meal.use.2": sound69,
    "音效/item.book.page_turn.1": sound70,
    "音效/item.shield.break": sound71,
    "音效/item.totem.use": sound72,
    "音效/ui.button.click": sound73,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound74,
    "音效/诡厄巫法/goety.quick_growing_vine_burst.1": sound75,
    "音效/诡厄巫法/goety.teleport_orb_throw": sound76,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound77,
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": sound78,
    "音效/酒狐不放水/projecte.item.petransmute": sound79,
  },
  表: soundTable,
};
export default soundUrl;
