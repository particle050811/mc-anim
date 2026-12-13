// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 要放的声音文件（资产 id → 打包后的地址；私有配乐不打进包，按 id 现取）和声音表。画面.tsx 交给 定义画面。
import type { SoundUrl } from '@engine/段/段画面.tsx';
import soundTable from './声音表.生成.ts';
import sound0 from "asset:配乐/天堂陨落长弓-MI-RESPIRAR";
import sound1 from "asset:音效/block.anvil.land";
import sound2 from "asset:音效/block.fire.ambient";
import sound3 from "asset:音效/create.crafter_click.2";
import sound4 from "asset:音效/create.crafter_click.4";
import sound5 from "asset:音效/create.crafter_craft";
import sound6 from "asset:音效/ui.button.click";
import sound7 from "asset:音效/天陨/星尘铸成";
import sound8 from "asset:音效/天陨/铸台合扣";

const soundUrl: SoundUrl = {
  urls: {
    "配乐/天堂陨落长弓-MI-RESPIRAR": sound0,
    "音效/block.anvil.land": sound1,
    "音效/block.fire.ambient": sound2,
    "音效/create.crafter_click.2": sound3,
    "音效/create.crafter_click.4": sound4,
    "音效/create.crafter_craft": sound5,
    "音效/ui.button.click": sound6,
    "音效/天陨/星尘铸成": sound7,
    "音效/天陨/铸台合扣": sound8,
  },
  表: soundTable,
};
export default soundUrl;
