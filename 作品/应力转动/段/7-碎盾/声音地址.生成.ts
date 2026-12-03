// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.amethyst_block.break.1";
import sound1 from "asset:音效/block.amethyst_block.break.3";
import sound2 from "asset:音效/block.anvil.land";
import sound3 from "asset:音效/block.basalt.break.4";
import sound4 from "asset:音效/block.beacon.deactivate";
import sound5 from "asset:音效/block.deepslate.fall.1";
import sound6 from "asset:音效/block.deepslate.fall.2";
import sound7 from "asset:音效/block.deepslate.fall.4";
import sound8 from "asset:音效/block.deepslate.fall.5";
import sound9 from "asset:音效/block.deepslate.fall.6";
import sound10 from "asset:音效/block.deepslate_bricks.break.4";
import sound11 from "asset:音效/block.deepslate_bricks.break.6";
import sound12 from "asset:音效/block.glass.break.2";
import sound13 from "asset:音效/block.gravel.break.1";
import sound14 from "asset:音效/block.gravel.break.2";
import sound15 from "asset:音效/block.gravel.break.3";
import sound16 from "asset:音效/block.pointed_dripstone.land.1";
import sound17 from "asset:音效/block.pointed_dripstone.land.2";
import sound18 from "asset:音效/block.pointed_dripstone.land.5";
import sound19 from "asset:音效/block.stone.break.1";
import sound20 from "asset:音效/block.stone.break.2";
import sound21 from "asset:音效/block.tuff.break.1";
import sound22 from "asset:音效/block.tuff.break.2";
import sound23 from "asset:音效/block.tuff.break.3";
import sound24 from "asset:音效/block.tuff.break.4";
import sound25 from "asset:音效/cataclysm.heavy_smash";
import sound26 from "asset:音效/cataclysm.ignis_impact.1";
import sound27 from "asset:音效/cataclysm.ignis_shield_break.3";
import sound28 from "asset:音效/cataclysm.monstrosityland";
import sound29 from "asset:音效/cataclysm.remnant_stomp";
import sound30 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound31 from "asset:音效/cataclysm.sword_stomp";
import sound32 from "asset:音效/entity.evoker.cast_spell.1";
import sound33 from "asset:音效/entity.firework_rocket.large_blast";
import sound34 from "asset:音效/entity.generic.big_fall";
import sound35 from "asset:音效/entity.generic.explode.1";
import sound36 from "asset:音效/entity.generic.explode.4";
import sound37 from "asset:音效/entity.illusioner.prepare_mirror";
import sound38 from "asset:音效/entity.lightning_bolt.thunder.3";
import sound39 from "asset:音效/entity.player.attack.crit.1";
import sound40 from "asset:音效/entity.warden.angry.6";
import sound41 from "asset:音效/entity.warden.attack_impact.1";
import sound42 from "asset:音效/entity.warden.attack_impact.2";
import sound43 from "asset:音效/entity.warden.heartbeat.1";
import sound44 from "asset:音效/entity.warden.heartbeat.2";
import sound45 from "asset:音效/entity.warden.heartbeat.3";
import sound46 from "asset:音效/entity.warden.heartbeat.4";
import sound47 from "asset:音效/entity.warden.roar.5";
import sound48 from "asset:音效/entity.warden.step.2";
import sound49 from "asset:音效/entity.warden.step.3";
import sound50 from "asset:音效/entity.zombie.attack_iron_door.1";
import sound51 from "asset:音效/epicfight.sfx.slam_light";
import sound52 from "asset:音效/irons_spellbooks.entity.dead_king.attack_slam";
import sound53 from "asset:音效/irons_spellbooks.force_impact";
import sound54 from "asset:音效/item.shield.break";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.amethyst_block.break.1": sound0,
    "音效/block.amethyst_block.break.3": sound1,
    "音效/block.anvil.land": sound2,
    "音效/block.basalt.break.4": sound3,
    "音效/block.beacon.deactivate": sound4,
    "音效/block.deepslate.fall.1": sound5,
    "音效/block.deepslate.fall.2": sound6,
    "音效/block.deepslate.fall.4": sound7,
    "音效/block.deepslate.fall.5": sound8,
    "音效/block.deepslate.fall.6": sound9,
    "音效/block.deepslate_bricks.break.4": sound10,
    "音效/block.deepslate_bricks.break.6": sound11,
    "音效/block.glass.break.2": sound12,
    "音效/block.gravel.break.1": sound13,
    "音效/block.gravel.break.2": sound14,
    "音效/block.gravel.break.3": sound15,
    "音效/block.pointed_dripstone.land.1": sound16,
    "音效/block.pointed_dripstone.land.2": sound17,
    "音效/block.pointed_dripstone.land.5": sound18,
    "音效/block.stone.break.1": sound19,
    "音效/block.stone.break.2": sound20,
    "音效/block.tuff.break.1": sound21,
    "音效/block.tuff.break.2": sound22,
    "音效/block.tuff.break.3": sound23,
    "音效/block.tuff.break.4": sound24,
    "音效/cataclysm.heavy_smash": sound25,
    "音效/cataclysm.ignis_impact.1": sound26,
    "音效/cataclysm.ignis_shield_break.3": sound27,
    "音效/cataclysm.monstrosityland": sound28,
    "音效/cataclysm.remnant_stomp": sound29,
    "音效/cataclysm.remnant_tail_slam_3": sound30,
    "音效/cataclysm.sword_stomp": sound31,
    "音效/entity.evoker.cast_spell.1": sound32,
    "音效/entity.firework_rocket.large_blast": sound33,
    "音效/entity.generic.big_fall": sound34,
    "音效/entity.generic.explode.1": sound35,
    "音效/entity.generic.explode.4": sound36,
    "音效/entity.illusioner.prepare_mirror": sound37,
    "音效/entity.lightning_bolt.thunder.3": sound38,
    "音效/entity.player.attack.crit.1": sound39,
    "音效/entity.warden.angry.6": sound40,
    "音效/entity.warden.attack_impact.1": sound41,
    "音效/entity.warden.attack_impact.2": sound42,
    "音效/entity.warden.heartbeat.1": sound43,
    "音效/entity.warden.heartbeat.2": sound44,
    "音效/entity.warden.heartbeat.3": sound45,
    "音效/entity.warden.heartbeat.4": sound46,
    "音效/entity.warden.roar.5": sound47,
    "音效/entity.warden.step.2": sound48,
    "音效/entity.warden.step.3": sound49,
    "音效/entity.zombie.attack_iron_door.1": sound50,
    "音效/epicfight.sfx.slam_light": sound51,
    "音效/irons_spellbooks.entity.dead_king.attack_slam": sound52,
    "音效/irons_spellbooks.force_impact": sound53,
    "音效/item.shield.break": sound54,
  },
  表: soundTable,
};
export default soundUrl;
