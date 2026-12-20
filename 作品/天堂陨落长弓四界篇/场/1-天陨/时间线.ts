import { defineSceneTimeline } from '@engine/段/窗口段.ts';

// BV1mQyCzaES8 的 58.00 秒原曲高音对上主裂，58.48 秒附近的低音回归对上内核第二击。
// 面板的静读部分留 96 帧。两侧淡出入、接弓、拉弦和飞行继续用各自的动作时钟。
const trim = 66/60;
// 配乐在 58 秒对齐主爆，之后保持原速连续播放。
export const scoreIn = 43.35;
export function exhibitClock(sceneSec:number){
  const start=366/60, span=96/60;
  // 用帧单位消除段起点浮点累积，交接帧不得落回上一镜。
  const f=Math.round(sceneSec*60*1e6)/1e6;
  return (f+60*trim*Math.min(1,Math.max(0,(f-60*start)/(60*span))))/60;
}
export const ruptureSec = 879/60;
export const releaseSec = 11.85;
export const poseOrigin = 5.25;
export const craftExtension = .25;
export const handoverSec = poseOrigin + craftExtension;
export const loreStart = 350/60;
export const loreEnd = 535/60;
export const receiveSec = 550/60;
export const receivePose = 2.4;
export const grasp = poseOrigin + receivePose;

// 用户 12-13 定先在星空读完面板，再切到酒狐。表演从上一版抬臂这一拍起，
// 介绍和贴图走实秒。切入时和离弦前各五帧平顺变速，穿云仍沿用原时钟。
export function castingTime(sceneSec:number){
  if(sceneSec<receiveSec)
    return poseOrigin+(sceneSec-handoverSec)*receivePose/(receiveSec-handoverSec);
  const end=11.74;
  if(sceneSec>=end)return sceneSec;
  const ramp=5/60;
  const span=end-receiveSec,t=sceneSec-receiveSec;
  const distance=t<ramp?t*t/(2*ramp):t>span-ramp?span-ramp-(span-t)**2/(2*ramp):t-.5*ramp;
  return grasp+t+(receiveSec-grasp)*distance/(span-ramp);
}

export default defineSceneTimeline({
  scene: '1-天陨',
  events: {
    forge: { 在: { sec: 0 }, basis: '从神匠锻铸之砧开始' },
    witch: { 在: { sec: handoverSec }, basis: '催化剂在银河中化为长弓，展示完面板后原位切到酒狐掌心' },
    loose: { 在: { sec: releaseSec - trim }, basis: '星光脱手，留出云层内的飞行时间' },
    escape: { 在: { sec: 11.15 }, basis: '跟主箭穿过云层' },
    rupture: { 在: { sec: ruptureSec }, basis: '高音起，母体破裂' },

    radar: { 在: { sec: 17.15 }, basis: '沿分流的主箭转入立体星图' },
    earth: { 在: { sec: 20.30 }, basis: '越过主箭到达林地' },
    forestImpact: { 在: { sec: 21.70 }, basis: '火光穿过增生丘及其下方原生地层' },
    roof: { 在: { sec: 24.90 }, basis: '从下界上空掠过基岩天花板' },
    breach: { 在: { sec: 25.35 }, basis: '同一箭从主世界下方穿入穹顶' },
    nether: { 在: { sec: 26.15 }, basis: '沿岩洞钻入熔岩海' },
    lavaImpact: { 在: { sec: 27.55 }, basis: '岩浆飞溅，热光返照破口' },
    rings: { 在: { sec: 29.75 }, basis: '沿破口圆弧切到末地环' },
    wave: { 在: { sec: 33.15 }, basis: '第一波光迹扫过外环' },
    endIsland: { 在: { sec: 35.35 }, basis: '跟住一颗光点俯冲至岛面' },
    islandImpact: { 在: { sec: 36.75 }, basis: '箭光贯穿外岛' },
    turn: { 在: { sec: 38.95 }, basis: '外岛洞穿后从天境群岛上空直接俯冲' },
    sky: { 在: { sec: 40.45 }, basis: '沿银殿和含矿岩层俯冲菌丘' },
    gateImpact: { 在: { sec: 41.85 }, basis: '贯穿雏型蜂巢思维，地牢随群岛陨落' },
    daybreak: { 在: { sec: 45.70 }, basis: '银殿随坠岛群砸向林海' },
    afterlight: { 在: { sec: 50.20 }, basis: '方日照亮地面后，切回酒狐收弓' },
    out: { 在: { sec: 54.70 }, basis: '主唱唱完最后一句，留下同一落拍的空间余响' },
  },
  // 各段按同一个文件的绝对采样点连续取声，重击不再触发额外的音乐包络。
  sound: [{asset:'配乐/天陨四界预混', 在:'forge', end:'out'}],
});
