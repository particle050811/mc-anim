// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE";
import sound1 from "asset:音效/entity.cow.ambient.1";
import sound2 from "asset:音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1";
import sound3 from "asset:音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl";
import sound4 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.break.2";
import sound5 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.1";
import sound6 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.2";
import sound7 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.hit.3";
import sound8 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.step.1";
import sound9 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.step.2";
import sound10 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.step.3";
import sound11 from "asset:音效/雪傀儡泰坦/biomancy.flesh_block.step.4";
import sound12 from "asset:音效/雪傀儡泰坦/block.snow.step.1";
import sound13 from "asset:音效/雪傀儡泰坦/block.snow.step.2";
import sound14 from "asset:音效/雪傀儡泰坦/block.snow.step.3";
import sound15 from "asset:音效/雪傀儡泰坦/block.snow.step.4";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": sound0,
    "音效/entity.cow.ambient.1": sound1,
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1": sound2,
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl": sound3,
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.2": sound4,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.1": sound5,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.2": sound6,
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.3": sound7,
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.1": sound8,
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.2": sound9,
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.3": sound10,
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.4": sound11,
    "音效/雪傀儡泰坦/block.snow.step.1": sound12,
    "音效/雪傀儡泰坦/block.snow.step.2": sound13,
    "音效/雪傀儡泰坦/block.snow.step.3": sound14,
    "音效/雪傀儡泰坦/block.snow.step.4": sound15,
  },
  表: soundTable,
};
export default soundUrl;
