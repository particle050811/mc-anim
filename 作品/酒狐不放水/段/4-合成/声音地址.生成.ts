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
import sound13 from "asset:音效/block.bubble_column.bubble_pop.1";
import sound14 from "asset:音效/block.bubble_column.bubble_pop.2";
import sound15 from "asset:音效/block.bubble_column.bubble_pop.3";
import sound16 from "asset:音效/block.deepslate.fall.5";
import sound17 from "asset:音效/block.deepslate_bricks.break.1";
import sound18 from "asset:音效/block.deepslate_bricks.break.2";
import sound19 from "asset:音效/block.glass.break.2";
import sound20 from "asset:音效/block.glass.hit.1";
import sound21 from "asset:音效/block.glass.hit.2";
import sound22 from "asset:音效/block.glass.hit.3";
import sound23 from "asset:音效/block.glass.hit.4";
import sound24 from "asset:音效/block.gravel.break.2";
import sound25 from "asset:音效/block.gravel.break.4";
import sound26 from "asset:音效/block.growing_plant.crop";
import sound27 from "asset:音效/block.lava.ambient";
import sound28 from "asset:音效/block.lever.click";
import sound29 from "asset:音效/block.metal.break.1";
import sound30 from "asset:音效/block.metal.break.2";
import sound31 from "asset:音效/block.metal.hit.1";
import sound32 from "asset:音效/block.metal.hit.2";
import sound33 from "asset:音效/block.metal.hit.3";
import sound34 from "asset:音效/block.metal.hit.4";
import sound35 from "asset:音效/block.metal.hit.5";
import sound36 from "asset:音效/block.metal.hit.6";
import sound37 from "asset:音效/block.pointed_dripstone.land.5";
import sound38 from "asset:音效/block.respawn_anchor.deplete.1";
import sound39 from "asset:音效/block.respawn_anchor.set_spawn.1";
import sound40 from "asset:音效/block.stone.break.2";
import sound41 from "asset:音效/block.stone.place.1";
import sound42 from "asset:音效/block.stone.place.2";
import sound43 from "asset:音效/block.stone.place.3";
import sound44 from "asset:音效/block.stone.place.4";
import sound45 from "asset:音效/block.stone.step.3";
import sound46 from "asset:音效/block.stone.step.4";
import sound47 from "asset:音效/block.stone.step.6";
import sound48 from "asset:音效/block.water.ambient";
import sound49 from "asset:音效/cataclysm.heavy_smash";
import sound50 from "asset:音效/cataclysm.monstrosityland";
import sound51 from "asset:音效/cataclysm.remnant_shockwave";
import sound52 from "asset:音效/create.contraption_assemble.1";
import sound53 from "asset:音效/create.contraption_assemble.2";
import sound54 from "asset:音效/create.contraption_assemble.3";
import sound55 from "asset:音效/create.contraption_assemble.4";
import sound56 from "asset:音效/create.contraption_assemble.5";
import sound57 from "asset:音效/create.contraption_assemble_compounded_1";
import sound58 from "asset:音效/create.crafter_craft";
import sound59 from "asset:音效/create.cranking.2";
import sound60 from "asset:音效/create.cranking.3";
import sound61 from "asset:音效/create.crushing_2.1";
import sound62 from "asset:音效/create.depot_plop.1";
import sound63 from "asset:音效/create.depot_plop.2";
import sound64 from "asset:音效/create.depot_plop.3";
import sound65 from "asset:音效/create.depot_plop.4";
import sound66 from "asset:音效/create.funnel_flap.1";
import sound67 from "asset:音效/create.funnel_flap.2";
import sound68 from "asset:音效/create.funnel_flap.3";
import sound69 from "asset:音效/create.funnel_flap.4";
import sound70 from "asset:音效/create.item_hatch.1";
import sound71 from "asset:音效/create.mechanical_press_activation";
import sound72 from "asset:音效/create.mechanical_press_activation_belt_compounded_1";
import sound73 from "asset:音效/create.mixing.1";
import sound74 from "asset:音效/create.potato_hit.1";
import sound75 from "asset:音效/create.potato_hit.2";
import sound76 from "asset:音效/create.potato_hit.3";
import sound77 from "asset:音效/create.slime_added.1";
import sound78 from "asset:音效/create.spout.1";
import sound79 from "asset:音效/efn.whoosh_heavy_3";
import sound80 from "asset:音效/efn.whoosh_light_1";
import sound81 from "asset:音效/efn.whoosh_light_2";
import sound82 from "asset:音效/efn.whoosh_light_3";
import sound83 from "asset:音效/efn.whoosh_light_4";
import sound84 from "asset:音效/entity.blaze.burn";
import sound85 from "asset:音效/entity.blaze.shoot";
import sound86 from "asset:音效/entity.drowned.shoot.1";
import sound87 from "asset:音效/entity.drowned.shoot.2";
import sound88 from "asset:音效/entity.experience_orb.pickup";
import sound89 from "asset:音效/entity.firework_rocket.large_blast";
import sound90 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound91 from "asset:音效/entity.generic.big_fall";
import sound92 from "asset:音效/entity.generic.eat.1";
import sound93 from "asset:音效/entity.generic.eat.2";
import sound94 from "asset:音效/entity.generic.eat.3";
import sound95 from "asset:音效/entity.generic.explode.1";
import sound96 from "asset:音效/entity.generic.explode.2";
import sound97 from "asset:音效/entity.ghast.shoot";
import sound98 from "asset:音效/entity.illusioner.cast_spell.1";
import sound99 from "asset:音效/entity.illusioner.mirror_move.1";
import sound100 from "asset:音效/entity.item.pickup";
import sound101 from "asset:音效/entity.player.attack.knockback.1";
import sound102 from "asset:音效/entity.player.attack.sweep.2";
import sound103 from "asset:音效/entity.player.attack.sweep.3";
import sound104 from "asset:音效/entity.player.levelup";
import sound105 from "asset:音效/entity.warden.heartbeat.1";
import sound106 from "asset:音效/entity.warden.heartbeat.4";
import sound107 from "asset:音效/entity.warden.sonic_charge.1";
import sound108 from "asset:音效/entity.warden.sonic_charge.2";
import sound109 from "asset:音效/epicfight.sfx.slam_light";
import sound110 from "asset:音效/epicfight.skill.rocket_jump";
import sound111 from "asset:音效/irons_spellbooks.spell.gust.charge";
import sound112 from "asset:音效/item.bone_meal.use.2";
import sound113 from "asset:音效/item.book.page_turn.1";
import sound114 from "asset:音效/item.elytra.flying";
import sound115 from "asset:音效/item.shield.break";
import sound116 from "asset:音效/item.spyglass.use.1";
import sound117 from "asset:音效/item.totem.use";
import sound118 from "asset:音效/item.trident.hit.1";
import sound119 from "asset:音效/ui.button.click";
import sound120 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound121 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound122 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound123 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound124 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound125 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound126 from "asset:音效/诡厄巫法/goety.quick_growing_vine_burst.1";
import sound127 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound128 from "asset:音效/诡厄巫法/goety.soul_eat.1";
import sound129 from "asset:音效/诡厄巫法/goety.teleport_orb_throw";
import sound130 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";
import sound131 from "asset:音效/酒狐不放水/ambient.soul_sand_valley.loop";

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
    "音效/block.bubble_column.bubble_pop.1": sound13,
    "音效/block.bubble_column.bubble_pop.2": sound14,
    "音效/block.bubble_column.bubble_pop.3": sound15,
    "音效/block.deepslate.fall.5": sound16,
    "音效/block.deepslate_bricks.break.1": sound17,
    "音效/block.deepslate_bricks.break.2": sound18,
    "音效/block.glass.break.2": sound19,
    "音效/block.glass.hit.1": sound20,
    "音效/block.glass.hit.2": sound21,
    "音效/block.glass.hit.3": sound22,
    "音效/block.glass.hit.4": sound23,
    "音效/block.gravel.break.2": sound24,
    "音效/block.gravel.break.4": sound25,
    "音效/block.growing_plant.crop": sound26,
    "音效/block.lava.ambient": sound27,
    "音效/block.lever.click": sound28,
    "音效/block.metal.break.1": sound29,
    "音效/block.metal.break.2": sound30,
    "音效/block.metal.hit.1": sound31,
    "音效/block.metal.hit.2": sound32,
    "音效/block.metal.hit.3": sound33,
    "音效/block.metal.hit.4": sound34,
    "音效/block.metal.hit.5": sound35,
    "音效/block.metal.hit.6": sound36,
    "音效/block.pointed_dripstone.land.5": sound37,
    "音效/block.respawn_anchor.deplete.1": sound38,
    "音效/block.respawn_anchor.set_spawn.1": sound39,
    "音效/block.stone.break.2": sound40,
    "音效/block.stone.place.1": sound41,
    "音效/block.stone.place.2": sound42,
    "音效/block.stone.place.3": sound43,
    "音效/block.stone.place.4": sound44,
    "音效/block.stone.step.3": sound45,
    "音效/block.stone.step.4": sound46,
    "音效/block.stone.step.6": sound47,
    "音效/block.water.ambient": sound48,
    "音效/cataclysm.heavy_smash": sound49,
    "音效/cataclysm.monstrosityland": sound50,
    "音效/cataclysm.remnant_shockwave": sound51,
    "音效/create.contraption_assemble.1": sound52,
    "音效/create.contraption_assemble.2": sound53,
    "音效/create.contraption_assemble.3": sound54,
    "音效/create.contraption_assemble.4": sound55,
    "音效/create.contraption_assemble.5": sound56,
    "音效/create.contraption_assemble_compounded_1": sound57,
    "音效/create.crafter_craft": sound58,
    "音效/create.cranking.2": sound59,
    "音效/create.cranking.3": sound60,
    "音效/create.crushing_2.1": sound61,
    "音效/create.depot_plop.1": sound62,
    "音效/create.depot_plop.2": sound63,
    "音效/create.depot_plop.3": sound64,
    "音效/create.depot_plop.4": sound65,
    "音效/create.funnel_flap.1": sound66,
    "音效/create.funnel_flap.2": sound67,
    "音效/create.funnel_flap.3": sound68,
    "音效/create.funnel_flap.4": sound69,
    "音效/create.item_hatch.1": sound70,
    "音效/create.mechanical_press_activation": sound71,
    "音效/create.mechanical_press_activation_belt_compounded_1": sound72,
    "音效/create.mixing.1": sound73,
    "音效/create.potato_hit.1": sound74,
    "音效/create.potato_hit.2": sound75,
    "音效/create.potato_hit.3": sound76,
    "音效/create.slime_added.1": sound77,
    "音效/create.spout.1": sound78,
    "音效/efn.whoosh_heavy_3": sound79,
    "音效/efn.whoosh_light_1": sound80,
    "音效/efn.whoosh_light_2": sound81,
    "音效/efn.whoosh_light_3": sound82,
    "音效/efn.whoosh_light_4": sound83,
    "音效/entity.blaze.burn": sound84,
    "音效/entity.blaze.shoot": sound85,
    "音效/entity.drowned.shoot.1": sound86,
    "音效/entity.drowned.shoot.2": sound87,
    "音效/entity.experience_orb.pickup": sound88,
    "音效/entity.firework_rocket.large_blast": sound89,
    "音效/entity.firework_rocket.large_blast_far": sound90,
    "音效/entity.generic.big_fall": sound91,
    "音效/entity.generic.eat.1": sound92,
    "音效/entity.generic.eat.2": sound93,
    "音效/entity.generic.eat.3": sound94,
    "音效/entity.generic.explode.1": sound95,
    "音效/entity.generic.explode.2": sound96,
    "音效/entity.ghast.shoot": sound97,
    "音效/entity.illusioner.cast_spell.1": sound98,
    "音效/entity.illusioner.mirror_move.1": sound99,
    "音效/entity.item.pickup": sound100,
    "音效/entity.player.attack.knockback.1": sound101,
    "音效/entity.player.attack.sweep.2": sound102,
    "音效/entity.player.attack.sweep.3": sound103,
    "音效/entity.player.levelup": sound104,
    "音效/entity.warden.heartbeat.1": sound105,
    "音效/entity.warden.heartbeat.4": sound106,
    "音效/entity.warden.sonic_charge.1": sound107,
    "音效/entity.warden.sonic_charge.2": sound108,
    "音效/epicfight.sfx.slam_light": sound109,
    "音效/epicfight.skill.rocket_jump": sound110,
    "音效/irons_spellbooks.spell.gust.charge": sound111,
    "音效/item.bone_meal.use.2": sound112,
    "音效/item.book.page_turn.1": sound113,
    "音效/item.elytra.flying": sound114,
    "音效/item.shield.break": sound115,
    "音效/item.spyglass.use.1": sound116,
    "音效/item.totem.use": sound117,
    "音效/item.trident.hit.1": sound118,
    "音效/ui.button.click": sound119,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound120,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound121,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound122,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound123,
    "音效/诡厄巫法/goety.ice_spike_cast": sound124,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound125,
    "音效/诡厄巫法/goety.quick_growing_vine_burst.1": sound126,
    "音效/诡厄巫法/goety.rumble.1": sound127,
    "音效/诡厄巫法/goety.soul_eat.1": sound128,
    "音效/诡厄巫法/goety.teleport_orb_throw": sound129,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound130,
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": sound131,
  },
  表: soundTable,
};
export default soundUrl;
