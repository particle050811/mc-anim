// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.amethyst_block.break.3";
import sound1 from "asset:音效/block.amethyst_block.break.4";
import sound2 from "asset:音效/block.amethyst_block.hit.10";
import sound3 from "asset:音效/block.amethyst_block.hit.8";
import sound4 from "asset:音效/block.anvil.land";
import sound5 from "asset:音效/block.basalt.break.3";
import sound6 from "asset:音效/block.basalt.break.5";
import sound7 from "asset:音效/block.beacon.deactivate";
import sound8 from "asset:音效/block.deepslate.fall.1";
import sound9 from "asset:音效/block.deepslate.fall.2";
import sound10 from "asset:音效/block.deepslate.fall.3";
import sound11 from "asset:音效/block.deepslate.fall.4";
import sound12 from "asset:音效/block.deepslate.fall.5";
import sound13 from "asset:音效/block.deepslate_bricks.break.1";
import sound14 from "asset:音效/block.deepslate_bricks.break.2";
import sound15 from "asset:音效/block.deepslate_bricks.break.3";
import sound16 from "asset:音效/block.deepslate_bricks.break.4";
import sound17 from "asset:音效/block.deepslate_bricks.break.6";
import sound18 from "asset:音效/block.deepslate_bricks.step.1";
import sound19 from "asset:音效/block.deepslate_bricks.step.2";
import sound20 from "asset:音效/block.deepslate_bricks.step.3";
import sound21 from "asset:音效/block.deepslate_bricks.step.4";
import sound22 from "asset:音效/block.deepslate_bricks.step.5";
import sound23 from "asset:音效/block.glass.break.1";
import sound24 from "asset:音效/block.gravel.break.1";
import sound25 from "asset:音效/block.gravel.break.2";
import sound26 from "asset:音效/block.gravel.break.3";
import sound27 from "asset:音效/block.gravel.break.4";
import sound28 from "asset:音效/block.pointed_dripstone.land.1";
import sound29 from "asset:音效/block.pointed_dripstone.land.3";
import sound30 from "asset:音效/block.pointed_dripstone.land.4";
import sound31 from "asset:音效/block.pointed_dripstone.land.5";
import sound32 from "asset:音效/block.stone.break.1";
import sound33 from "asset:音效/block.stone.break.2";
import sound34 from "asset:音效/block.stone.break.3";
import sound35 from "asset:音效/block.stone.break.4";
import sound36 from "asset:音效/block.tuff.break.1";
import sound37 from "asset:音效/block.tuff.break.2";
import sound38 from "asset:音效/block.tuff.break.3";
import sound39 from "asset:音效/block.tuff.break.4";
import sound40 from "asset:音效/block.wool.break.3";
import sound41 from "asset:音效/cataclysm.heavy_smash";
import sound42 from "asset:音效/cataclysm.ignis_impact.2";
import sound43 from "asset:音效/cataclysm.ignis_impact.3";
import sound44 from "asset:音效/cataclysm.ignis_shield_break.3";
import sound45 from "asset:音效/cataclysm.monstrosityland";
import sound46 from "asset:音效/cataclysm.remnant_shockwave";
import sound47 from "asset:音效/cataclysm.remnant_stomp";
import sound48 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound49 from "asset:音效/cataclysm.sword_stomp";
import sound50 from "asset:音效/efn.whoosh_heavy_1";
import sound51 from "asset:音效/efn.whoosh_heavy_2";
import sound52 from "asset:音效/efn.whoosh_light_1";
import sound53 from "asset:音效/efn.whoosh_light_2";
import sound54 from "asset:音效/efn.whoosh_light_4";
import sound55 from "asset:音效/entity.firework_rocket.large_blast";
import sound56 from "asset:音效/entity.generic.big_fall";
import sound57 from "asset:音效/entity.generic.explode.1";
import sound58 from "asset:音效/entity.generic.explode.2";
import sound59 from "asset:音效/entity.generic.explode.3";
import sound60 from "asset:音效/entity.generic.explode.4";
import sound61 from "asset:音效/entity.illusioner.prepare_mirror";
import sound62 from "asset:音效/entity.lightning_bolt.thunder.2";
import sound63 from "asset:音效/entity.player.attack.crit.2";
import sound64 from "asset:音效/entity.player.attack.knockback.4";
import sound65 from "asset:音效/entity.player.attack.strong.4";
import sound66 from "asset:音效/entity.warden.attack_impact.1";
import sound67 from "asset:音效/entity.warden.emerge";
import sound68 from "asset:音效/entity.warden.heartbeat.1";
import sound69 from "asset:音效/entity.warden.heartbeat.2";
import sound70 from "asset:音效/entity.warden.heartbeat.3";
import sound71 from "asset:音效/entity.warden.heartbeat.4";
import sound72 from "asset:音效/entity.warden.hurt.2";
import sound73 from "asset:音效/entity.warden.roar.3";
import sound74 from "asset:音效/entity.warden.sonic_boom.4";
import sound75 from "asset:音效/entity.warden.sonic_charge.4";
import sound76 from "asset:音效/entity.warden.step.2";
import sound77 from "asset:音效/entity.warden.step.3";
import sound78 from "asset:音效/entity.warden.tendril_clicks.1";
import sound79 from "asset:音效/entity.warden.tendril_clicks.3";
import sound80 from "asset:音效/entity.warden.tendril_clicks.4";
import sound81 from "asset:音效/entity.warden.tendril_clicks.5";
import sound82 from "asset:音效/entity.warden.tendril_clicks.6";
import sound83 from "asset:音效/entity.zombie.attack_iron_door.3";
import sound84 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound85 from "asset:音效/epicfight.sfx.slam_light";
import sound86 from "asset:音效/epicfight.skill.rocket_jump";
import sound87 from "asset:音效/irons_spellbooks.entity.dead_king.attack_slam";
import sound88 from "asset:音效/irons_spellbooks.force_impact";
import sound89 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound90 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";
import sound91 from "asset:音效/item.armor.equip_generic.3";
import sound92 from "asset:音效/item.elytra.flying";
import sound93 from "asset:音效/item.shield.break";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.amethyst_block.break.3": sound0,
    "音效/block.amethyst_block.break.4": sound1,
    "音效/block.amethyst_block.hit.10": sound2,
    "音效/block.amethyst_block.hit.8": sound3,
    "音效/block.anvil.land": sound4,
    "音效/block.basalt.break.3": sound5,
    "音效/block.basalt.break.5": sound6,
    "音效/block.beacon.deactivate": sound7,
    "音效/block.deepslate.fall.1": sound8,
    "音效/block.deepslate.fall.2": sound9,
    "音效/block.deepslate.fall.3": sound10,
    "音效/block.deepslate.fall.4": sound11,
    "音效/block.deepslate.fall.5": sound12,
    "音效/block.deepslate_bricks.break.1": sound13,
    "音效/block.deepslate_bricks.break.2": sound14,
    "音效/block.deepslate_bricks.break.3": sound15,
    "音效/block.deepslate_bricks.break.4": sound16,
    "音效/block.deepslate_bricks.break.6": sound17,
    "音效/block.deepslate_bricks.step.1": sound18,
    "音效/block.deepslate_bricks.step.2": sound19,
    "音效/block.deepslate_bricks.step.3": sound20,
    "音效/block.deepslate_bricks.step.4": sound21,
    "音效/block.deepslate_bricks.step.5": sound22,
    "音效/block.glass.break.1": sound23,
    "音效/block.gravel.break.1": sound24,
    "音效/block.gravel.break.2": sound25,
    "音效/block.gravel.break.3": sound26,
    "音效/block.gravel.break.4": sound27,
    "音效/block.pointed_dripstone.land.1": sound28,
    "音效/block.pointed_dripstone.land.3": sound29,
    "音效/block.pointed_dripstone.land.4": sound30,
    "音效/block.pointed_dripstone.land.5": sound31,
    "音效/block.stone.break.1": sound32,
    "音效/block.stone.break.2": sound33,
    "音效/block.stone.break.3": sound34,
    "音效/block.stone.break.4": sound35,
    "音效/block.tuff.break.1": sound36,
    "音效/block.tuff.break.2": sound37,
    "音效/block.tuff.break.3": sound38,
    "音效/block.tuff.break.4": sound39,
    "音效/block.wool.break.3": sound40,
    "音效/cataclysm.heavy_smash": sound41,
    "音效/cataclysm.ignis_impact.2": sound42,
    "音效/cataclysm.ignis_impact.3": sound43,
    "音效/cataclysm.ignis_shield_break.3": sound44,
    "音效/cataclysm.monstrosityland": sound45,
    "音效/cataclysm.remnant_shockwave": sound46,
    "音效/cataclysm.remnant_stomp": sound47,
    "音效/cataclysm.remnant_tail_slam_3": sound48,
    "音效/cataclysm.sword_stomp": sound49,
    "音效/efn.whoosh_heavy_1": sound50,
    "音效/efn.whoosh_heavy_2": sound51,
    "音效/efn.whoosh_light_1": sound52,
    "音效/efn.whoosh_light_2": sound53,
    "音效/efn.whoosh_light_4": sound54,
    "音效/entity.firework_rocket.large_blast": sound55,
    "音效/entity.generic.big_fall": sound56,
    "音效/entity.generic.explode.1": sound57,
    "音效/entity.generic.explode.2": sound58,
    "音效/entity.generic.explode.3": sound59,
    "音效/entity.generic.explode.4": sound60,
    "音效/entity.illusioner.prepare_mirror": sound61,
    "音效/entity.lightning_bolt.thunder.2": sound62,
    "音效/entity.player.attack.crit.2": sound63,
    "音效/entity.player.attack.knockback.4": sound64,
    "音效/entity.player.attack.strong.4": sound65,
    "音效/entity.warden.attack_impact.1": sound66,
    "音效/entity.warden.emerge": sound67,
    "音效/entity.warden.heartbeat.1": sound68,
    "音效/entity.warden.heartbeat.2": sound69,
    "音效/entity.warden.heartbeat.3": sound70,
    "音效/entity.warden.heartbeat.4": sound71,
    "音效/entity.warden.hurt.2": sound72,
    "音效/entity.warden.roar.3": sound73,
    "音效/entity.warden.sonic_boom.4": sound74,
    "音效/entity.warden.sonic_charge.4": sound75,
    "音效/entity.warden.step.2": sound76,
    "音效/entity.warden.step.3": sound77,
    "音效/entity.warden.tendril_clicks.1": sound78,
    "音效/entity.warden.tendril_clicks.3": sound79,
    "音效/entity.warden.tendril_clicks.4": sound80,
    "音效/entity.warden.tendril_clicks.5": sound81,
    "音效/entity.warden.tendril_clicks.6": sound82,
    "音效/entity.zombie.attack_iron_door.3": sound83,
    "音效/epicfight.entity.hit.blunt.2": sound84,
    "音效/epicfight.sfx.slam_light": sound85,
    "音效/epicfight.skill.rocket_jump": sound86,
    "音效/irons_spellbooks.entity.dead_king.attack_slam": sound87,
    "音效/irons_spellbooks.force_impact": sound88,
    "音效/irons_spellbooks.spell.shockwave.cast": sound89,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound90,
    "音效/item.armor.equip_generic.3": sound91,
    "音效/item.elytra.flying": sound92,
    "音效/item.shield.break": sound93,
  },
  表: soundTable,
};
export default soundUrl;
