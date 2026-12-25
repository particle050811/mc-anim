// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.break.2";
import sound3 from "asset:音效/block.amethyst_block.break.3";
import sound4 from "asset:音效/block.amethyst_block.hit.3";
import sound5 from "asset:音效/block.azalea_leaves.hit.2";
import sound6 from "asset:音效/block.azalea_leaves.hit.4";
import sound7 from "asset:音效/block.basalt.break.2";
import sound8 from "asset:音效/block.basalt.break.3";
import sound9 from "asset:音效/block.basalt.break.4";
import sound10 from "asset:音效/block.chain.hit.1";
import sound11 from "asset:音效/block.chain.hit.2";
import sound12 from "asset:音效/block.chain.hit.3";
import sound13 from "asset:音效/block.chain.hit.4";
import sound14 from "asset:音效/block.chain.hit.5";
import sound15 from "asset:音效/block.deepslate.break.1";
import sound16 from "asset:音效/block.deepslate.break.2";
import sound17 from "asset:音效/block.deepslate.break.3";
import sound18 from "asset:音效/block.deepslate.break.4";
import sound19 from "asset:音效/block.deepslate.fall.6";
import sound20 from "asset:音效/block.deepslate_bricks.break.1";
import sound21 from "asset:音效/block.deepslate_bricks.break.2";
import sound22 from "asset:音效/block.deepslate_bricks.break.4";
import sound23 from "asset:音效/block.deepslate_bricks.break.6";
import sound24 from "asset:音效/block.glass.break.1";
import sound25 from "asset:音效/block.glass.break.2";
import sound26 from "asset:音效/block.glass.break.3";
import sound27 from "asset:音效/block.gravel.break.3";
import sound28 from "asset:音效/block.lever.click";
import sound29 from "asset:音效/block.stone.break.4";
import sound30 from "asset:音效/block.stone.step.1";
import sound31 from "asset:音效/block.stone.step.2";
import sound32 from "asset:音效/block.stone.step.3";
import sound33 from "asset:音效/block.stone.step.4";
import sound34 from "asset:音效/block.stone.step.5";
import sound35 from "asset:音效/block.stone.step.6";
import sound36 from "asset:音效/block.tuff.break.1";
import sound37 from "asset:音效/block.wool.step.2";
import sound38 from "asset:音效/block.wool.step.3";
import sound39 from "asset:音效/cataclysm.monstrosityland";
import sound40 from "asset:音效/cataclysm.strongswingattack.1";
import sound41 from "asset:音效/cataclysm.strongswingattack.2";
import sound42 from "asset:音效/create.funnel_flap.2";
import sound43 from "asset:音效/efn.dmc5_jc0";
import sound44 from "asset:音效/efn.dmc5_jc1";
import sound45 from "asset:音效/efn.parry.2";
import sound46 from "asset:音效/efn.parry.3";
import sound47 from "asset:音效/efn.parry.4";
import sound48 from "asset:音效/efn.whoosh_heavy_1";
import sound49 from "asset:音效/efn.whoosh_heavy_4";
import sound50 from "asset:音效/efn.whoosh_light_1";
import sound51 from "asset:音效/efn.whoosh_light_2";
import sound52 from "asset:音效/efn.whoosh_light_3";
import sound53 from "asset:音效/efn.whoosh_light_4";
import sound54 from "asset:音效/efn.yamato_in";
import sound55 from "asset:音效/entity.arrow.hit.1";
import sound56 from "asset:音效/entity.arrow.hit.2";
import sound57 from "asset:音效/entity.arrow.shoot";
import sound58 from "asset:音效/entity.blaze.shoot";
import sound59 from "asset:音效/entity.dragon_fireball.explode.2";
import sound60 from "asset:音效/entity.ender_dragon.flap.3";
import sound61 from "asset:音效/entity.ender_dragon.flap.6";
import sound62 from "asset:音效/entity.evoker.prepare_attack.1";
import sound63 from "asset:音效/entity.evoker_fangs.attack";
import sound64 from "asset:音效/entity.generic.big_fall";
import sound65 from "asset:音效/entity.generic.explode.1";
import sound66 from "asset:音效/entity.generic.explode.2";
import sound67 from "asset:音效/entity.ghast.shoot";
import sound68 from "asset:音效/entity.player.attack.knockback.3";
import sound69 from "asset:音效/entity.player.attack.knockback.4";
import sound70 from "asset:音效/entity.player.attack.nodamage.1";
import sound71 from "asset:音效/entity.player.attack.nodamage.2";
import sound72 from "asset:音效/entity.player.attack.nodamage.3";
import sound73 from "asset:音效/entity.player.attack.strong.3";
import sound74 from "asset:音效/entity.player.attack.sweep.1";
import sound75 from "asset:音效/entity.player.attack.sweep.2";
import sound76 from "asset:音效/entity.player.attack.sweep.3";
import sound77 from "asset:音效/entity.player.attack.sweep.4";
import sound78 from "asset:音效/entity.player.attack.sweep.5";
import sound79 from "asset:音效/entity.player.small_fall";
import sound80 from "asset:音效/entity.wither.shoot";
import sound81 from "asset:音效/epicfight.entity.hit.blade.1";
import sound82 from "asset:音效/epicfight.entity.hit.blade.2";
import sound83 from "asset:音效/epicfight.entity.hit.blade.3";
import sound84 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound85 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound86 from "asset:音效/epicfight.entity.hit.clash";
import sound87 from "asset:音效/epicfight.sfx.entity_move";
import sound88 from "asset:音效/epicfight.sfx.slam_light";
import sound89 from "asset:音效/epicfight.skill.rocket_jump";
import sound90 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound91 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3";
import sound92 from "asset:音效/item.armor.equip_generic.2";
import sound93 from "asset:音效/item.armor.equip_generic.5";
import sound94 from "asset:音效/item.armor.equip_iron.3";
import sound95 from "asset:音效/item.elytra.flying";
import sound96 from "asset:音效/item.shield.block.3";
import sound97 from "asset:音效/item.trident.hit_ground.1";
import sound98 from "asset:音效/item.trident.hit_ground.2";
import sound99 from "asset:音效/item.trident.hit_ground.3";
import sound100 from "asset:音效/item.trident.hit_ground.4";
import sound101 from "asset:音效/item.trident.throw.1";
import sound102 from "asset:音效/item.trident.throw.2";
import sound103 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound104 from "asset:音效/诡厄巫法/goety.apostle_teleport.2";
import sound105 from "asset:音效/诡厄巫法/goety.corrupt_beam_start.1";
import sound106 from "asset:音效/诡厄巫法/goety.dirt_debris.1";
import sound107 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound108 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound109 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound110 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound111 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound112 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound113 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound114 from "asset:音效/诡厄巫法/goety.whip_swing.1";
import sound115 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound116 from "asset:音效/诡厄巫法/goety.wraith_fire";
import sound117 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.break.2": sound2,
    "音效/block.amethyst_block.break.3": sound3,
    "音效/block.amethyst_block.hit.3": sound4,
    "音效/block.azalea_leaves.hit.2": sound5,
    "音效/block.azalea_leaves.hit.4": sound6,
    "音效/block.basalt.break.2": sound7,
    "音效/block.basalt.break.3": sound8,
    "音效/block.basalt.break.4": sound9,
    "音效/block.chain.hit.1": sound10,
    "音效/block.chain.hit.2": sound11,
    "音效/block.chain.hit.3": sound12,
    "音效/block.chain.hit.4": sound13,
    "音效/block.chain.hit.5": sound14,
    "音效/block.deepslate.break.1": sound15,
    "音效/block.deepslate.break.2": sound16,
    "音效/block.deepslate.break.3": sound17,
    "音效/block.deepslate.break.4": sound18,
    "音效/block.deepslate.fall.6": sound19,
    "音效/block.deepslate_bricks.break.1": sound20,
    "音效/block.deepslate_bricks.break.2": sound21,
    "音效/block.deepslate_bricks.break.4": sound22,
    "音效/block.deepslate_bricks.break.6": sound23,
    "音效/block.glass.break.1": sound24,
    "音效/block.glass.break.2": sound25,
    "音效/block.glass.break.3": sound26,
    "音效/block.gravel.break.3": sound27,
    "音效/block.lever.click": sound28,
    "音效/block.stone.break.4": sound29,
    "音效/block.stone.step.1": sound30,
    "音效/block.stone.step.2": sound31,
    "音效/block.stone.step.3": sound32,
    "音效/block.stone.step.4": sound33,
    "音效/block.stone.step.5": sound34,
    "音效/block.stone.step.6": sound35,
    "音效/block.tuff.break.1": sound36,
    "音效/block.wool.step.2": sound37,
    "音效/block.wool.step.3": sound38,
    "音效/cataclysm.monstrosityland": sound39,
    "音效/cataclysm.strongswingattack.1": sound40,
    "音效/cataclysm.strongswingattack.2": sound41,
    "音效/create.funnel_flap.2": sound42,
    "音效/efn.dmc5_jc0": sound43,
    "音效/efn.dmc5_jc1": sound44,
    "音效/efn.parry.2": sound45,
    "音效/efn.parry.3": sound46,
    "音效/efn.parry.4": sound47,
    "音效/efn.whoosh_heavy_1": sound48,
    "音效/efn.whoosh_heavy_4": sound49,
    "音效/efn.whoosh_light_1": sound50,
    "音效/efn.whoosh_light_2": sound51,
    "音效/efn.whoosh_light_3": sound52,
    "音效/efn.whoosh_light_4": sound53,
    "音效/efn.yamato_in": sound54,
    "音效/entity.arrow.hit.1": sound55,
    "音效/entity.arrow.hit.2": sound56,
    "音效/entity.arrow.shoot": sound57,
    "音效/entity.blaze.shoot": sound58,
    "音效/entity.dragon_fireball.explode.2": sound59,
    "音效/entity.ender_dragon.flap.3": sound60,
    "音效/entity.ender_dragon.flap.6": sound61,
    "音效/entity.evoker.prepare_attack.1": sound62,
    "音效/entity.evoker_fangs.attack": sound63,
    "音效/entity.generic.big_fall": sound64,
    "音效/entity.generic.explode.1": sound65,
    "音效/entity.generic.explode.2": sound66,
    "音效/entity.ghast.shoot": sound67,
    "音效/entity.player.attack.knockback.3": sound68,
    "音效/entity.player.attack.knockback.4": sound69,
    "音效/entity.player.attack.nodamage.1": sound70,
    "音效/entity.player.attack.nodamage.2": sound71,
    "音效/entity.player.attack.nodamage.3": sound72,
    "音效/entity.player.attack.strong.3": sound73,
    "音效/entity.player.attack.sweep.1": sound74,
    "音效/entity.player.attack.sweep.2": sound75,
    "音效/entity.player.attack.sweep.3": sound76,
    "音效/entity.player.attack.sweep.4": sound77,
    "音效/entity.player.attack.sweep.5": sound78,
    "音效/entity.player.small_fall": sound79,
    "音效/entity.wither.shoot": sound80,
    "音效/epicfight.entity.hit.blade.1": sound81,
    "音效/epicfight.entity.hit.blade.2": sound82,
    "音效/epicfight.entity.hit.blade.3": sound83,
    "音效/epicfight.entity.hit.blunt.2": sound84,
    "音效/epicfight.entity.hit.blunt.3": sound85,
    "音效/epicfight.entity.hit.clash": sound86,
    "音效/epicfight.sfx.entity_move": sound87,
    "音效/epicfight.sfx.slam_light": sound88,
    "音效/epicfight.skill.rocket_jump": sound89,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound90,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": sound91,
    "音效/item.armor.equip_generic.2": sound92,
    "音效/item.armor.equip_generic.5": sound93,
    "音效/item.armor.equip_iron.3": sound94,
    "音效/item.elytra.flying": sound95,
    "音效/item.shield.block.3": sound96,
    "音效/item.trident.hit_ground.1": sound97,
    "音效/item.trident.hit_ground.2": sound98,
    "音效/item.trident.hit_ground.3": sound99,
    "音效/item.trident.hit_ground.4": sound100,
    "音效/item.trident.throw.1": sound101,
    "音效/item.trident.throw.2": sound102,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound103,
    "音效/诡厄巫法/goety.apostle_teleport.2": sound104,
    "音效/诡厄巫法/goety.corrupt_beam_start.1": sound105,
    "音效/诡厄巫法/goety.dirt_debris.1": sound106,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound107,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound108,
    "音效/诡厄巫法/goety.rumble.1": sound109,
    "音效/诡厄巫法/goety.rumble.2": sound110,
    "音效/诡厄巫法/goety.rumble.3": sound111,
    "音效/诡厄巫法/goety.soul_explode.1": sound112,
    "音效/诡厄巫法/goety.wall_erupt.1": sound113,
    "音效/诡厄巫法/goety.whip_swing.1": sound114,
    "音效/诡厄巫法/goety.wind_blast.1": sound115,
    "音效/诡厄巫法/goety.wraith_fire": sound116,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound117,
  },
  表: soundTable,
};
export default soundUrl;
