// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.chest.close.3";
import sound1 from "asset:音效/block.chest.open";
import sound2 from "asset:音效/block.deepslate_bricks.break.2";
import sound3 from "asset:音效/block.deepslate_bricks.break.5";
import sound4 from "asset:音效/block.wool.place.1";
import sound5 from "asset:音效/block.wool.place.2";
import sound6 from "asset:音效/block.wool.place.3";
import sound7 from "asset:音效/block.wool.place.4";
import sound8 from "asset:音效/efn.whoosh_heavy_1";
import sound9 from "asset:音效/efn.whoosh_heavy_4";
import sound10 from "asset:音效/entity.generic.big_fall";
import sound11 from "asset:音效/entity.warden.angry.6";
import sound12 from "asset:音效/entity.warden.heartbeat.4";
import sound13 from "asset:音效/epicfight.skill.rocket_jump";
import sound14 from "asset:音效/item.elytra.flying";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.chest.close.3": sound0,
    "音效/block.chest.open": sound1,
    "音效/block.deepslate_bricks.break.2": sound2,
    "音效/block.deepslate_bricks.break.5": sound3,
    "音效/block.wool.place.1": sound4,
    "音效/block.wool.place.2": sound5,
    "音效/block.wool.place.3": sound6,
    "音效/block.wool.place.4": sound7,
    "音效/efn.whoosh_heavy_1": sound8,
    "音效/efn.whoosh_heavy_4": sound9,
    "音效/entity.generic.big_fall": sound10,
    "音效/entity.warden.angry.6": sound11,
    "音效/entity.warden.heartbeat.4": sound12,
    "音效/epicfight.skill.rocket_jump": sound13,
    "音效/item.elytra.flying": sound14,
  },
  表: soundTable,
};
export default soundUrl;
