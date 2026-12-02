// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.12";
import sound1 from "asset:音效/block.deepslate.fall.1";
import sound2 from "asset:音效/block.deepslate.fall.6";
import sound3 from "asset:音效/block.deepslate_bricks.break.4";
import sound4 from "asset:音效/block.pointed_dripstone.land.1";
import sound5 from "asset:音效/block.pointed_dripstone.land.3";
import sound6 from "asset:音效/block.portal.travel";
import sound7 from "asset:音效/block.sculk_sensor.clicking.1";
import sound8 from "asset:音效/block.sculk_sensor.clicking.2";
import sound9 from "asset:音效/block.tuff.break.1";
import sound10 from "asset:音效/cataclysm.remnant_stomp";
import sound11 from "asset:音效/entity.evoker.cast_spell.1";
import sound12 from "asset:音效/entity.firework_rocket.large_blast";
import sound13 from "asset:音效/entity.generic.explode.1";
import sound14 from "asset:音效/entity.generic.explode.2";
import sound15 from "asset:音效/entity.warden.heartbeat.1";
import sound16 from "asset:音效/entity.warden.heartbeat.2";
import sound17 from "asset:音效/entity.warden.heartbeat.3";
import sound18 from "asset:音效/entity.warden.heartbeat.4";
import sound19 from "asset:音效/entity.warden.roar.5";
import sound20 from "asset:音效/entity.warden.sniff.3";
import sound21 from "asset:音效/entity.warden.tendril_clicks.2";
import sound22 from "asset:音效/entity.warden.tendril_clicks.3";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.12": sound0,
    "音效/block.deepslate.fall.1": sound1,
    "音效/block.deepslate.fall.6": sound2,
    "音效/block.deepslate_bricks.break.4": sound3,
    "音效/block.pointed_dripstone.land.1": sound4,
    "音效/block.pointed_dripstone.land.3": sound5,
    "音效/block.portal.travel": sound6,
    "音效/block.sculk_sensor.clicking.1": sound7,
    "音效/block.sculk_sensor.clicking.2": sound8,
    "音效/block.tuff.break.1": sound9,
    "音效/cataclysm.remnant_stomp": sound10,
    "音效/entity.evoker.cast_spell.1": sound11,
    "音效/entity.firework_rocket.large_blast": sound12,
    "音效/entity.generic.explode.1": sound13,
    "音效/entity.generic.explode.2": sound14,
    "音效/entity.warden.heartbeat.1": sound15,
    "音效/entity.warden.heartbeat.2": sound16,
    "音效/entity.warden.heartbeat.3": sound17,
    "音效/entity.warden.heartbeat.4": sound18,
    "音效/entity.warden.roar.5": sound19,
    "音效/entity.warden.sniff.3": sound20,
    "音效/entity.warden.tendril_clicks.2": sound21,
    "音效/entity.warden.tendril_clicks.3": sound22,
  },
  表: soundTable,
};
export default soundUrl;
