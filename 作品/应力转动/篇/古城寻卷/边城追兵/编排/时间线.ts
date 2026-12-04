// 6-3-8、6-3-10 的台词、时刻、段表。编排秒 t：0 = 6-3-8 首帧，原速；第五轮方案 A 废除墙脚跳水池，
// 6-二人登场 末 2 秒两人从城墙内沿直接飞身跃出向铜瓦屋顶与东运河滑索俯冲，无缝切入 6-追进竖井 机械动力立体跑酷。
import { impactTime, impactSegSec, segSpan } from '../../边城下坠/时间线.ts';
import { segFps } from '@engine/段/段定义.ts';

// ---------- 台词 ----------
// 只剩黄叛一句「上次抢劫我们城市的家伙又来了，我们快追！」（用户 10-12 删了别的台词，id 沿用 6-3-8-黄叛-又出现了）。
// 黄叛台词长 = 从开口到说完（配音实测：文件开口 0.03 秒、有声到 3.05 秒），出发、跃墙、切入跑酷都跟着它挪
export const lineIds = { huangPanReappears: '6-3-8-黄叛-又出现了' } as const;
export const huangLineSec = 3.02;
// 「我们快追！」在句子里从开口后第几秒说出（配音逗号停顿 2.00～2.54 秒，减掉开口 0.03）
export const chaseCueOffset = 2.51;

// ---------- 时刻（秒，6-3-8 首帧 = 0；原速） ----------
// 6-3-8（0.000～8.000s，480 帧）：前半 0～5.92s 完全保留原城墙戏（卫兵放镜看坑、镜头绕正面、黄叛台词）；
//   末 2 秒方案 A（用户 12-04 拍板）：废除旧落水池，刘心忠、黄叛直接蹬城墙内沿腾空跃出，向西南铜瓦屋顶与东运河高空滑索俯冲。
// 6-3-10（段内 0.000～4.500s，270 帧）：黄叛走铜瓦挑台 → Create 6.0 高空 chain_conveyor 铁链滑索 → 井北龙门台 → 俯冲扎井；
//   刘心忠同步连踏 5m 巨型大水车轮顶弹射 → 龙门台 → 先一步扎井；9 名钻石甲卫兵随后穿过龙门下大道围拢粗糙竖井沿。
const onOutputFrame = (s: number) => Math.round(s * segFps) / segFps;

export const cues = (() => {
  const orbitSpan = [1.5, 3.1] as const;
  const huangSpeaks = 3.25;
  const chaseCue = huangSpeaks + chaseCueOffset;
  const huangDone = huangSpeaks + huangLineSec;
  const setOff = huangDone - 0.35; // 5.92s：卫兵听到「快追」立刻反应起步
  const liuTakeoff = 6.15; // 刘心忠先一步助跑两步从城墙内沿腾身跃出
  const huangTakeoff = 6.42; // 黄叛紧随其后跃出城墙俯冲向铜瓦挑台
  // 方案 A 取消旧跳水池落水镜与跳切：整段 6-二人登场 流畅演至 8.000s（480 帧）直接切入 6-追进竖井立体跑酷
  const cutToPit = onOutputFrame(8.0);
  const jumpCut = cutToPit;
  const splashShot = cutToPit;
  // 6-追进竖井 关键节点（均相对 cutToPit）：
  // - 0.00～1.66s：双人高空立体跑酷（黄叛铜瓦→滑索→龙门；刘心忠连踏 5m 大水车→龙门）
  // - 1.66s / 1.88s：刘心忠、黄叛先后自井北龙门蹬跳台纵身跃起，约 0.36s 后高速扎入粗糙塌陷竖井核心
  // - 2.85s～3.85s：9 名卫兵陆续冲抵粗糙竖井沿围拢刹停蹲伏，留 0.65s 沉稳收尾至 4.500s（270 帧）
  const liuEntersShaft = cutToPit + 1.66;
  const huangEntersShaft = cutToPit + 1.88;
  const guardsArrive = cutToPit + 2.85;
  const seg10End = onOutputFrame(cutToPit + 4.5);
  return {
    orbit: orbitSpan,
    huangSpeaks,
    chaseCue,
    huangDone,
    setOff,
    liuTakeoff,
    huangTakeoff,
    jumpCut,
    splashShot,
    cutToPit,
    liuEntersShaft,
    huangEntersShaft,
    guardsArrive,
    seg10End,
  };
})();

// 方案 A 无跳水池与百米平跑跳切，两段无缝直连，剧情时间不额外跳跃
export const skipSec = 0;
// 剧情时间（秒）：碎块按它走
export const storySec = (t: number) => (t < cues.cutToPit ? t : t + skipSec);
// 6-3-8 首帧在 6-3-6 砸地以后多少秒：6-3-6 末帧往后 0.125 秒（硬切），从 时间线.ts 的段表算
export const afterImpact = segSpan('6-3-6') - impactSegSec + 0.125;
export const fallTime = (t: number) => impactTime() + afterImpact + storySec(t);

// ---------- 跳切（方案 A 取消跳切，保留零跳过导出兼容旧调用） ----------
export const fallSkipSec = cues.splashShot - cues.jumpCut;
export const filmToChoreoSec = (u: number) => (u < cues.jumpCut ? u : cues.splashShot + (u - cues.jumpCut));

// ---------- 段表（成片秒） ----------
export type SegmentName = '6-3-8' | '6-3-10';
const pitShotStart = onOutputFrame(cues.cutToPit);
const pitShotEnd = onOutputFrame(cues.seg10End);
export const segmentTable: Record<SegmentName, { start: number; name: string }> = {
  '6-3-8': { start: 0, name: '二人登场' },
  '6-3-10': { start: pitShotStart - fallSkipSec, name: '追进竖井' },
};
// 6-3-10 末帧（7-收场 接它）的编排秒
export const lastSec = pitShotEnd;

// 台词落点（段内秒，开口那一刻；字幕组和 声音.tsx 都从这里取）。台词轨的落点 = 开口（第一个有声的时刻）
export const lineStartSec = { huangPanReappears: cues.huangSpeaks };
// 点头（`withTalkNod`）用的句子：帧 写段内秒，每秒给 1
export const lineCuesBySegment: Record<SegmentName, { id: string; frame: number }[]> = {
  '6-3-8': [{ id: lineIds.huangPanReappears, frame: lineStartSec.huangPanReappears }],
  '6-3-10': [],
};

// 段内秒 → 编排秒 t
export const toSec = (segment: SegmentName, sec: number) => (segment === '6-3-10' ? pitShotStart + sec : filmToChoreoSec(segmentTable[segment].start + sec));
