// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.chest.close.3";
import sound1 from "asset:音效/block.chest.open";
import sound2 from "asset:音效/block.deepslate.fall.1";
import sound3 from "asset:音效/block.deepslate.fall.2";
import sound4 from "asset:音效/block.deepslate.fall.3";
import sound5 from "asset:音效/block.deepslate.fall.4";
import sound6 from "asset:音效/block.deepslate.fall.5";
import sound7 from "asset:音效/block.deepslate.fall.6";
import sound8 from "asset:音效/block.deepslate_bricks.break.1";
import sound9 from "asset:音效/block.deepslate_bricks.break.2";
import sound10 from "asset:音效/block.deepslate_bricks.break.3";
import sound11 from "asset:音效/block.deepslate_bricks.break.4";
import sound12 from "asset:音效/block.deepslate_bricks.step.2";
import sound13 from "asset:音效/block.gravel.break.1";
import sound14 from "asset:音效/block.gravel.break.2";
import sound15 from "asset:音效/block.gravel.break.4";
import sound16 from "asset:音效/block.grindstone.use.1";
import sound17 from "asset:音效/block.pointed_dripstone.land.4";
import sound18 from "asset:音效/block.stone.break.1";
import sound19 from "asset:音效/block.stone.break.3";
import sound20 from "asset:音效/block.tuff.break.1";
import sound21 from "asset:音效/block.tuff.break.2";
import sound22 from "asset:音效/cataclysm.monstrosityland";
import sound23 from "asset:音效/cataclysm.remnant_stomp";
import sound24 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound25 from "asset:音效/efn.whoosh_heavy_2";
import sound26 from "asset:音效/efn.whoosh_heavy_4";
import sound27 from "asset:音效/efn.whoosh_light_2";
import sound28 from "asset:音效/efn.whoosh_light_3";
import sound29 from "asset:音效/entity.firework_rocket.large_blast";
import sound30 from "asset:音效/entity.generic.big_fall";
import sound31 from "asset:音效/entity.generic.explode.1";
import sound32 from "asset:音效/entity.generic.explode.2";
import sound33 from "asset:音效/entity.generic.explode.4";
import sound34 from "asset:音效/entity.warden.angry.6";
import sound35 from "asset:音效/entity.warden.heartbeat.1";
import sound36 from "asset:音效/entity.warden.heartbeat.4";
import sound37 from "asset:音效/entity.warden.roar.3";
import sound38 from "asset:音效/entity.warden.sonic_boom.4";
import sound39 from "asset:音效/entity.warden.tendril_clicks.3";
import sound40 from "asset:音效/epicfight.sfx.slam_light";
import sound41 from "asset:音效/epicfight.skill.rocket_jump";
import sound42 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound43 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";
import sound44 from "asset:音效/item.armor.equip_generic.2";
import sound45 from "asset:音效/item.book.page_turn.3";
import sound46 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.chest.close.3": sound0,
    "音效/block.chest.open": sound1,
    "音效/block.deepslate.fall.1": sound2,
    "音效/block.deepslate.fall.2": sound3,
    "音效/block.deepslate.fall.3": sound4,
    "音效/block.deepslate.fall.4": sound5,
    "音效/block.deepslate.fall.5": sound6,
    "音效/block.deepslate.fall.6": sound7,
    "音效/block.deepslate_bricks.break.1": sound8,
    "音效/block.deepslate_bricks.break.2": sound9,
    "音效/block.deepslate_bricks.break.3": sound10,
    "音效/block.deepslate_bricks.break.4": sound11,
    "音效/block.deepslate_bricks.step.2": sound12,
    "音效/block.gravel.break.1": sound13,
    "音效/block.gravel.break.2": sound14,
    "音效/block.gravel.break.4": sound15,
    "音效/block.grindstone.use.1": sound16,
    "音效/block.pointed_dripstone.land.4": sound17,
    "音效/block.stone.break.1": sound18,
    "音效/block.stone.break.3": sound19,
    "音效/block.tuff.break.1": sound20,
    "音效/block.tuff.break.2": sound21,
    "音效/cataclysm.monstrosityland": sound22,
    "音效/cataclysm.remnant_stomp": sound23,
    "音效/cataclysm.remnant_tail_slam_3": sound24,
    "音效/efn.whoosh_heavy_2": sound25,
    "音效/efn.whoosh_heavy_4": sound26,
    "音效/efn.whoosh_light_2": sound27,
    "音效/efn.whoosh_light_3": sound28,
    "音效/entity.firework_rocket.large_blast": sound29,
    "音效/entity.generic.big_fall": sound30,
    "音效/entity.generic.explode.1": sound31,
    "音效/entity.generic.explode.2": sound32,
    "音效/entity.generic.explode.4": sound33,
    "音效/entity.warden.angry.6": sound34,
    "音效/entity.warden.heartbeat.1": sound35,
    "音效/entity.warden.heartbeat.4": sound36,
    "音效/entity.warden.roar.3": sound37,
    "音效/entity.warden.sonic_boom.4": sound38,
    "音效/entity.warden.tendril_clicks.3": sound39,
    "音效/epicfight.sfx.slam_light": sound40,
    "音效/epicfight.skill.rocket_jump": sound41,
    "音效/irons_spellbooks.spell.shockwave.cast": sound42,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound43,
    "音效/item.armor.equip_generic.2": sound44,
    "音效/item.book.page_turn.3": sound45,
    "音效/item.elytra.flying": sound46,
  },
  表: soundTable,
};
export default soundUrl;
