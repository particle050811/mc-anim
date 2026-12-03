// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/7-黄叛-死了";
import sound1 from "asset:音效/ambient.cave.9";
import sound2 from "asset:音效/block.basalt.break.5";
import sound3 from "asset:音效/block.deepslate.fall.2";
import sound4 from "asset:音效/block.deepslate_bricks.break.5";
import sound5 from "asset:音效/block.gravel.break.1";
import sound6 from "asset:音效/block.gravel.break.3";
import sound7 from "asset:音效/block.pointed_dripstone.land.2";
import sound8 from "asset:音效/block.pointed_dripstone.land.5";
import sound9 from "asset:音效/block.portal.travel";
import sound10 from "asset:音效/block.portal.trigger";
import sound11 from "asset:音效/cataclysm.remnant_shockwave";
import sound12 from "asset:音效/cataclysm.remnant_tail_slam_3";
import sound13 from "asset:音效/entity.generic.explode.4";
import sound14 from "asset:音效/entity.warden.angry.1";
import sound15 from "asset:音效/entity.warden.heartbeat.1";
import sound16 from "asset:音效/entity.warden.heartbeat.2";
import sound17 from "asset:音效/entity.warden.heartbeat.3";
import sound18 from "asset:音效/entity.warden.heartbeat.4";
import sound19 from "asset:音效/entity.warden.sonic_boom.2";
import sound20 from "asset:音效/entity.warden.sonic_charge.2";
import sound21 from "asset:音效/entity.warden.tendril_clicks.4";
import sound22 from "asset:音效/irons_spellbooks.spell.shockwave.cast";
import sound23 from "asset:音效/irons_spellbooks.spell.sonic_boom.cast";

const soundUrl: SoundUrl = {
  urls: {
    "配音/7-黄叛-死了": sound0,
    "音效/ambient.cave.9": sound1,
    "音效/block.basalt.break.5": sound2,
    "音效/block.deepslate.fall.2": sound3,
    "音效/block.deepslate_bricks.break.5": sound4,
    "音效/block.gravel.break.1": sound5,
    "音效/block.gravel.break.3": sound6,
    "音效/block.pointed_dripstone.land.2": sound7,
    "音效/block.pointed_dripstone.land.5": sound8,
    "音效/block.portal.travel": sound9,
    "音效/block.portal.trigger": sound10,
    "音效/cataclysm.remnant_shockwave": sound11,
    "音效/cataclysm.remnant_tail_slam_3": sound12,
    "音效/entity.generic.explode.4": sound13,
    "音效/entity.warden.angry.1": sound14,
    "音效/entity.warden.heartbeat.1": sound15,
    "音效/entity.warden.heartbeat.2": sound16,
    "音效/entity.warden.heartbeat.3": sound17,
    "音效/entity.warden.heartbeat.4": sound18,
    "音效/entity.warden.sonic_boom.2": sound19,
    "音效/entity.warden.sonic_charge.2": sound20,
    "音效/entity.warden.tendril_clicks.4": sound21,
    "音效/irons_spellbooks.spell.shockwave.cast": sound22,
    "音效/irons_spellbooks.spell.sonic_boom.cast": sound23,
  },
  表: soundTable,
};
export default soundUrl;
