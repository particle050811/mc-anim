// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/7-李樱-找到了";
import sound1 from "asset:音效/block.chest.close.3";
import sound2 from "asset:音效/block.chest.open";
import sound3 from "asset:音效/block.deepslate_bricks.break.3";
import sound4 from "asset:音效/block.deepslate_bricks.break.4";
import sound5 from "asset:音效/block.wool.place.1";
import sound6 from "asset:音效/block.wool.place.2";
import sound7 from "asset:音效/block.wool.place.3";
import sound8 from "asset:音效/block.wool.place.4";
import sound9 from "asset:音效/efn.whoosh_heavy_1";
import sound10 from "asset:音效/efn.whoosh_heavy_3";
import sound11 from "asset:音效/entity.generic.big_fall";
import sound12 from "asset:音效/entity.generic.explode.2";
import sound13 from "asset:音效/entity.warden.angry.5";
import sound14 from "asset:音效/entity.warden.heartbeat.3";
import sound15 from "asset:音效/entity.warden.heartbeat.4";
import sound16 from "asset:音效/epicfight.skill.rocket_jump";
import sound17 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "配音/7-李樱-找到了": sound0,
    "音效/block.chest.close.3": sound1,
    "音效/block.chest.open": sound2,
    "音效/block.deepslate_bricks.break.3": sound3,
    "音效/block.deepslate_bricks.break.4": sound4,
    "音效/block.wool.place.1": sound5,
    "音效/block.wool.place.2": sound6,
    "音效/block.wool.place.3": sound7,
    "音效/block.wool.place.4": sound8,
    "音效/efn.whoosh_heavy_1": sound9,
    "音效/efn.whoosh_heavy_3": sound10,
    "音效/entity.generic.big_fall": sound11,
    "音效/entity.generic.explode.2": sound12,
    "音效/entity.warden.angry.5": sound13,
    "音效/entity.warden.heartbeat.3": sound14,
    "音效/entity.warden.heartbeat.4": sound15,
    "音效/epicfight.skill.rocket_jump": sound16,
    "音效/item.elytra.flying": sound17,
  },
  表: soundTable,
};
export default soundUrl;
