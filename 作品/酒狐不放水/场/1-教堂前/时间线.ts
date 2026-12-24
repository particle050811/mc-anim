// 1-教堂前 的场时间线：从教堂里救人那一镜一直到星空褪完，全长跟着《雨爱》走，场里的秒就是歌里的秒。镜号对 分镜.md。纯模块。
// 时刻都是 Agent 按歌的小节排的。合成、锻刀两段的画面在 合成/、锻刀/，也用这条时间线，歌不断。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { parseSongGrid } from '@engine/段/歌网格.ts';
import { barSec, beatGrid } from '../../配乐/雨爱.ts';
// 声音.ts 照整场编排算声音，牵着几十个文件；段.ts 只引生成好的清单，编排不进开页的包
import { sounds } from './声音清单.生成.ts';

const at = (bar: number, beat = 0) => ({ 在: { beat: bar * 4 + beat } });

export default defineSceneTimeline({
  scene: '1-教堂前',
  resolveTime: parseSongGrid(beatGrid),
  duration: beatGrid.firstBeat + barSec * 41 + 0.1,
  events: {
    opening: { 在: { sec: 0 }, basis: '歌一进来就是人声，前两拍弱起' },
    clash: { ...at(1), basis: '1-02 冲阵' },
    dual: { ...at(9), basis: '2-01 她落回场中央，张开炼狱结界，柱子围成一圈' },
    reveal: { ...at(17), basis: '3-01 烟散开，她毫发无伤，酒狐想不通' },
    order: { ...at(20), basis: '4 掏出无线终端下单，接 2D 合成' },
    forge: { ...at(26), basis: '5 匠魂工具台锻刀' },
    brace: { ...at(31), basis: '6 她把会的全倒出来，酒狐收刀按柄' },
    silence: { ...at(32), basis: '6 鼓和低频抽空，压暗蓄势' },
    slash: { ...at(33), basis: '7 重拍砸回来，世界斩' },
    fade: { ...at(37), basis: '7 机位钉死，过很久' },
    end: { ...at(41), basis: '星空褪完' },
  },
  sound: sounds,
  // 曲子到这儿不收尾，星空褪完那两拍淡出去，接结算的尖啸
  gainAutomation: [{ target: { names: ['雨爱'] }, points: [{ ...at(39, 3), db: 0 }, { 在: { sec: beatGrid.firstBeat + barSec * 41 }, db: -Infinity, curve: 'equalPowerOut' }] }],
});
