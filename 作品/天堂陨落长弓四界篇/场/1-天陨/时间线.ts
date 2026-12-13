import { defineSceneTimeline } from '@engine/段/窗口段.ts';

// BV1mQyCzaES8 的 58.00 秒原曲高音对上主裂，58.48 秒附近的低音回归对上内核第二击。
export const scoreIn = 42.25;
export const ruptureSec = 58 - scoreIn;
export const releaseSec = 11.85;
export const poseOrigin = 5.25;
export const craftExtension = 2;
export const handoverSec = poseOrigin + craftExtension;

// 先留出简介的原阅读时间，再在两端各五帧内平顺收紧蓄力。箭离弦前回到原速和原时钟。
// 角色、镜头、区段可见性及特效按同一个动作时标求值，合成和离弦的物理路径没有重采样。
export function castingTime(sceneSec:number){
  const start=7.46+craftExtension,end=11.74;
  if(sceneSec<=start)return sceneSec-craftExtension;
  if(sceneSec>=end)return sceneSec;
  const ramp=5/60;
  const span=end-start,t=sceneSec-start;
  const distance=t<ramp?t*t/(2*ramp):t>span-ramp?span-ramp-(span-t)**2/(2*ramp):t-.5*ramp;
  return sceneSec-craftExtension*(1-distance/(span-ramp));
}

export default defineSceneTimeline({
  scene: '1-天陨',
  events: {
    forge: { 在: { sec: 0 }, basis: '从神匠锻铸之砧开始' },
    witch: { 在: { sec: handoverSec }, basis: '催化剂收缩，在林间成弓并原位接到手心' },
    loose: { 在: { sec: releaseSec }, basis: '星光脱手，留出云层内的飞行时间' },
    escape: { 在: { sec: 12.25 }, basis: '跟主箭穿过云层' },
    rupture: { 在: { sec: ruptureSec }, basis: '高音起，母体破裂' },

    radar: { 在: { sec: 18.25 }, basis: '沿第一支余箭转入主世界立体星图' },
    earth: { 在: { sec: 21.40 }, basis: '越过主箭到达林地' },
    forestImpact: { 在: { sec: 22.80 }, basis: '火光穿过增生丘及其下方原生地层' },
    roof: { 在: { sec: 26.00 }, basis: '从下界上空掠过基岩天花板' },
    breach: { 在: { sec: 26.45 }, basis: '先导光打开穹顶' },
    nether: { 在: { sec: 27.25 }, basis: '沿岩洞钻入熔岩海' },
    lavaImpact: { 在: { sec: 28.65 }, basis: '岩浆飞溅，热光返照破口' },
    rings: { 在: { sec: 30.85 }, basis: '沿破口圆弧切到末地环' },
    wave: { 在: { sec: 32.25 }, basis: '第一波光迹扫过外环' },
    endIsland: { 在: { sec: 34.45 }, basis: '跟住一颗光点俯冲至岛面' },
    islandImpact: { 在: { sec: 35.85 }, basis: '箭光贯穿外岛' },
    turn: { 在: { sec: 38.05 }, basis: '主箭穿出白热星爆，俯览三处银殿' },
    sky: { 在: { sec: 39.85 }, basis: '沿银殿和含矿岩层俯冲菌丘' },
    gateImpact: { 在: { sec: 41.25 }, basis: '贯穿雏型蜂巢思维，地牢随群岛陨落' },
    daybreak: { 在: { sec: 45.10 }, basis: '银殿随坠岛群砸向林海' },
    out: { 在: { sec: 49.60 }, basis: '超新星最后一拍照透烟云，日光退回林海' },
  },
  // 各段按同一个文件的绝对采样点连续取声，重击不再触发额外的音乐包络。
  sound: [{asset:'配乐/天陨四界预混', 在:'forge', end:'out'}],
});
