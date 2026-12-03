// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:音效/ambient.cave.6";
import sound1 from "asset:音效/block.chest.close.3";
import sound2 from "asset:音效/block.chest.open";
import sound3 from "asset:音效/block.deepslate_bricks.break.6";
import sound4 from "asset:音效/block.lava.ambient";
import sound5 from "asset:音效/block.lava.pop";
import sound6 from "asset:音效/block.water.ambient";
import sound7 from "asset:音效/block.wool.place.1";
import sound8 from "asset:音效/block.wool.place.2";
import sound9 from "asset:音效/block.wool.place.4";
import sound10 from "asset:音效/cataclysm.monstrosityland";
import sound11 from "asset:音效/epicfight.sfx.slam_light";

const soundUrl: SoundUrl = {
  urls: {
    "音效/ambient.cave.6": sound0,
    "音效/block.chest.close.3": sound1,
    "音效/block.chest.open": sound2,
    "音效/block.deepslate_bricks.break.6": sound3,
    "音效/block.lava.ambient": sound4,
    "音效/block.lava.pop": sound5,
    "音效/block.water.ambient": sound6,
    "音效/block.wool.place.1": sound7,
    "音效/block.wool.place.2": sound8,
    "音效/block.wool.place.4": sound9,
    "音效/cataclysm.monstrosityland": sound10,
    "音效/epicfight.sfx.slam_light": sound11,
  },
  表: soundTable,
};
export default soundUrl;
