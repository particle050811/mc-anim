// 1-教堂前 的场时间线：从教堂里救人那一镜一直到星空褪完，全长跟着《雨爱》走，场里的秒就是歌里的秒。镜号对 分镜.md。纯模块。
// 时刻都是 Agent 按歌的小节排的。基地里开产线那一镜（4-02）在 段/4-产线，画面在那边，这条时间线只给它留出位置，歌不断。
import { defineSceneTimeline } from '@engine/段/窗口段.ts';
import { parseSongGrid } from '@engine/段/歌网格.ts';
import { barSec, beatGrid } from '../../配乐/雨爱.ts';
import { sounds } from './声音.ts';

const at = (bar: number, beat = 0) => ({ 在: { beat: bar * 4 + beat } });

export default defineSceneTimeline({
  scene: '1-教堂前',
  resolveTime: parseSongGrid(beatGrid),
  duration: beatGrid.firstBeat + barSec * 41 + 0.1,
  events: {
    opening: { 在: { sec: 0 }, basis: '歌一进来就是人声，前两拍弱起' },
    clash: { ...at(1), basis: '1-02 冲阵' },
    dual: { ...at(8), basis: '2-01 她瞬移回来，张开炼狱结界' },
    reveal: { ...at(16), basis: '3-01 副歌下半段开头，烟散开，她毫发无伤' },
    order: { ...at(20), basis: '4-01 掏出无线终端下单' },
    factory: { ...at(21, 2), basis: '4-02 切到基地' },
    back: { ...at(24), basis: '4-03 回到酒狐，催化剂往外蹦' },
    forge: { ...at(26), basis: '5-01 拼刀' },
    silence: { ...at(32), basis: '5-04 鼓和低频抽空，压暗蓄势' },
    slash: { ...at(33), basis: '6-01 重拍砸回来，世界斩' },
    fade: { ...at(37), basis: '6-04 机位钉死，时间快进' },
    end: { ...at(41), basis: '星空褪完' },
  },
  sound: sounds,
  // 曲子到这儿不收尾，星空褪完那两拍淡出去，接结算的尖啸
  gainAutomation: [{ target: { names: ['雨爱'] }, points: [{ ...at(39, 3), db: 0 }, { 在: { sec: beatGrid.firstBeat + barSec * 41 }, db: -Infinity, curve: 'equalPowerOut' }] }],
});
