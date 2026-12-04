// 边城机械动力三层动静分离渲染底座的类型契约（纯模块，不引 react、three、asset:）。
// B1（城墙/门楼/角塔）、B2（地标/运河/滑索）、B3（全城工坊与街区）、B6（7-回城报告指挥室）统一产出 MechScenePart，
// 由 机械动力/渲染器.tsx 合批渲染：Layer 1 贪心长方体合批 + Layer 2 Create 异形块/无缝窗/静态OBJ + Layer 3 实时啮合动态机械。
import type { V3 } from '@engine/core/坐标.ts';

export type Axis = 'x' | 'y' | 'z';
export type Cardinal = 'north' | 'south' | 'east' | 'west';

/** Layer 1 贪心合批体素网格可用的整格材质（全部取自 Create 6.0.8 + 原版 1.20.1 真实方块贴图） */
export type MechBlockName =
  // Create 机壳与金属块
  | '安山机壳'
  | '黄铜机壳'
  | '铜机壳'
  | '列车机壳'
  | '工业铁块'
  | '风化铁块'
  | '黄铜块'
  | '安山合金块'
  // Create 切制石材与城墙石砖（带自然风化/裂纹变体）
  | '切制安山岩砖'
  | '小安山岩砖'
  | '切制深板岩砖'
  | '切制凝灰岩砖'
  | '深板岩砖'
  | '深板岩砖混裂'
  | '深板岩瓦'
  | '石砖'
  | '石砖混裂苔'
  | '圆石'
  | '磨制安山岩'
  | '安山岩'
  | '石头'
  | '深板岩'
  | '凝灰岩'
  | '磨制黑石'
  | '黑色混凝土'
  // Create 四阶氧化铜瓦与铜块（屋顶/塔顶/城垛压顶）
  | '铜瓦'
  | '斑驳铜瓦'
  | '锈蚀铜瓦'
  | '氧化铜瓦'
  | '铜瓦顶砖'
  | '斑驳铜顶砖'
  | '锈蚀铜顶砖'
  | '氧化铜顶砖'
  | '铜块'
  | '斑驳铜块'
  | '锈蚀铜块'
  | '氧化铜块'
  // 砖木结构与民居工坊外墙
  | '砖块'
  | '泥砖'
  | '夯泥'
  | '平滑石头'
  | '平滑石台阶面'
  | '平滑砂岩'
  | '云杉木板'
  | '深橡木板'
  | '橡木木板'
  | '白桦木板'
  | '去皮云杉立柱'
  | '去皮云杉横梁X'
  | '去皮云杉横梁Y'
  | '去皮深橡立柱'
  | '去皮深橡横梁X'
  | '去皮深橡横梁Y'
  | '深橡原木'
  | '橡木原木'
  | '去皮橡木原木'
  | '方解石'
  | '白色陶瓦'
  | '陶瓦'
  | '浅灰陶瓦'
  | '褐色陶瓦'
  | '红色陶瓦'
  // 民居与工坊天然石材（花岗岩/闪长岩/石灰岩/滴水石/凝灰岩/火山渣/深板岩瓦，绝不浪费重要原材料安山岩盖民房）
  | '花岗岩'
  | '磨制花岗岩'
  | '切制花岗岩'
  | '切制花岗岩砖'
  | '小花岗岩砖'
  | '磨制切制花岗岩'
  | '闪长岩'
  | '磨制闪长岩'
  | '切制闪长岩砖'
  | '切制石灰岩砖'
  | '切制滴水石砖'
  | '小凝灰岩砖'
  | '切制火山渣砖'
  | '切制赭石砖'
  | '切制方解石砖'
  | '裂纹深板岩瓦'
  | '深板岩圆石'
  | '磨制深板岩'
  // 功能整格块与装饰面
  | '翻牌屏'
  | '流体储罐单'
  | '流体储罐中'
  | '流体储罐顶'
  | '流体储罐底'
  | '流体储罐窗'
  | '木桶'
  | '书架'
  | '齿轮箱'
  | '装饰铁窗整块'
  | '工业铁窗整块'
  | '深橡木窗整块'
  | '白帆块'
  // 街区绿地/旗帜/地层
  | '草方块'
  | '泥土'
  | '砂土'
  | '砂砾'
  | '橡树叶'
  | '白色羊毛'
  | '蓝色羊毛'
  | '黄色羊毛'
  | '红色羊毛'
  | '橙色羊毛';

/** Layer 1 体素形状（与原有 边城/方块.ts 语义一致，全英文标识） */
export type MechShape =
  | 'full'
  | 'slabBottom'
  | 'slabTop'
  | 'stairNorth'
  | 'stairSouth'
  | 'stairEast'
  | 'stairWest'
  | 'invStairNorth'
  | 'invStairSouth'
  | 'invStairEast'
  | 'invStairWest';

/** Layer 1 合并后的长方体：[x0, y0, z0, sx, sy, sz, blockIndex] */
export type MechCuboid = readonly [number, number, number, number, number, number, number];

/** 边城机械动力块（110 件）+ 边城机械动力补块（85 件）全部可用模型部件名 */
export type BaseMechPartName =
  | '安山机壳' | '黄铜机壳' | '铜机壳' | '列车机壳' | '工业铁块' | '黄铜块' | '安山合金块'
  | '铜瓦' | '斑驳铜瓦' | '锈蚀铜瓦' | '氧化铜瓦' | '铜瓦顶砖'
  | '铜瓦楼梯' | '锈蚀铜瓦楼梯' | '氧化铜瓦楼梯'
  | '切制安山岩砖' | '小安山岩砖' | '切制安山岩楼梯' | '切制安山岩倒梯' | '切制安山岩台阶'
  | '切制深板岩砖' | '切制深板岩倒梯' | '切制凝灰岩砖'
  | '装饰铁窗' | '工业铁窗' | '深橡木窗'
  | '金属桁架柱' | '金属桁架X' | '金属桁架Z' | '金属桁架十字'
  | '黄铜脚手架' | '安山脚手架' | '铜梯'
  | '流体储罐单' | '流体储罐中' | '流体储罐顶' | '流体储罐底' | '流体储罐窗'
  | '铜管X' | '铜管Y' | '铜管Z' | '铜管节'
  | '蒸汽哨' | '蒸汽哨管' | '蒸汽引擎座' | '蒸汽活塞' | '蒸汽连杆'
  | '翻牌屏' | '压力表座' | '应力表头' | '转速表头' | '表盘'
  | '齿轮箱' | '链式传动箱' | '传动杆' | '齿轮' | '大齿轮'
  | '风车轴承' | '白帆' | '帆框'
  | '压块机座' | '压块机头' | '钻机座' | '动力臂座' | '动力臂下' | '动力臂上'
  | '传送带中' | '传送带端'
  | '石砖' | '裂纹石砖' | '苔石砖' | '深板岩砖' | '裂纹深板岩砖' | '深板岩瓦'
  | '平滑石头' | '平滑石台阶' | '平滑石上半砖' | '磨制安山岩' | '安山岩' | '石头' | '圆石'
  | '深板岩' | '凝灰岩' | '泥土' | '砂土' | '砂砾' | '砖块'
  | '云杉木板' | '深橡木板' | '深橡上半砖' | '深橡楼梯'
  | '去皮云杉立柱' | '去皮云杉横梁' | '去皮深橡立柱' | '去皮深橡横梁' | '深橡原木'
  | '锁链' | '铁栏杆' | '吊灯笼' | '立灯笼' | '书架' | '木桶'
  | '深板岩砖楼梯' | '石砖楼梯' | '石砖倒梯'
  | '锌矿' | '深层锌矿' | '铜矿' | '深层铜矿' | '磨制黑石' | '黑色混凝土';

export type ExtraMechPartName =
  | '工厂仪表' | '工厂仪表亮' | '工厂仪表补货'
  | '捆扎纸箱' | '纸箱' | '蛙港' | '包裹信箱' | '打包机'
  | '黄铜漏斗' | '溜槽窗' | '置物台'
  | '绳索滑轮' | '绳索卷' | '绳索' | '绳索磁头'
  | '龙门轴中' | '龙门轴端' | '龙门滑车横' | '龙门滑车竖'
  | '蒸汽轴连' | '蒸汽表' | '动力臂爪' | '动力臂齿轮'
  | '鼓风机' | '风机扇叶' | '离合器' | '反转齿轮箱' | '模拟拉杆'
  | '发条轴承' | '标牌座' | '红石链接'
  | '无轴齿轮' | '无轴大齿轮' | '安山包齿轮' | '黄铜包齿轮' | '安山包大齿轮' | '黄铜包大齿轮'
  | '动力锯' | '搅拌器'
  | '风化铁块' | '风化铁窗'
  | '铜块' | '斑驳铜块' | '锈蚀铜块' | '氧化铜块'
  | '斑驳铜瓦楼梯' | '铜瓦台阶' | '斑驳铜瓦台阶' | '锈蚀铜瓦台阶' | '氧化铜瓦台阶'
  | '斑驳铜顶砖' | '锈蚀铜顶砖' | '氧化铜顶砖'
  | '切制深板岩楼梯' | '切制深板岩台阶' | '切制深板岩柱' | '切制安山岩柱'
  | '黄铜梯' | '安山梯'
  | '红砖楼梯' | '红砖倒梯' | '红砖台阶'
  | '深板岩瓦楼梯' | '深板岩瓦台阶'
  | '横锁链X' | '横锁链Z'
  | '深橡活板门' | '云杉活板门' | '铁活板门' | '深橡栅栏' | '云杉栅栏'
  | '泥砖' | '方解石' | '白色陶瓦'
  | '白色羊毛' | '蓝色羊毛' | '黄色羊毛' | '红色羊毛' | '橙色羊毛'
  | '草方块' | '橡树叶' | '橡木原木' | '去皮橡木原木';

export type MechPartName = BaseMechPartName | ExtraMechPartName;

/** Layer 2 非整格 / 异形 / 可任意倾斜缩放的 Create 方块模型实例 */
export type ModelCell = {
  part: MechPartName;
  x: number;
  y: number;
  z: number;
  /** 欧拉旋转（ZYX 顺序，弧度） */
  rx?: number;
  ry?: number;
  rz?: number;
  scale?: number;
};

/** Layer 2 无缝连通玻璃窗（使用 Create 原生 CTM 贴图，彻底消除单格窗框杂乱线） */
export type ConnectedWindowStyle = 'ornate' | 'industrial' | 'framed';
export type ConnectedWindowSpec = {
  /** 窗口左下角基准格坐标（1 格 = 1 米） */
  x: number;
  y: number;
  z: number;
  /** 窗面外法线朝向 */
  facing: Cardinal;
  /** 沿水平方向的格数（整数 ≥ 1） */
  width: number;
  /** 沿竖直方向的格数（整数 ≥ 1） */
  height: number;
  style: ConnectedWindowStyle;
  /** 窗片相对格中心的法向偏移（默认 0，居中于该格） */
  offset?: number;
  /** 是否渲染玻璃厚度双面框（默认 true，双面可见无背面剔除） */
  doubleSided?: boolean;
};

/** Layer 2 静态 Create OBJ 壳体（如链式滑索机壳与导链口） */
export type StaticObjKind = 'chainCasing' | 'chainPorts';
export type ObjStaticSpec = {
  kind: StaticObjKind;
  x: number;
  y: number;
  z: number;
  /** 绕 Z 轴偏航（弧度） */
  yaw?: number;
  scale?: number;
};

/** Layer 3 实时旋转的方块模型部件（默认建模轴为局部 X 轴：传动杆、齿轮、大齿轮；风机扇叶/无轴齿轮在渲染器内自动对齐） */
export type SpinBlockSpec = {
  part: MechPartName;
  x: number;
  y: number;
  z: number;
  axis: Axis;
  /** 转速（转/分），正负号控制转向 */
  rpm: number;
  /** 初始相位（弧度，用于相邻齿轮错半齿啮合） */
  phase?: number;
  /** 可选所属传动网络标识，方便调试核对 */
  network?: string;
};

/** Layer 3 实时旋转的 Create 真 OBJ 轮组 */
export type ObjWheelKind = 'largeWater' | 'smallWater' | 'flywheel' | 'chainWheel' | 'chainShaft';
export type ObjWheelSpec = {
  kind: ObjWheelKind;
  x: number;
  y: number;
  z: number;
  axis: Axis;
  rpm: number;
  phase?: number;
  scale?: number;
  network?: string;
};

/** Layer 3 巨型 Create 风车帆轮（使用真实 白帆 + 帆框 + 安山机壳） */
export type WindmillSpec = {
  x: number;
  y: number;
  z: number;
  /** 风车轴承朝向（帆轮旋转轴即该法向） */
  facing: Cardinal;
  /** 单翼长度（格，典型值 5..12） */
  radius: number;
  rpm: number;
  phase?: number;
  /** 叶片数（默认 4，大塔可取 8） */
  blades?: 4 | 8;
  /** 单翼宽度（默认 2 格） */
  sailWidth?: number;
  network?: string;
};

/** Layer 3 往复蒸汽引擎活塞 */
export type PistonSpec = {
  x: number;
  y: number;
  z: number;
  axis: Axis;
  rpm: number;
  phase?: number;
  /** 行程半幅（米，默认 0.25） */
  stroke?: number;
  network?: string;
};

/** Layer 3 Create 6.0 高空链式滑索（chain_conveyor）上的悬挂纸板箱 */
export type ZipPackageSpec = {
  part?: '捆扎纸箱' | '纸箱';
  /** 初始位置参数 t ∈ [0, 1)，按时间沿双链循环滑动 */
  offset: number;
  /** 箱顶相对链条的下挂高度（米，默认 0.85） */
  dropZ?: number;
  scale?: number;
};

/** Layer 3 Create 6.0 高空链式滑索整条线（两端真 OBJ 链轮 + 双股运动铁链 + 滑动纸箱） */
export type ZipLineSpec = {
  from: V3;
  to: V3;
  /** 链轮转速（RPM），决定链条与纸箱行进速度 */
  rpm: number;
  phase?: number;
  /** 链条中点自然垂度（米，默认 0.35） */
  sag?: number;
  /** 链轮有效半径（米，用于把 RPM 换算成线速度，默认 0.95） */
  wheelRadius?: number;
  /** 沿线循环滑动的纸板箱清单 */
  packages?: readonly ZipPackageSpec[];
  /** 是否自动在两端挂载 chain_conveyor 真 OBJ 机壳、链轮与中心轴（默认 true） */
  withPulleys?: boolean;
  network?: string;
};

/** Layer 3 动画水渠 / 水面矩形（复用 边城/水池.tsx 的 32 帧原版水面着色器） */
export type WaterRectSpec = {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
};

/** 三层动静分离的统一边城场景片（B1 / B2 / B3 / B6 各自独立产出，最终零冲突合并） */
export type MechScenePart = {
  cuboids: MechCuboid[];
  models: ModelCell[];
  windows: ConnectedWindowSpec[];
  staticObjs: ObjStaticSpec[];
  spinners: SpinBlockSpec[];
  wheels: ObjWheelSpec[];
  windmills: WindmillSpec[];
  pistons: PistonSpec[];
  zipLines: ZipLineSpec[];
  waters: WaterRectSpec[];
};

export const createEmptyMechPart = (): MechScenePart => ({
  cuboids: [],
  models: [],
  windows: [],
  staticObjs: [],
  spinners: [],
  wheels: [],
  windmills: [],
  pistons: [],
  zipLines: [],
  waters: [],
});

/** 合并多路工班（B1/B2/B3 等）产出的 MechScenePart，纯函数零副作用 */
export const mergeMechParts = (parts: readonly MechScenePart[]): MechScenePart => {
  const out = createEmptyMechPart();
  for (const p of parts) {
    for (const c of p.cuboids) out.cuboids.push(c);
    for (const m of p.models) out.models.push(m);
    for (const w of p.windows) out.windows.push(w);
    for (const o of p.staticObjs) out.staticObjs.push(o);
    for (const s of p.spinners) out.spinners.push(s);
    for (const wh of p.wheels) out.wheels.push(wh);
    for (const wm of p.windmills) out.windmills.push(wm);
    for (const pi of p.pistons) out.pistons.push(pi);
    for (const zl of p.zipLines) out.zipLines.push(zl);
    for (const wa of p.waters) out.waters.push(wa);
  }
  return out;
};

/** 判断部件是否空（用于 BorderTown 骨架过渡期跳过零实例绘制） */
export const isMechPartEmpty = (p: MechScenePart): boolean =>
  p.cuboids.length === 0 &&
  p.models.length === 0 &&
  p.windows.length === 0 &&
  p.staticObjs.length === 0 &&
  p.spinners.length === 0 &&
  p.wheels.length === 0 &&
  p.windmills.length === 0 &&
  p.pistons.length === 0 &&
  p.zipLines.length === 0 &&
  p.waters.length === 0;
