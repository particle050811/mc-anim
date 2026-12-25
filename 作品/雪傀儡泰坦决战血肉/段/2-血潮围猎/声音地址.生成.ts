// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE";
import sound1 from "asset:音效/block.glass.break.2";
import sound2 from "asset:音效/block.lava.pop";
import sound3 from "asset:音效/block.powder_snow.break.4";
import sound4 from "asset:音效/block.wood.break.1";
import sound5 from "asset:音效/block.wood.break.3";
import sound6 from "asset:音效/block.wood.hit.6";
import sound7 from "asset:音效/cataclysm.heavy_smash";
import sound8 from "asset:音效/cataclysm.remnant_stomp";
import sound9 from "asset:音效/create.slime_added.3";
import sound10 from "asset:音效/efn.whoosh_heavy_1";
import sound11 from "asset:音效/efn.whoosh_light_2";
import sound12 from "asset:音效/efn.whoosh_light_3";
import sound13 from "asset:音效/entity.cow.ambient.3";
import sound14 from "asset:音效/entity.evoker_fangs.attack";
import sound15 from "asset:音效/entity.ravager.attack.1";
import sound16 from "asset:音效/entity.ravager.roar.1";
import sound17 from "asset:音效/entity.warden.angry.1";
import sound18 from "asset:音效/entity.warden.heartbeat.1";
import sound19 from "asset:音效/entity.warden.heartbeat.2";
import sound20 from "asset:音效/entity.warden.heartbeat.3";
import sound21 from "asset:音效/entity.warden.heartbeat.4";
import sound22 from "asset:音效/entity.warden.sonic_charge.2";
import sound23 from "asset:音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl";
import sound24 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.break.1";
import sound25 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.break.2";
import sound26 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.break.3";
import sound27 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.break.4";
import sound28 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.1";
import sound29 from "asset:音效/雪傀儡泰坦/biomancy.flesh_door.open.1";
import sound30 from "asset:音效/雪傀儡泰坦/biomancy.flesh_door.open.2";
import sound31 from "asset:音效/雪傀儡泰坦/block.snow.break.2";
import sound32 from "asset:音效/雪傀儡泰坦/entity.generic.explode.1";
import sound33 from "asset:音效/雪傀儡泰坦/entity.snowball.throw";
import sound34 from "asset:音效/雪傀儡泰坦/entity.warden.roar.1";
import sound35 from "asset:音效/雪傀儡泰坦/entity.warden.roar.2";
import sound36 from "asset:音效/雪傀儡泰坦/entity.warden.roar.4";
import sound37 from "asset:音效/雪傀儡泰坦/entity.warden.sonic_boom.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": sound0,
    "音效/block.glass.break.2": sound1,
    "音效/block.lava.pop": sound2,
    "音效/block.powder_snow.break.4": sound3,
    "音效/block.wood.break.1": sound4,
    "音效/block.wood.break.3": sound5,
    "音效/block.wood.hit.6": sound6,
    "音效/cataclysm.heavy_smash": sound7,
    "音效/cataclysm.remnant_stomp": sound8,
    "音效/create.slime_added.3": sound9,
    "音效/efn.whoosh_heavy_1": sound10,
    "音效/efn.whoosh_light_2": sound11,
    "音效/efn.whoosh_light_3": sound12,
    "音效/entity.cow.ambient.3": sound13,
    "音效/entity.evoker_fangs.attack": sound14,
    "音效/entity.ravager.attack.1": sound15,
    "音效/entity.ravager.roar.1": sound16,
    "音效/entity.warden.angry.1": sound17,
    "音效/entity.warden.heartbeat.1": sound18,
    "音效/entity.warden.heartbeat.2": sound19,
    "音效/entity.warden.heartbeat.3": sound20,
    "音效/entity.warden.heartbeat.4": sound21,
    "音效/entity.warden.sonic_charge.2": sound22,
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl": sound23,
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.1": sound24,
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.2": sound25,
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.3": sound26,
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.4": sound27,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.1": sound28,
    "音效/雪傀儡泰坦/biomancy.flesh_door.open.1": sound29,
    "音效/雪傀儡泰坦/biomancy.flesh_door.open.2": sound30,
    "音效/雪傀儡泰坦/block.snow.break.2": sound31,
    "音效/雪傀儡泰坦/entity.generic.explode.1": sound32,
    "音效/雪傀儡泰坦/entity.snowball.throw": sound33,
    "音效/雪傀儡泰坦/entity.warden.roar.1": sound34,
    "音效/雪傀儡泰坦/entity.warden.roar.2": sound35,
    "音效/雪傀儡泰坦/entity.warden.roar.4": sound36,
    "音效/雪傀儡泰坦/entity.warden.sonic_boom.1": sound37,
  },
  表: soundTable,
};
export default soundUrl;
