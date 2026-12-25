// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/战斗/雨爱DJ";
import sound1 from "asset:音效/block.grass.step.1";
import sound2 from "asset:音效/block.grass.step.2";
import sound3 from "asset:音效/block.grass.step.3";
import sound4 from "asset:音效/block.grass.step.4";
import sound5 from "asset:音效/block.wool.place.1";
import sound6 from "asset:音效/block.wool.place.2";
import sound7 from "asset:音效/item.armor.equip_generic.2";
import sound8 from "asset:音效/诡厄巫法/goety.heavy_woosh.1";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/战斗/雨爱DJ": sound0,
    "音效/block.grass.step.1": sound1,
    "音效/block.grass.step.2": sound2,
    "音效/block.grass.step.3": sound3,
    "音效/block.grass.step.4": sound4,
    "音效/block.wool.place.1": sound5,
    "音效/block.wool.place.2": sound6,
    "音效/item.armor.equip_generic.2": sound7,
    "音效/诡厄巫法/goety.heavy_woosh.1": sound8,
  },
  表: soundTable,
};
export default soundUrl;
