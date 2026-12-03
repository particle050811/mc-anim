// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/block.sculk_sensor.clicking_stop.5";
import sound1 from "asset:音效/block.sculk_shrieker.shriek.5";
import sound2 from "asset:音效/block.wool.break.1";
import sound3 from "asset:音效/block.wool.break.3";
import sound4 from "asset:音效/entity.warden.emerge";
import sound5 from "asset:音效/entity.warden.heartbeat.1";
import sound6 from "asset:音效/entity.warden.heartbeat.3";
import sound7 from "asset:音效/entity.warden.heartbeat.4";
import sound8 from "asset:音效/entity.warden.tendril_clicks.1";
import sound9 from "asset:音效/entity.warden.tendril_clicks.4";
import sound10 from "asset:音效/entity.warden.tendril_clicks.5";
import sound11 from "asset:音效/entity.warden.tendril_clicks.6";

const soundUrl: SoundUrl = {
  urls: {
    "音效/block.sculk_sensor.clicking_stop.5": sound0,
    "音效/block.sculk_shrieker.shriek.5": sound1,
    "音效/block.wool.break.1": sound2,
    "音效/block.wool.break.3": sound3,
    "音效/entity.warden.emerge": sound4,
    "音效/entity.warden.heartbeat.1": sound5,
    "音效/entity.warden.heartbeat.3": sound6,
    "音效/entity.warden.heartbeat.4": sound7,
    "音效/entity.warden.tendril_clicks.1": sound8,
    "音效/entity.warden.tendril_clicks.4": sound9,
    "音效/entity.warden.tendril_clicks.5": sound10,
    "音效/entity.warden.tendril_clicks.6": sound11,
  },
  表: soundTable,
};
export default soundUrl;
