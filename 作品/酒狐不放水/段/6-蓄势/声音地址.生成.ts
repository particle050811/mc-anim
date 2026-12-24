// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.amethyst_block.hit.1";
import sound2 from "asset:音效/block.amethyst_block.hit.10";
import sound3 from "asset:音效/block.amethyst_block.hit.3";
import sound4 from "asset:音效/block.amethyst_block.hit.5";
import sound5 from "asset:音效/block.amethyst_block.hit.8";
import sound6 from "asset:音效/block.amethyst_block.hit.9";
import sound7 from "asset:音效/block.chain.hit.2";
import sound8 from "asset:音效/block.chain.hit.3";
import sound9 from "asset:音效/block.chain.hit.4";
import sound10 from "asset:音效/block.lever.click";
import sound11 from "asset:音效/block.metal.hit.2";
import sound12 from "asset:音效/cataclysm.strongswingattack.2";
import sound13 from "asset:音效/create.wrench_rotate.1";
import sound14 from "asset:音效/create.wrench_rotate.2";
import sound15 from "asset:音效/create.wrench_rotate.3";
import sound16 from "asset:音效/efn.parry.4";
import sound17 from "asset:音效/efn.whoosh_heavy_4";
import sound18 from "asset:音效/efn.whoosh_light_2";
import sound19 from "asset:音效/efn.yamato_in";
import sound20 from "asset:音效/entity.ender_dragon.flap.3";
import sound21 from "asset:音效/entity.evoker_fangs.attack";
import sound22 from "asset:音效/entity.firework_rocket.large_blast";
import sound23 from "asset:音效/entity.ghast.shoot";
import sound24 from "asset:音效/entity.illusioner.mirror_move.1";
import sound25 from "asset:音效/entity.player.attack.knockback.1";
import sound26 from "asset:音效/entity.warden.heartbeat.1";
import sound27 from "asset:音效/entity.warden.heartbeat.2";
import sound28 from "asset:音效/entity.warden.heartbeat.3";
import sound29 from "asset:音效/entity.warden.sonic_charge.1";
import sound30 from "asset:音效/entity.wither.shoot";
import sound31 from "asset:音效/epicfight.entity.hit.blunt.1";
import sound32 from "asset:音效/epicfight.entity.hit.clash";
import sound33 from "asset:音效/epicfight.sfx.slam_light";
import sound34 from "asset:音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2";
import sound35 from "asset:音效/诡厄巫法/goety.corrupt_beam_start.1";
import sound36 from "asset:音效/诡厄巫法/goety.fire_breath_start";
import sound37 from "asset:音效/诡厄巫法/goety.ice_spike_cast";
import sound38 from "asset:音效/诡厄巫法/goety.prepare_spell.2";
import sound39 from "asset:音效/诡厄巫法/goety.rumble.1";
import sound40 from "asset:音效/诡厄巫法/goety.rumble.2";
import sound41 from "asset:音效/诡厄巫法/goety.rumble.3";
import sound42 from "asset:音效/诡厄巫法/goety.shock_cast.2";
import sound43 from "asset:音效/诡厄巫法/goety.soul_bolt_cast";
import sound44 from "asset:音效/诡厄巫法/goety.thunderbolt.1";
import sound45 from "asset:音效/诡厄巫法/goety.thunderbolt.3";
import sound46 from "asset:音效/诡厄巫法/goety.trident_storm_pre.1";
import sound47 from "asset:音效/诡厄巫法/goety.void_prepare_spell.3";
import sound48 from "asset:音效/诡厄巫法/goety.wall_spawn.1";
import sound49 from "asset:音效/诡厄巫法/goety.water_jet";
import sound50 from "asset:音效/诡厄巫法/goety.wind_blast.1";
import sound51 from "asset:音效/酒狐不放水/ambient.basalt_deltas.loop";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.amethyst_block.hit.1": sound1,
    "音效/block.amethyst_block.hit.10": sound2,
    "音效/block.amethyst_block.hit.3": sound3,
    "音效/block.amethyst_block.hit.5": sound4,
    "音效/block.amethyst_block.hit.8": sound5,
    "音效/block.amethyst_block.hit.9": sound6,
    "音效/block.chain.hit.2": sound7,
    "音效/block.chain.hit.3": sound8,
    "音效/block.chain.hit.4": sound9,
    "音效/block.lever.click": sound10,
    "音效/block.metal.hit.2": sound11,
    "音效/cataclysm.strongswingattack.2": sound12,
    "音效/create.wrench_rotate.1": sound13,
    "音效/create.wrench_rotate.2": sound14,
    "音效/create.wrench_rotate.3": sound15,
    "音效/efn.parry.4": sound16,
    "音效/efn.whoosh_heavy_4": sound17,
    "音效/efn.whoosh_light_2": sound18,
    "音效/efn.yamato_in": sound19,
    "音效/entity.ender_dragon.flap.3": sound20,
    "音效/entity.evoker_fangs.attack": sound21,
    "音效/entity.firework_rocket.large_blast": sound22,
    "音效/entity.ghast.shoot": sound23,
    "音效/entity.illusioner.mirror_move.1": sound24,
    "音效/entity.player.attack.knockback.1": sound25,
    "音效/entity.warden.heartbeat.1": sound26,
    "音效/entity.warden.heartbeat.2": sound27,
    "音效/entity.warden.heartbeat.3": sound28,
    "音效/entity.warden.sonic_charge.1": sound29,
    "音效/entity.wither.shoot": sound30,
    "音效/epicfight.entity.hit.blunt.1": sound31,
    "音效/epicfight.entity.hit.clash": sound32,
    "音效/epicfight.sfx.slam_light": sound33,
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": sound34,
    "音效/诡厄巫法/goety.corrupt_beam_start.1": sound35,
    "音效/诡厄巫法/goety.fire_breath_start": sound36,
    "音效/诡厄巫法/goety.ice_spike_cast": sound37,
    "音效/诡厄巫法/goety.prepare_spell.2": sound38,
    "音效/诡厄巫法/goety.rumble.1": sound39,
    "音效/诡厄巫法/goety.rumble.2": sound40,
    "音效/诡厄巫法/goety.rumble.3": sound41,
    "音效/诡厄巫法/goety.shock_cast.2": sound42,
    "音效/诡厄巫法/goety.soul_bolt_cast": sound43,
    "音效/诡厄巫法/goety.thunderbolt.1": sound44,
    "音效/诡厄巫法/goety.thunderbolt.3": sound45,
    "音效/诡厄巫法/goety.trident_storm_pre.1": sound46,
    "音效/诡厄巫法/goety.void_prepare_spell.3": sound47,
    "音效/诡厄巫法/goety.wall_spawn.1": sound48,
    "音效/诡厄巫法/goety.water_jet": sound49,
    "音效/诡厄巫法/goety.wind_blast.1": sound50,
    "音效/酒狐不放水/ambient.basalt_deltas.loop": sound51,
  },
  表: soundTable,
};
export default soundUrl;
