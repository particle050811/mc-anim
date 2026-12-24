// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.hit.3";
import sound2 from "asset:音效/block.anvil.land";
import sound3 from "asset:音效/block.azalea_leaves.hit.2";
import sound4 from "asset:音效/block.azalea_leaves.hit.4";
import sound5 from "asset:音效/block.basalt.break.2";
import sound6 from "asset:音效/block.basalt.break.3";
import sound7 from "asset:音效/block.basalt.break.4";
import sound8 from "asset:音效/block.basalt.break.5";
import sound9 from "asset:音效/block.deepslate.break.2";
import sound10 from "asset:音效/block.deepslate.break.3";
import sound11 from "asset:音效/block.deepslate.break.4";
import sound12 from "asset:音效/block.deepslate.fall.2";
import sound13 from "asset:音效/block.deepslate.fall.4";
import sound14 from "asset:音效/block.deepslate.fall.5";
import sound15 from "asset:音效/block.deepslate.fall.6";
import sound16 from "asset:音效/block.deepslate_bricks.break.1";
import sound17 from "asset:音效/block.deepslate_bricks.break.2";
import sound18 from "asset:音效/block.deepslate_bricks.break.3";
import sound19 from "asset:音效/block.deepslate_bricks.break.4";
import sound20 from "asset:音效/block.deepslate_bricks.break.5";
import sound21 from "asset:音效/block.deepslate_bricks.break.6";
import sound22 from "asset:音效/block.glass.break.1";
import sound23 from "asset:音效/block.glass.break.2";
import sound24 from "asset:音效/block.glass.break.3";
import sound25 from "asset:音效/block.gravel.break.1";
import sound26 from "asset:音效/block.gravel.break.2";
import sound27 from "asset:音效/block.gravel.break.3";
import sound28 from "asset:音效/block.gravel.break.4";
import sound29 from "asset:音效/block.grindstone.use.1";
import sound30 from "asset:音效/block.pointed_dripstone.land.1";
import sound31 from "asset:音效/block.pointed_dripstone.land.2";
import sound32 from "asset:音效/block.pointed_dripstone.land.3";
import sound33 from "asset:音效/block.pointed_dripstone.land.4";
import sound34 from "asset:音效/block.pointed_dripstone.land.5";
import sound35 from "asset:音效/block.stone.break.1";
import sound36 from "asset:音效/block.stone.break.2";
import sound37 from "asset:音效/block.stone.break.3";
import sound38 from "asset:音效/block.stone.break.4";
import sound39 from "asset:音效/block.stone.step.1";
import sound40 from "asset:音效/block.stone.step.2";
import sound41 from "asset:音效/block.stone.step.3";
import sound42 from "asset:音效/block.stone.step.4";
import sound43 from "asset:音效/block.stone.step.5";
import sound44 from "asset:音效/block.stone.step.6";
import sound45 from "asset:音效/block.tuff.break.1";
import sound46 from "asset:音效/block.tuff.break.2";
import sound47 from "asset:音效/block.tuff.break.3";
import sound48 from "asset:音效/block.tuff.break.4";
import sound49 from "asset:音效/block.wool.place.1";
import sound50 from "asset:音效/block.wool.place.2";
import sound51 from "asset:音效/block.wool.step.2";
import sound52 from "asset:音效/cataclysm.ignis_impact.2";
import sound53 from "asset:音效/cataclysm.monstrosityland";
import sound54 from "asset:音效/cataclysm.remnant_shockwave";
import sound55 from "asset:音效/cataclysm.remnant_stomp";
import sound56 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound57 from "asset:音效/cataclysm.strongswingattack.2";
import sound58 from "asset:音效/cataclysm.sword_stomp";
import sound59 from "asset:音效/create.funnel_flap.2";
import sound60 from "asset:音效/efn.dmc5_jc0";
import sound61 from "asset:音效/efn.dmc5_jc1";
import sound62 from "asset:音效/efn.parry.1";
import sound63 from "asset:音效/efn.parry.2";
import sound64 from "asset:音效/efn.parry.3";
import sound65 from "asset:音效/efn.parry.4";
import sound66 from "asset:音效/efn.whoosh_heavy_1";
import sound67 from "asset:音效/efn.whoosh_heavy_2";
import sound68 from "asset:音效/efn.whoosh_heavy_3";
import sound69 from "asset:音效/efn.whoosh_heavy_4";
import sound70 from "asset:音效/efn.whoosh_light_1";
import sound71 from "asset:音效/efn.whoosh_light_2";
import sound72 from "asset:音效/efn.whoosh_light_3";
import sound73 from "asset:音效/efn.whoosh_light_4";
import sound74 from "asset:音效/entity.arrow.shoot";
import sound75 from "asset:音效/entity.ender_dragon.flap.3";
import sound76 from "asset:音效/entity.evoker.prepare_attack.1";
import sound77 from "asset:音效/entity.firework_rocket.large_blast_far";
import sound78 from "asset:音效/entity.generic.big_fall";
import sound79 from "asset:音效/entity.generic.explode.2";
import sound80 from "asset:音效/entity.generic.explode.3";
import sound81 from "asset:音效/entity.generic.explode.4";
import sound82 from "asset:音效/entity.lightning_bolt.impact.1";
import sound83 from "asset:音效/entity.player.attack.knockback.1";
import sound84 from "asset:音效/entity.player.attack.knockback.2";
import sound85 from "asset:音效/entity.player.attack.knockback.3";
import sound86 from "asset:音效/entity.player.attack.knockback.4";
import sound87 from "asset:音效/entity.player.attack.strong.1";
import sound88 from "asset:音效/entity.player.attack.strong.2";
import sound89 from "asset:音效/entity.player.attack.strong.6";
import sound90 from "asset:音效/entity.player.attack.sweep.1";
import sound91 from "asset:音效/entity.player.attack.sweep.2";
import sound92 from "asset:音效/entity.player.attack.sweep.3";
import sound93 from "asset:音效/entity.player.attack.sweep.4";
import sound94 from "asset:音效/entity.player.attack.sweep.5";
import sound95 from "asset:音效/entity.player.attack.sweep.6";
import sound96 from "asset:音效/entity.player.attack.sweep.7";
import sound97 from "asset:音效/epicfight.entity.hit.blade.1";
import sound98 from "asset:音效/epicfight.entity.hit.blade.2";
import sound99 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound100 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound101 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound102 from "asset:音效/epicfight.entity.hit.clash";
import sound103 from "asset:音效/epicfight.sfx.entity_move";
import sound104 from "asset:音效/epicfight.sfx.slam_light";
import sound105 from "asset:音效/epicfight.skill.rocket_jump";
import sound106 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound107 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";
import sound108 from "asset:音效/item.armor.equip_generic.2";
import sound109 from "asset:音效/item.armor.equip_iron.3";
import sound110 from "asset:音效/item.crossbow.loading_middle.5";
import sound111 from "asset:音效/item.elytra.flying";
import sound112 from "asset:音效/item.shield.block.3";
import sound113 from "asset:音效/item.trident.hit_ground.2";
import sound114 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound115 from "asset:音效/诡厄巫法/goety.apostle_teleport.2";
import sound116 from "asset:音效/诡厄巫法/goety.dirt_debris.1";
import sound117 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound118 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound119 from "asset:音效/诡厄巫法/goety.hell_blast_impact.1";
import sound120 from "asset:音效/诡厄巫法/goety.necromancer_summon.1";
import sound121 from "asset:音效/诡厄巫法/goety.prepare_spell.1";
import sound122 from "asset:音效/诡厄巫法/goety.prepare_spell.2";
import sound123 from "asset:音效/诡厄巫法/goety.prepare_summon.1";
import sound124 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound125 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound126 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound127 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound128 from "asset:音效/诡厄巫法/goety.thunder_strike_fast.1";
import sound129 from "asset:音效/诡厄巫法/goety.thunderbolt.1";
import sound130 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound131 from "asset:音效/诡厄巫法/goety.whip_swing.1";
import sound132 from "asset:音效/诡厄巫法/goety.wind.1";
import sound133 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound134 from "asset:音效/诡厄巫法/goety.wraith_fire";
import sound135 from "asset:音效/诡厄巫法/goety.zap.1";
import sound136 from "asset:音效/诡厄巫法/goety.zap.2";
import sound137 from "asset:音效/诡厄巫法/goety.zap.6";
import sound138 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.hit.3": sound1,
    "音效/block.anvil.land": sound2,
    "音效/block.azalea_leaves.hit.2": sound3,
    "音效/block.azalea_leaves.hit.4": sound4,
    "音效/block.basalt.break.2": sound5,
    "音效/block.basalt.break.3": sound6,
    "音效/block.basalt.break.4": sound7,
    "音效/block.basalt.break.5": sound8,
    "音效/block.deepslate.break.2": sound9,
    "音效/block.deepslate.break.3": sound10,
    "音效/block.deepslate.break.4": sound11,
    "音效/block.deepslate.fall.2": sound12,
    "音效/block.deepslate.fall.4": sound13,
    "音效/block.deepslate.fall.5": sound14,
    "音效/block.deepslate.fall.6": sound15,
    "音效/block.deepslate_bricks.break.1": sound16,
    "音效/block.deepslate_bricks.break.2": sound17,
    "音效/block.deepslate_bricks.break.3": sound18,
    "音效/block.deepslate_bricks.break.4": sound19,
    "音效/block.deepslate_bricks.break.5": sound20,
    "音效/block.deepslate_bricks.break.6": sound21,
    "音效/block.glass.break.1": sound22,
    "音效/block.glass.break.2": sound23,
    "音效/block.glass.break.3": sound24,
    "音效/block.gravel.break.1": sound25,
    "音效/block.gravel.break.2": sound26,
    "音效/block.gravel.break.3": sound27,
    "音效/block.gravel.break.4": sound28,
    "音效/block.grindstone.use.1": sound29,
    "音效/block.pointed_dripstone.land.1": sound30,
    "音效/block.pointed_dripstone.land.2": sound31,
    "音效/block.pointed_dripstone.land.3": sound32,
    "音效/block.pointed_dripstone.land.4": sound33,
    "音效/block.pointed_dripstone.land.5": sound34,
    "音效/block.stone.break.1": sound35,
    "音效/block.stone.break.2": sound36,
    "音效/block.stone.break.3": sound37,
    "音效/block.stone.break.4": sound38,
    "音效/block.stone.step.1": sound39,
    "音效/block.stone.step.2": sound40,
    "音效/block.stone.step.3": sound41,
    "音效/block.stone.step.4": sound42,
    "音效/block.stone.step.5": sound43,
    "音效/block.stone.step.6": sound44,
    "音效/block.tuff.break.1": sound45,
    "音效/block.tuff.break.2": sound46,
    "音效/block.tuff.break.3": sound47,
    "音效/block.tuff.break.4": sound48,
    "音效/block.wool.place.1": sound49,
    "音效/block.wool.place.2": sound50,
    "音效/block.wool.step.2": sound51,
    "音效/cataclysm.ignis_impact.2": sound52,
    "音效/cataclysm.monstrosityland": sound53,
    "音效/cataclysm.remnant_shockwave": sound54,
    "音效/cataclysm.remnant_stomp": sound55,
    "音效/cataclysm.remnant_tail_slam_3": sound56,
    "音效/cataclysm.strongswingattack.2": sound57,
    "音效/cataclysm.sword_stomp": sound58,
    "音效/create.funnel_flap.2": sound59,
    "音效/efn.dmc5_jc0": sound60,
    "音效/efn.dmc5_jc1": sound61,
    "音效/efn.parry.1": sound62,
    "音效/efn.parry.2": sound63,
    "音效/efn.parry.3": sound64,
    "音效/efn.parry.4": sound65,
    "音效/efn.whoosh_heavy_1": sound66,
    "音效/efn.whoosh_heavy_2": sound67,
    "音效/efn.whoosh_heavy_3": sound68,
    "音效/efn.whoosh_heavy_4": sound69,
    "音效/efn.whoosh_light_1": sound70,
    "音效/efn.whoosh_light_2": sound71,
    "音效/efn.whoosh_light_3": sound72,
    "音效/efn.whoosh_light_4": sound73,
    "音效/entity.arrow.shoot": sound74,
    "音效/entity.ender_dragon.flap.3": sound75,
    "音效/entity.evoker.prepare_attack.1": sound76,
    "音效/entity.firework_rocket.large_blast_far": sound77,
    "音效/entity.generic.big_fall": sound78,
    "音效/entity.generic.explode.2": sound79,
    "音效/entity.generic.explode.3": sound80,
    "音效/entity.generic.explode.4": sound81,
    "音效/entity.lightning_bolt.impact.1": sound82,
    "音效/entity.player.attack.knockback.1": sound83,
    "音效/entity.player.attack.knockback.2": sound84,
    "音效/entity.player.attack.knockback.3": sound85,
    "音效/entity.player.attack.knockback.4": sound86,
    "音效/entity.player.attack.strong.1": sound87,
    "音效/entity.player.attack.strong.2": sound88,
    "音效/entity.player.attack.strong.6": sound89,
    "音效/entity.player.attack.sweep.1": sound90,
    "音效/entity.player.attack.sweep.2": sound91,
    "音效/entity.player.attack.sweep.3": sound92,
    "音效/entity.player.attack.sweep.4": sound93,
    "音效/entity.player.attack.sweep.5": sound94,
    "音效/entity.player.attack.sweep.6": sound95,
    "音效/entity.player.attack.sweep.7": sound96,
    "音效/epicfight.entity.hit.blade.1": sound97,
    "音效/epicfight.entity.hit.blade.2": sound98,
    "音效/epicfight.entity.hit.blunt.1": sound99,
    "音效/epicfight.entity.hit.blunt.2": sound100,
    "音效/epicfight.entity.hit.blunt.3": sound101,
    "音效/epicfight.entity.hit.clash": sound102,
    "音效/epicfight.sfx.entity_move": sound103,
    "音效/epicfight.sfx.slam_light": sound104,
    "音效/epicfight.skill.rocket_jump": sound105,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound106,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound107,
    "音效/item.armor.equip_generic.2": sound108,
    "音效/item.armor.equip_iron.3": sound109,
    "音效/item.crossbow.loading_middle.5": sound110,
    "音效/item.elytra.flying": sound111,
    "音效/item.shield.block.3": sound112,
    "音效/item.trident.hit_ground.2": sound113,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound114,
    "音效/诡厄巫法/goety.apostle_teleport.2": sound115,
    "音效/诡厄巫法/goety.dirt_debris.1": sound116,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound117,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound118,
    "音效/诡厄巫法/goety.hell_blast_impact.1": sound119,
    "音效/诡厄巫法/goety.necromancer_summon.1": sound120,
    "音效/诡厄巫法/goety.prepare_spell.1": sound121,
    "音效/诡厄巫法/goety.prepare_spell.2": sound122,
    "音效/诡厄巫法/goety.prepare_summon.1": sound123,
    "音效/诡厄巫法/goety.rumble.1": sound124,
    "音效/诡厄巫法/goety.rumble.2": sound125,
    "音效/诡厄巫法/goety.rumble.3": sound126,
    "音效/诡厄巫法/goety.soul_explode.1": sound127,
    "音效/诡厄巫法/goety.thunder_strike_fast.1": sound128,
    "音效/诡厄巫法/goety.thunderbolt.1": sound129,
    "音效/诡厄巫法/goety.wall_erupt.1": sound130,
    "音效/诡厄巫法/goety.whip_swing.1": sound131,
    "音效/诡厄巫法/goety.wind.1": sound132,
    "音效/诡厄巫法/goety.wind_blast.1": sound133,
    "音效/诡厄巫法/goety.wraith_fire": sound134,
    "音效/诡厄巫法/goety.zap.1": sound135,
    "音效/诡厄巫法/goety.zap.2": sound136,
    "音效/诡厄巫法/goety.zap.6": sound137,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound138,
  },
  表: soundTable,
};
export default soundUrl;
