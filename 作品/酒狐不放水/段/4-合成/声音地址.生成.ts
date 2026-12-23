// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.lever.click";
import sound2 from "asset:音效/entity.blaze.burn";
import sound3 from "asset:音效/entity.blaze.shoot";
import sound4 from "asset:音效/entity.drowned.shoot.1";
import sound5 from "asset:音效/entity.generic.explode.1";
import sound6 from "asset:音效/entity.ghast.shoot";
import sound7 from "asset:音效/entity.warden.heartbeat.4";
import sound8 from "asset:音效/item.trident.hit.1";
import sound9 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound10 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound11 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound12 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound13 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.lever.click": sound1,
    "音效/entity.blaze.burn": sound2,
    "音效/entity.blaze.shoot": sound3,
    "音效/entity.drowned.shoot.1": sound4,
    "音效/entity.generic.explode.1": sound5,
    "音效/entity.ghast.shoot": sound6,
    "音效/entity.warden.heartbeat.4": sound7,
    "音效/item.trident.hit.1": sound8,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound9,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound10,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound11,
    "音效/诡厄巫法/goety.ice_spike_cast": sound12,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound13,
  },
  表: soundTable,
};
export default soundUrl;
