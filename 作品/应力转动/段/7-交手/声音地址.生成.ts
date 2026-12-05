// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.amethyst_block.hit.4";
import sound1 from "asset:音效/block.amethyst_block.hit.6";
import sound2 from "asset:音效/block.anvil.land";
import sound3 from "asset:音效/block.basalt.break.1";
import sound4 from "asset:音效/block.basalt.break.3";
import sound5 from "asset:音效/block.chain.hit.3";
import sound6 from "asset:音效/block.deepslate.fall.1";
import sound7 from "asset:音效/block.deepslate.fall.2";
import sound8 from "asset:音效/block.deepslate.fall.3";
import sound9 from "asset:音效/block.deepslate.fall.5";
import sound10 from "asset:音效/block.deepslate_bricks.break.1";
import sound11 from "asset:音效/block.deepslate_bricks.break.2";
import sound12 from "asset:音效/block.deepslate_bricks.break.3";
import sound13 from "asset:音效/block.deepslate_bricks.break.4";
import sound14 from "asset:音效/block.deepslate_bricks.break.5";
import sound15 from "asset:音效/block.deepslate_bricks.break.6";
import sound16 from "asset:音效/block.deepslate_bricks.step.1";
import sound17 from "asset:音效/block.deepslate_bricks.step.2";
import sound18 from "asset:音效/block.deepslate_bricks.step.3";
import sound19 from "asset:音效/block.deepslate_bricks.step.4";
import sound20 from "asset:音效/block.deepslate_bricks.step.5";
import sound21 from "asset:音效/block.gravel.break.2";
import sound22 from "asset:音效/block.gravel.break.3";
import sound23 from "asset:音效/block.grindstone.use.2";
import sound24 from "asset:音效/block.grindstone.use.3";
import sound25 from "asset:音效/block.pointed_dripstone.land.1";
import sound26 from "asset:音效/block.pointed_dripstone.land.4";
import sound27 from "asset:音效/block.pointed_dripstone.land.5";
import sound28 from "asset:音效/block.portal.trigger";
import sound29 from "asset:音效/block.stone.break.1";
import sound30 from "asset:音效/block.stone.break.3";
import sound31 from "asset:音效/block.tuff.break.1";
import sound32 from "asset:音效/block.wool.break.1";
import sound33 from "asset:音效/block.wool.break.2";
import sound34 from "asset:音效/block.wool.break.4";
import sound35 from "asset:音效/cataclysm.heavy_smash";
import sound36 from "asset:音效/cataclysm.ignis_impact.2";
import sound37 from "asset:音效/cataclysm.monstrosityland";
import sound38 from "asset:音效/cataclysm.remnant_stomp";
import sound39 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound40 from "asset:音效/cataclysm.sword_stomp";
import sound41 from "asset:音效/efn.parry.4";
import sound42 from "asset:音效/efn.whoosh_heavy_1";
import sound43 from "asset:音效/efn.whoosh_heavy_4";
import sound44 from "asset:音效/efn.whoosh_light_2";
import sound45 from "asset:音效/efn.whoosh_light_3";
import sound46 from "asset:音效/efn.yamato_in";
import sound47 from "asset:音效/entity.creeper.hurt.3";
import sound48 from "asset:音效/entity.firework_rocket.large_blast";
import sound49 from "asset:音效/entity.generic.big_fall";
import sound50 from "asset:音效/entity.generic.explode.1";
import sound51 from "asset:音效/entity.generic.explode.2";
import sound52 from "asset:音效/entity.generic.explode.3";
import sound53 from "asset:音效/entity.generic.explode.4";
import sound54 from "asset:音效/entity.lightning_bolt.thunder.2";
import sound55 from "asset:音效/entity.player.attack.crit.3";
import sound56 from "asset:音效/entity.player.attack.knockback.1";
import sound57 from "asset:音效/entity.player.attack.strong.4";
import sound58 from "asset:音效/entity.player.attack.sweep.1";
import sound59 from "asset:音效/entity.player.attack.sweep.2";
import sound60 from "asset:音效/entity.player.attack.sweep.3";
import sound61 from "asset:音效/entity.player.attack.sweep.4";
import sound62 from "asset:音效/entity.player.attack.sweep.5";
import sound63 from "asset:音效/entity.warden.attack_impact.1";
import sound64 from "asset:音效/entity.warden.heartbeat.1";
import sound65 from "asset:音效/entity.warden.heartbeat.2";
import sound66 from "asset:音效/entity.warden.heartbeat.3";
import sound67 from "asset:音效/entity.warden.heartbeat.4";
import sound68 from "asset:音效/entity.warden.hurt.2";
import sound69 from "asset:音效/entity.warden.sonic_charge.1";
import sound70 from "asset:音效/entity.warden.step.3";
import sound71 from "asset:音效/entity.warden.step.4";
import sound72 from "asset:音效/entity.warden.tendril_clicks.2";
import sound73 from "asset:音效/entity.warden.tendril_clicks.4";
import sound74 from "asset:音效/entity.warden.tendril_clicks.5";
import sound75 from "asset:音效/entity.warden.tendril_clicks.6";
import sound76 from "asset:音效/entity.zombie.attack_iron_door.2";
import sound77 from "asset:音效/epicfight.entity.hit.blade.1";
import sound78 from "asset:音效/epicfight.entity.hit.blade.2";
import sound79 from "asset:音效/epicfight.entity.hit.blunt.3";
import sound80 from "asset:音效/epicfight.entity.hit.clash";
import sound81 from "asset:音效/epicfight.sfx.entity_move";
import sound82 from "asset:音效/epicfight.sfx.slam_light";
import sound83 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound84 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound85 from "asset:音效/irons_spellbooks.entity.dead_king.attack_slam";
import sound86 from "asset:音效/item.elytra.flying";
import sound87 from "asset:音效/item.trident.throw.1";
import sound88 from "asset:音效/item.trident.throw.2";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.amethyst_block.hit.4": sound0,
    "音效/block.amethyst_block.hit.6": sound1,
    "音效/block.anvil.land": sound2,
    "音效/block.basalt.break.1": sound3,
    "音效/block.basalt.break.3": sound4,
    "音效/block.chain.hit.3": sound5,
    "音效/block.deepslate.fall.1": sound6,
    "音效/block.deepslate.fall.2": sound7,
    "音效/block.deepslate.fall.3": sound8,
    "音效/block.deepslate.fall.5": sound9,
    "音效/block.deepslate_bricks.break.1": sound10,
    "音效/block.deepslate_bricks.break.2": sound11,
    "音效/block.deepslate_bricks.break.3": sound12,
    "音效/block.deepslate_bricks.break.4": sound13,
    "音效/block.deepslate_bricks.break.5": sound14,
    "音效/block.deepslate_bricks.break.6": sound15,
    "音效/block.deepslate_bricks.step.1": sound16,
    "音效/block.deepslate_bricks.step.2": sound17,
    "音效/block.deepslate_bricks.step.3": sound18,
    "音效/block.deepslate_bricks.step.4": sound19,
    "音效/block.deepslate_bricks.step.5": sound20,
    "音效/block.gravel.break.2": sound21,
    "音效/block.gravel.break.3": sound22,
    "音效/block.grindstone.use.2": sound23,
    "音效/block.grindstone.use.3": sound24,
    "音效/block.pointed_dripstone.land.1": sound25,
    "音效/block.pointed_dripstone.land.4": sound26,
    "音效/block.pointed_dripstone.land.5": sound27,
    "音效/block.portal.trigger": sound28,
    "音效/block.stone.break.1": sound29,
    "音效/block.stone.break.3": sound30,
    "音效/block.tuff.break.1": sound31,
    "音效/block.wool.break.1": sound32,
    "音效/block.wool.break.2": sound33,
    "音效/block.wool.break.4": sound34,
    "音效/cataclysm.heavy_smash": sound35,
    "音效/cataclysm.ignis_impact.2": sound36,
    "音效/cataclysm.monstrosityland": sound37,
    "音效/cataclysm.remnant_stomp": sound38,
    "音效/cataclysm.remnant_tail_slam_3": sound39,
    "音效/cataclysm.sword_stomp": sound40,
    "音效/efn.parry.4": sound41,
    "音效/efn.whoosh_heavy_1": sound42,
    "音效/efn.whoosh_heavy_4": sound43,
    "音效/efn.whoosh_light_2": sound44,
    "音效/efn.whoosh_light_3": sound45,
    "音效/efn.yamato_in": sound46,
    "音效/entity.creeper.hurt.3": sound47,
    "音效/entity.firework_rocket.large_blast": sound48,
    "音效/entity.generic.big_fall": sound49,
    "音效/entity.generic.explode.1": sound50,
    "音效/entity.generic.explode.2": sound51,
    "音效/entity.generic.explode.3": sound52,
    "音效/entity.generic.explode.4": sound53,
    "音效/entity.lightning_bolt.thunder.2": sound54,
    "音效/entity.player.attack.crit.3": sound55,
    "音效/entity.player.attack.knockback.1": sound56,
    "音效/entity.player.attack.strong.4": sound57,
    "音效/entity.player.attack.sweep.1": sound58,
    "音效/entity.player.attack.sweep.2": sound59,
    "音效/entity.player.attack.sweep.3": sound60,
    "音效/entity.player.attack.sweep.4": sound61,
    "音效/entity.player.attack.sweep.5": sound62,
    "音效/entity.warden.attack_impact.1": sound63,
    "音效/entity.warden.heartbeat.1": sound64,
    "音效/entity.warden.heartbeat.2": sound65,
    "音效/entity.warden.heartbeat.3": sound66,
    "音效/entity.warden.heartbeat.4": sound67,
    "音效/entity.warden.hurt.2": sound68,
    "音效/entity.warden.sonic_charge.1": sound69,
    "音效/entity.warden.step.3": sound70,
    "音效/entity.warden.step.4": sound71,
    "音效/entity.warden.tendril_clicks.2": sound72,
    "音效/entity.warden.tendril_clicks.4": sound73,
    "音效/entity.warden.tendril_clicks.5": sound74,
    "音效/entity.warden.tendril_clicks.6": sound75,
    "音效/entity.zombie.attack_iron_door.2": sound76,
    "音效/epicfight.entity.hit.blade.1": sound77,
    "音效/epicfight.entity.hit.blade.2": sound78,
    "音效/epicfight.entity.hit.blunt.3": sound79,
    "音效/epicfight.entity.hit.clash": sound80,
    "音效/epicfight.sfx.entity_move": sound81,
    "音效/epicfight.sfx.slam_light": sound82,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound83,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound84,
    "音效/irons_spellbooks.entity.dead_king.attack_slam": sound85,
    "音效/item.elytra.flying": sound86,
    "音效/item.trident.throw.1": sound87,
    "音效/item.trident.throw.2": sound88,
  },
  表: soundTable,
};
export default soundUrl;
