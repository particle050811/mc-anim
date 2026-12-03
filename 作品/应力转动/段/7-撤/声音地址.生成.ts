// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/7-刘心忠-走";
import sound1 from "asset:音效/ambient.cave.9";
import sound2 from "asset:音效/block.deepslate_bricks.break.1";
import sound3 from "asset:音效/block.gravel.break.3";
import sound4 from "asset:音效/block.sculk_sensor.clicking.1";
import sound5 from "asset:音效/block.sculk_sensor.clicking.5";
import sound6 from "asset:音效/cataclysm.remnant_stomp";
import sound7 from "asset:音效/entity.evoker.cast_spell.1";
import sound8 from "asset:音效/entity.firework_rocket.large_blast";
import sound9 from "asset:音效/entity.generic.explode.1";
import sound10 from "asset:音效/entity.generic.explode.3";
import sound11 from "asset:音效/entity.warden.heartbeat.1";
import sound12 from "asset:音效/entity.warden.heartbeat.2";
import sound13 from "asset:音效/entity.warden.heartbeat.3";
import sound14 from "asset:音效/entity.warden.heartbeat.4";
import sound15 from "asset:音效/entity.warden.roar.1";
import sound16 from "asset:音效/entity.warden.sniff.4";
import sound17 from "asset:音效/entity.warden.tendril_clicks.2";

const soundUrl: SoundUrl = {
  urls: {
    "配音/7-刘心忠-走": sound0,
    "音效/ambient.cave.9": sound1,
    "音效/block.deepslate_bricks.break.1": sound2,
    "音效/block.gravel.break.3": sound3,
    "音效/block.sculk_sensor.clicking.1": sound4,
    "音效/block.sculk_sensor.clicking.5": sound5,
    "音效/cataclysm.remnant_stomp": sound6,
    "音效/entity.evoker.cast_spell.1": sound7,
    "音效/entity.firework_rocket.large_blast": sound8,
    "音效/entity.generic.explode.1": sound9,
    "音效/entity.generic.explode.3": sound10,
    "音效/entity.warden.heartbeat.1": sound11,
    "音效/entity.warden.heartbeat.2": sound12,
    "音效/entity.warden.heartbeat.3": sound13,
    "音效/entity.warden.heartbeat.4": sound14,
    "音效/entity.warden.roar.1": sound15,
    "音效/entity.warden.sniff.4": sound16,
    "音效/entity.warden.tendril_clicks.2": sound17,
  },
  表: soundTable,
};
export default soundUrl;
