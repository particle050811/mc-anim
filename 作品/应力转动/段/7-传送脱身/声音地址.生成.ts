// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.15";
import sound1 from "asset:音效/block.basalt.break.3";
import sound2 from "asset:音效/block.deepslate.fall.5";
import sound3 from "asset:音效/block.deepslate_bricks.break.3";
import sound4 from "asset:音效/block.deepslate_bricks.break.4";
import sound5 from "asset:音效/block.deepslate_bricks.step.1";
import sound6 from "asset:音效/block.deepslate_bricks.step.3";
import sound7 from "asset:音效/block.deepslate_bricks.step.4";
import sound8 from "asset:音效/block.grindstone.use.2";
import sound9 from "asset:音效/block.pointed_dripstone.land.2";
import sound10 from "asset:音效/block.pointed_dripstone.land.3";
import sound11 from "asset:音效/block.portal.travel";
import sound12 from "asset:音效/block.portal.trigger";
import sound13 from "asset:音效/block.tuff.break.1";
import sound14 from "asset:音效/block.tuff.break.4";
import sound15 from "asset:音效/cataclysm.heavy_smash";
import sound16 from "asset:音效/cataclysm.remnant_shockwave";
import sound17 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound18 from "asset:音效/cataclysm.sword_stomp";
import sound19 from "asset:音效/entity.generic.explode.1";
import sound20 from "asset:音效/entity.lightning_bolt.thunder.2";
import sound21 from "asset:音效/entity.warden.heartbeat.1";
import sound22 from "asset:音效/entity.warden.heartbeat.2";
import sound23 from "asset:音效/entity.warden.heartbeat.3";
import sound24 from "asset:音效/entity.warden.heartbeat.4";
import sound25 from "asset:音效/entity.warden.hurt.3";
import sound26 from "asset:音效/entity.warden.sonic_boom.1";
import sound27 from "asset:音效/entity.warden.sonic_charge.1";
import sound28 from "asset:音效/entity.warden.tendril_clicks.1";
import sound29 from "asset:音效/entity.warden.tendril_clicks.2";
import sound30 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound31 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";
import sound32 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.15": sound0,
    "音效/block.basalt.break.3": sound1,
    "音效/block.deepslate.fall.5": sound2,
    "音效/block.deepslate_bricks.break.3": sound3,
    "音效/block.deepslate_bricks.break.4": sound4,
    "音效/block.deepslate_bricks.step.1": sound5,
    "音效/block.deepslate_bricks.step.3": sound6,
    "音效/block.deepslate_bricks.step.4": sound7,
    "音效/block.grindstone.use.2": sound8,
    "音效/block.pointed_dripstone.land.2": sound9,
    "音效/block.pointed_dripstone.land.3": sound10,
    "音效/block.portal.travel": sound11,
    "音效/block.portal.trigger": sound12,
    "音效/block.tuff.break.1": sound13,
    "音效/block.tuff.break.4": sound14,
    "音效/cataclysm.heavy_smash": sound15,
    "音效/cataclysm.remnant_shockwave": sound16,
    "音效/cataclysm.remnant_tail_slam_3": sound17,
    "音效/cataclysm.sword_stomp": sound18,
    "音效/entity.generic.explode.1": sound19,
    "音效/entity.lightning_bolt.thunder.2": sound20,
    "音效/entity.warden.heartbeat.1": sound21,
    "音效/entity.warden.heartbeat.2": sound22,
    "音效/entity.warden.heartbeat.3": sound23,
    "音效/entity.warden.heartbeat.4": sound24,
    "音效/entity.warden.hurt.3": sound25,
    "音效/entity.warden.sonic_boom.1": sound26,
    "音效/entity.warden.sonic_charge.1": sound27,
    "音效/entity.warden.tendril_clicks.1": sound28,
    "音效/entity.warden.tendril_clicks.2": sound29,
    "音效/irons_spellbooks.spell.shockwave.cast": sound30,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound31,
    "音效/item.elytra.flying": sound32,
  },
  表: soundTable,
};
export default soundUrl;
