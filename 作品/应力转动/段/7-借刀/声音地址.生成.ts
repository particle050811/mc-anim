// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配音/7-刘心忠-你射它干什么";
import sound1 from "asset:配音/7-黄叛-先拿下他";
import sound2 from "asset:配音/7-黄叛-我射的是他";
import sound3 from "asset:音效/efn.parry.1";
import sound4 from "asset:音效/entity.arrow.hit.3";
import sound5 from "asset:音效/entity.arrow.shoot";
import sound6 from "asset:音效/entity.warden.emerge";
import sound7 from "asset:音效/entity.warden.heartbeat.1";
import sound8 from "asset:音效/entity.warden.heartbeat.2";
import sound9 from "asset:音效/entity.warden.heartbeat.3";
import sound10 from "asset:音效/entity.warden.hurt.4";
import sound11 from "asset:音效/entity.warden.roar.2";
import sound12 from "asset:音效/entity.warden.sniff.1";
import sound13 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound14 from "asset:音效/epicfight.entity.hit.clash";
import sound15 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound16 from "asset:音效/item.trident.hit.2";

const soundUrl: SoundUrl = {
  urls: {
    "配音/7-刘心忠-你射它干什么": sound0,
    "配音/7-黄叛-先拿下他": sound1,
    "配音/7-黄叛-我射的是他": sound2,
    "音效/efn.parry.1": sound3,
    "音效/entity.arrow.hit.3": sound4,
    "音效/entity.arrow.shoot": sound5,
    "音效/entity.warden.emerge": sound6,
    "音效/entity.warden.heartbeat.1": sound7,
    "音效/entity.warden.heartbeat.2": sound8,
    "音效/entity.warden.heartbeat.3": sound9,
    "音效/entity.warden.hurt.4": sound10,
    "音效/entity.warden.roar.2": sound11,
    "音效/entity.warden.sniff.1": sound12,
    "音效/epicfight.entity.hit.blunt.1": sound13,
    "音效/epicfight.entity.hit.clash": sound14,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound15,
    "音效/item.trident.hit.2": sound16,
  },
  表: soundTable,
};
export default soundUrl;
