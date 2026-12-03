// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/cataclysm.remnant_shockwave";
import sound1 from "asset:音效/efn.parry.1";
import sound2 from "asset:音效/entity.arrow.shoot";
import sound3 from "asset:音效/entity.illusioner.prepare_mirror";
import sound4 from "asset:音效/entity.player.attack.knockback.1";
import sound5 from "asset:音效/entity.player.attack.strong.5";
import sound6 from "asset:音效/entity.warden.emerge";
import sound7 from "asset:音效/entity.warden.heartbeat.1";
import sound8 from "asset:音效/entity.warden.heartbeat.3";
import sound9 from "asset:音效/entity.warden.heartbeat.4";
import sound10 from "asset:音效/entity.warden.hurt.3";
import sound11 from "asset:音效/entity.warden.roar.3";
import sound12 from "asset:音效/entity.warden.sniff.4";
import sound13 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound14 from "asset:音效/epicfight.entity.hit.blunt.2";
import sound15 from "asset:音效/epicfight.entity.hit.clash";
import sound16 from "asset:音效/epicfight.entity.weapon.whoosh_sharp";
import sound17 from "asset:音效/item.trident.hit.1";

const soundUrl: SoundUrl = {
  urls: {
    "音效/cataclysm.remnant_shockwave": sound0,
    "音效/efn.parry.1": sound1,
    "音效/entity.arrow.shoot": sound2,
    "音效/entity.illusioner.prepare_mirror": sound3,
    "音效/entity.player.attack.knockback.1": sound4,
    "音效/entity.player.attack.strong.5": sound5,
    "音效/entity.warden.emerge": sound6,
    "音效/entity.warden.heartbeat.1": sound7,
    "音效/entity.warden.heartbeat.3": sound8,
    "音效/entity.warden.heartbeat.4": sound9,
    "音效/entity.warden.hurt.3": sound10,
    "音效/entity.warden.roar.3": sound11,
    "音效/entity.warden.sniff.4": sound12,
    "音效/epicfight.entity.hit.blunt.1": sound13,
    "音效/epicfight.entity.hit.blunt.2": sound14,
    "音效/epicfight.entity.hit.clash": sound15,
    "音效/epicfight.entity.weapon.whoosh_sharp": sound16,
    "音效/item.trident.hit.1": sound17,
  },
  表: soundTable,
};
export default soundUrl;
