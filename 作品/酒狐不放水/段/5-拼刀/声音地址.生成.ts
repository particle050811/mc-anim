// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.break.1";
import sound2 from "asset:音效/block.amethyst_block.hit.1";
import sound3 from "asset:音效/block.amethyst_block.hit.2";
import sound4 from "asset:音效/block.amethyst_block.hit.3";
import sound5 from "asset:音效/block.amethyst_block.hit.4";
import sound6 from "asset:音效/block.amethyst_block.hit.5";
import sound7 from "asset:音效/block.amethyst_block.hit.6";
import sound8 from "asset:音效/block.amethyst_block.hit.7";
import sound9 from "asset:音效/block.amethyst_block.hit.8";
import sound10 from "asset:音效/block.amethyst_block.hit.9";
import sound11 from "asset:音效/cataclysm.strongswingattack.2";
import sound12 from "asset:音效/efn.whoosh_heavy_4";
import sound13 from "asset:音效/entity.arrow.shoot";
import sound14 from "asset:音效/entity.blaze.ambient.3";
import sound15 from "asset:音效/entity.blaze.burn";
import sound16 from "asset:音效/entity.blaze.shoot";
import sound17 from "asset:音效/entity.drowned.shoot.1";
import sound18 from "asset:音效/entity.drowned.shoot.2";
import sound19 from "asset:音效/entity.generic.explode.1";
import sound20 from "asset:音效/entity.ghast.shoot";
import sound21 from "asset:音效/entity.player.levelup";
import sound22 from "asset:音效/entity.wither.shoot";
import sound23 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1";
import sound24 from "asset:音效/item.crossbow.loading_middle.7";
import sound25 from "asset:音效/item.totem.use";
import sound26 from "asset:音效/item.trident.hit.1";
import sound27 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.1";
import sound28 from "asset:音效/诡厄巫法/goety.apostle_prepare_spell.2";
import sound29 from "asset:音效/诡厄巫法/goety.cast_spell.1";
import sound30 from "asset:音效/诡厄巫法/goety.cast_spell.3";
import sound31 from "asset:音效/诡厄巫法/goety.cast_spell.4";
import sound32 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.1";
import sound33 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.2";
import sound34 from "asset:音效/诡厄巫法/goety.frost_prepare_spell.3";
import sound35 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound36 from "asset:音效/诡厄巫法/goety.ice_spike_hit.1";
import sound37 from "asset:音效/诡厄巫法/goety.soul_bolt_cast";
import sound38 from "asset:音效/诡厄巫法/goety.teleport_orb_throw";
import sound39 from "asset:音效/诡厄巫法/goety.vex_vapor.1";
import sound40 from "asset:音效/诡厄巫法/goety.void_prepare_spell.1";
import sound41 from "asset:音效/诡厄巫法/goety.void_prepare_spell.4";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.break.1": sound1,
    "音效/block.amethyst_block.hit.1": sound2,
    "音效/block.amethyst_block.hit.2": sound3,
    "音效/block.amethyst_block.hit.3": sound4,
    "音效/block.amethyst_block.hit.4": sound5,
    "音效/block.amethyst_block.hit.5": sound6,
    "音效/block.amethyst_block.hit.6": sound7,
    "音效/block.amethyst_block.hit.7": sound8,
    "音效/block.amethyst_block.hit.8": sound9,
    "音效/block.amethyst_block.hit.9": sound10,
    "音效/cataclysm.strongswingattack.2": sound11,
    "音效/efn.whoosh_heavy_4": sound12,
    "音效/entity.arrow.shoot": sound13,
    "音效/entity.blaze.ambient.3": sound14,
    "音效/entity.blaze.burn": sound15,
    "音效/entity.blaze.shoot": sound16,
    "音效/entity.drowned.shoot.1": sound17,
    "音效/entity.drowned.shoot.2": sound18,
    "音效/entity.generic.explode.1": sound19,
    "音效/entity.ghast.shoot": sound20,
    "音效/entity.player.levelup": sound21,
    "音效/entity.wither.shoot": sound22,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": sound23,
    "音效/item.crossbow.loading_middle.7": sound24,
    "音效/item.totem.use": sound25,
    "音效/item.trident.hit.1": sound26,
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": sound27,
    "音效/诡厄巫法/goety.apostle_prepare_spell.2": sound28,
    "音效/诡厄巫法/goety.cast_spell.1": sound29,
    "音效/诡厄巫法/goety.cast_spell.3": sound30,
    "音效/诡厄巫法/goety.cast_spell.4": sound31,
    "音效/诡厄巫法/goety.frost_prepare_spell.1": sound32,
    "音效/诡厄巫法/goety.frost_prepare_spell.2": sound33,
    "音效/诡厄巫法/goety.frost_prepare_spell.3": sound34,
    "音效/诡厄巫法/goety.ice_spike_cast": sound35,
    "音效/诡厄巫法/goety.ice_spike_hit.1": sound36,
    "音效/诡厄巫法/goety.soul_bolt_cast": sound37,
    "音效/诡厄巫法/goety.teleport_orb_throw": sound38,
    "音效/诡厄巫法/goety.vex_vapor.1": sound39,
    "音效/诡厄巫法/goety.void_prepare_spell.1": sound40,
    "音效/诡厄巫法/goety.void_prepare_spell.4": sound41,
  },
  表: soundTable,
};
export default soundUrl;
