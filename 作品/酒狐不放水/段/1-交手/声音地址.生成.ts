// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.break.2";
import sound3 from "asset:音效/block.amethyst_block.hit.3";
import sound4 from "asset:音效/block.azalea_leaves.hit.2";
import sound5 from "asset:音效/block.azalea_leaves.hit.4";
import sound6 from "asset:音效/block.basalt.break.2";
import sound7 from "asset:音效/block.basalt.break.3";
import sound8 from "asset:音效/block.basalt.break.4";
import sound9 from "asset:音效/block.deepslate.break.2";
import sound10 from "asset:音效/block.deepslate.break.3";
import sound11 from "asset:音效/block.deepslate.break.4";
import sound12 from "asset:音效/block.deepslate.fall.6";
import sound13 from "asset:音效/block.deepslate_bricks.break.1";
import sound14 from "asset:音效/block.deepslate_bricks.break.2";
import sound15 from "asset:音效/block.deepslate_bricks.break.4";
import sound16 from "asset:音效/block.deepslate_bricks.break.6";
import sound17 from "asset:音效/block.glass.break.1";
import sound18 from "asset:音效/block.glass.break.2";
import sound19 from "asset:音效/block.glass.break.3";
import sound20 from "asset:音效/block.gravel.break.3";
import sound21 from "asset:音效/block.stone.break.4";
import sound22 from "asset:音效/block.stone.step.1";
import sound23 from "asset:音效/block.stone.step.2";
import sound24 from "asset:音效/block.stone.step.3";
import sound25 from "asset:音效/block.stone.step.4";
import sound26 from "asset:音效/block.stone.step.5";
import sound27 from "asset:音效/block.stone.step.6";
import sound28 from "asset:音效/block.tuff.break.1";
import sound29 from "asset:音效/block.wool.place.1";
import sound30 from "asset:音效/block.wool.place.2";
import sound31 from "asset:音效/block.wool.step.2";
import sound32 from "asset:音效/cataclysm.monstrosityland";
import sound33 from "asset:音效/cataclysm.strongswingattack.1";
import sound34 from "asset:音效/create.funnel_flap.2";
import sound35 from "asset:音效/efn.dmc5_jc0";
import sound36 from "asset:音效/efn.dmc5_jc1";
import sound37 from "asset:音效/efn.parry.2";
import sound38 from "asset:音效/efn.parry.3";
import sound39 from "asset:音效/efn.parry.4";
import sound40 from "asset:音效/efn.whoosh_heavy_1";
import sound41 from "asset:音效/efn.whoosh_heavy_4";
import sound42 from "asset:音效/efn.whoosh_light_1";
import sound43 from "asset:音效/efn.whoosh_light_2";
import sound44 from "asset:音效/efn.yamato_in";
import sound45 from "asset:音效/entity.arrow.hit.1";
import sound46 from "asset:音效/entity.arrow.hit.2";
import sound47 from "asset:音效/entity.arrow.hit.4";
import sound48 from "asset:音效/entity.arrow.shoot";
import sound49 from "asset:音效/entity.dragon_fireball.explode.2";
import sound50 from "asset:音效/entity.ender_dragon.flap.3";
import sound51 from "asset:音效/entity.ender_dragon.flap.6";
import sound52 from "asset:音效/entity.evoker.prepare_attack.1";
import sound53 from "asset:音效/entity.generic.big_fall";
import sound54 from "asset:音效/entity.ghast.shoot";
import sound55 from "asset:音效/entity.player.attack.knockback.3";
import sound56 from "asset:音效/entity.player.attack.nodamage.1";
import sound57 from "asset:音效/entity.player.attack.strong.6";
import sound58 from "asset:音效/entity.player.attack.sweep.1";
import sound59 from "asset:音效/entity.player.attack.sweep.2";
import sound60 from "asset:音效/entity.player.attack.sweep.4";
import sound61 from "asset:音效/entity.player.attack.sweep.5";
import sound62 from "asset:音效/entity.wither.shoot";
import sound63 from "asset:音效/epicfight.entity.hit.blade.1";
import sound64 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound65 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound66 from "asset:音效/epicfight.entity.hit.clash";
import sound67 from "asset:音效/epicfight.sfx.entity_move";
import sound68 from "asset:音效/epicfight.sfx.slam_light";
import sound69 from "asset:音效/epicfight.skill.rocket_jump";
import sound70 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound71 from "asset:音效/item.armor.equip_generic.2";
import sound72 from "asset:音效/item.armor.equip_generic.5";
import sound73 from "asset:音效/item.armor.equip_iron.3";
import sound74 from "asset:音效/item.elytra.flying";
import sound75 from "asset:音效/item.shield.block.3";
import sound76 from "asset:音效/item.trident.hit_ground.1";
import sound77 from "asset:音效/item.trident.hit_ground.2";
import sound78 from "asset:音效/item.trident.throw.1";
import sound79 from "asset:音效/item.trident.throw.2";
import sound80 from "asset:音效/诡厄巫法/goety.apostle_teleport.1";
import sound81 from "asset:音效/诡厄巫法/goety.apostle_teleport.2";
import sound82 from "asset:音效/诡厄巫法/goety.corrupt_beam_start.1";
import sound83 from "asset:音效/诡厄巫法/goety.dirt_debris.1";
import sound84 from "asset:音效/诡厄巫法/goety.fire_projectile_fly.1";
import sound85 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";
import sound86 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound87 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound88 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound89 from "asset:音效/诡厄巫法/goety.soul_explode.1";
import sound90 from "asset:音效/诡厄巫法/goety.wall_erupt.1";
import sound91 from "asset:音效/诡厄巫法/goety.whip_swing.1";
import sound92 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound93 from "asset:音效/诡厄巫法/goety.wraith_fire";
import sound94 from "asset:音效/酒狐不放水/ambient.nether_wastes.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.break.2": sound2,
    "音效/block.amethyst_block.hit.3": sound3,
    "音效/block.azalea_leaves.hit.2": sound4,
    "音效/block.azalea_leaves.hit.4": sound5,
    "音效/block.basalt.break.2": sound6,
    "音效/block.basalt.break.3": sound7,
    "音效/block.basalt.break.4": sound8,
    "音效/block.deepslate.break.2": sound9,
    "音效/block.deepslate.break.3": sound10,
    "音效/block.deepslate.break.4": sound11,
    "音效/block.deepslate.fall.6": sound12,
    "音效/block.deepslate_bricks.break.1": sound13,
    "音效/block.deepslate_bricks.break.2": sound14,
    "音效/block.deepslate_bricks.break.4": sound15,
    "音效/block.deepslate_bricks.break.6": sound16,
    "音效/block.glass.break.1": sound17,
    "音效/block.glass.break.2": sound18,
    "音效/block.glass.break.3": sound19,
    "音效/block.gravel.break.3": sound20,
    "音效/block.stone.break.4": sound21,
    "音效/block.stone.step.1": sound22,
    "音效/block.stone.step.2": sound23,
    "音效/block.stone.step.3": sound24,
    "音效/block.stone.step.4": sound25,
    "音效/block.stone.step.5": sound26,
    "音效/block.stone.step.6": sound27,
    "音效/block.tuff.break.1": sound28,
    "音效/block.wool.place.1": sound29,
    "音效/block.wool.place.2": sound30,
    "音效/block.wool.step.2": sound31,
    "音效/cataclysm.monstrosityland": sound32,
    "音效/cataclysm.strongswingattack.1": sound33,
    "音效/create.funnel_flap.2": sound34,
    "音效/efn.dmc5_jc0": sound35,
    "音效/efn.dmc5_jc1": sound36,
    "音效/efn.parry.2": sound37,
    "音效/efn.parry.3": sound38,
    "音效/efn.parry.4": sound39,
    "音效/efn.whoosh_heavy_1": sound40,
    "音效/efn.whoosh_heavy_4": sound41,
    "音效/efn.whoosh_light_1": sound42,
    "音效/efn.whoosh_light_2": sound43,
    "音效/efn.yamato_in": sound44,
    "音效/entity.arrow.hit.1": sound45,
    "音效/entity.arrow.hit.2": sound46,
    "音效/entity.arrow.hit.4": sound47,
    "音效/entity.arrow.shoot": sound48,
    "音效/entity.dragon_fireball.explode.2": sound49,
    "音效/entity.ender_dragon.flap.3": sound50,
    "音效/entity.ender_dragon.flap.6": sound51,
    "音效/entity.evoker.prepare_attack.1": sound52,
    "音效/entity.generic.big_fall": sound53,
    "音效/entity.ghast.shoot": sound54,
    "音效/entity.player.attack.knockback.3": sound55,
    "音效/entity.player.attack.nodamage.1": sound56,
    "音效/entity.player.attack.strong.6": sound57,
    "音效/entity.player.attack.sweep.1": sound58,
    "音效/entity.player.attack.sweep.2": sound59,
    "音效/entity.player.attack.sweep.4": sound60,
    "音效/entity.player.attack.sweep.5": sound61,
    "音效/entity.wither.shoot": sound62,
    "音效/epicfight.entity.hit.blade.1": sound63,
    "音效/epicfight.entity.hit.blunt.1": sound64,
    "音效/epicfight.entity.hit.blunt.2": sound65,
    "音效/epicfight.entity.hit.clash": sound66,
    "音效/epicfight.sfx.entity_move": sound67,
    "音效/epicfight.sfx.slam_light": sound68,
    "音效/epicfight.skill.rocket_jump": sound69,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound70,
    "音效/item.armor.equip_generic.2": sound71,
    "音效/item.armor.equip_generic.5": sound72,
    "音效/item.armor.equip_iron.3": sound73,
    "音效/item.elytra.flying": sound74,
    "音效/item.shield.block.3": sound75,
    "音效/item.trident.hit_ground.1": sound76,
    "音效/item.trident.hit_ground.2": sound77,
    "音效/item.trident.throw.1": sound78,
    "音效/item.trident.throw.2": sound79,
    "音效/诡厄巫法/goety.apostle_teleport.1": sound80,
    "音效/诡厄巫法/goety.apostle_teleport.2": sound81,
    "音效/诡厄巫法/goety.corrupt_beam_start.1": sound82,
    "音效/诡厄巫法/goety.dirt_debris.1": sound83,
    "音效/诡厄巫法/goety.fire_projectile_fly.1": sound84,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound85,
    "音效/诡厄巫法/goety.rumble.1": sound86,
    "音效/诡厄巫法/goety.rumble.2": sound87,
    "音效/诡厄巫法/goety.rumble.3": sound88,
    "音效/诡厄巫法/goety.soul_explode.1": sound89,
    "音效/诡厄巫法/goety.wall_erupt.1": sound90,
    "音效/诡厄巫法/goety.whip_swing.1": sound91,
    "音效/诡厄巫法/goety.wind_blast.1": sound92,
    "音效/诡厄巫法/goety.wraith_fire": sound93,
    "音效/酒狐不放水/ambient.nether_wastes.loop": sound94,
  },
  表: soundTable,
};
export default soundUrl;
