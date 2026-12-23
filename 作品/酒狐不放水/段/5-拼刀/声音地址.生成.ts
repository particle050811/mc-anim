// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/entity.arrow.shoot";
import sound2 from "asset:音效/entity.blaze.ambient.2";
import sound3 from "asset:音效/entity.blaze.burn";
import sound4 from "asset:音效/entity.blaze.shoot";
import sound5 from "asset:音效/entity.drowned.shoot.1";
import sound6 from "asset:音效/entity.generic.explode.1";
import sound7 from "asset:音效/entity.ghast.shoot";
import sound8 from "asset:音效/entity.wither.shoot";
import sound9 from "asset:音效/item.crossbow.loading_middle.6";
import sound10 from "asset:音效/item.trident.hit.1";
import sound11 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound12 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound13 from "asset:音效/诡厄巫法/goety.cast_spell.1";
import sound14 from "asset:音效/诡厄巫法/goety.cast_spell.2";
import sound15 from "asset:音效/诡厄巫法/goety.cast_spell.3";
import sound16 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.1";
import sound17 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound18 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.3";
import sound19 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound20 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound21 from "asset:音效/诡厄巫法/goety.soul_bolt_cast";
import sound22 from "asset:音效/诡厄巫法/goety.teleport_orb_throw";
import sound23 from "asset:音效/诡厄巫法/goety.vex_vapor.1";
import sound24 from "asset:音效/诡厄巫法/goety.void_prepare_spell.1";
import sound25 from "asset:音效/诡厄巫法/goety.void_prepare_spell.3";
import sound26 from "asset:音效/诡厄巫法/goety.void_prepare_spell.4";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/entity.arrow.shoot": sound1,
    "音效/entity.blaze.ambient.2": sound2,
    "音效/entity.blaze.burn": sound3,
    "音效/entity.blaze.shoot": sound4,
    "音效/entity.drowned.shoot.1": sound5,
    "音效/entity.generic.explode.1": sound6,
    "音效/entity.ghast.shoot": sound7,
    "音效/entity.wither.shoot": sound8,
    "音效/item.crossbow.loading_middle.6": sound9,
    "音效/item.trident.hit.1": sound10,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound11,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound12,
    "音效/诡厄巫法/goety.cast_spell.1": sound13,
    "音效/诡厄巫法/goety.cast_spell.2": sound14,
    "音效/诡厄巫法/goety.cast_spell.3": sound15,
    "音效/诡厄巫法/goety.frost_prepare_spell.1": sound16,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound17,
    "音效/诡厄巫法/goety.frost_prepare_spell.3": sound18,
    "音效/诡厄巫法/goety.ice_spike_cast": sound19,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound20,
    "音效/诡厄巫法/goety.soul_bolt_cast": sound21,
    "音效/诡厄巫法/goety.teleport_orb_throw": sound22,
    "音效/诡厄巫法/goety.vex_vapor.1": sound23,
    "音效/诡厄巫法/goety.void_prepare_spell.1": sound24,
    "音效/诡厄巫法/goety.void_prepare_spell.3": sound25,
    "音效/诡厄巫法/goety.void_prepare_spell.4": sound26,
  },
  表: soundTable,
};
export default soundUrl;
