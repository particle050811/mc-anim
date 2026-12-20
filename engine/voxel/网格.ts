// 网格（纯函数，不碰 three）：一个区段的方块（lib/体素/生成.ts 的 `VoxelGrid`）→ 几何。方块的面、贴图、染色路查 lib/真实方块表.ts，画法见 lib/体素/材质.ts。
// 以格为单位：第 L 级一格 2^L 米，画的时候整块放大，一格还是铺一整张贴图（Voxy 远处也是）。
// 照 Voxy（voxy/src/main/java/me/cortex/voxy/client/core/rendering/building/RenderDataFactory.java、util/ScanMesher2D.java）做：
// - 面剔除：贴着整格不透明方块的面不画；同种的水挨着水不画（Voxy 的 cullsSame）。树叶第 0 级照游戏「高品质」（叶子之间的面都画），粗级照 Voxy 画成实心树叶（叶子之间、被叶子挡住的面都剔掉）。
// - 区段边（照 MC 原版：一块只按自己建，拼的时候再剔边上的面）：apron 那一圈（体素块 x、y 各多一格）不读，当整格不透明的哨兵，
//   边列上朝外的单面侧面（含海底台阶朝外那段，剔面方向朝外的当没被剔）一律另放「裙边」四组，剔面方向朝外、朝向不朝外的剔掉。区段包不存邻居那一圈（用户 11-27 定去掉：存一份邻居的副本，两边会对不上），
//   所以要邻居才知道的面交给拼缝：`buildSeamMesh` 拿本段这一侧的边列（`sectionEdges`）和同级邻段朝回来的那条边列，按真邻居重出这一侧的外向面和剔面方向朝这一侧的面，放普通组；
//   邻段在画时 普通组 + 拼缝 = 带着邻段那一圈整段建（网格.test.ts 拼缝那条），只差同一格两张同向面一张靠邻居定、一张不靠又排在前面的（两张都出，原来只留后一张）。
//   每帧按邻居挑（lib/体素/世界.tsx）：这一侧同一级的邻居也在画、拼缝建好了，就画拼缝、藏裙边；邻居是另一级或不在画，画整条裙边，免得交界漏缝。拼缝不进阴影图（阴影照旧画裙边）。
//   为什么不总画裙边：裙边是竖墙，从高处往下看几乎侧对镜头；three 的对数深度在片元着色器写 gl_FragDepth，开 MSAA 时一个像素里各采样点共用像素中心的深度，
//   侧对镜头的墙把深度外推到像素中心，会比挡在它前面的地面还近，抢走几个采样点，于是 6-3 从高空往下看时第 1 级区段边上有一条条 1 像素的土色直线（关对数深度、关 MSAA 或不画裙边都没了）。
// - 贪心合并：同一平面上挨着的整格面，贴图、叠加层、染色、类别、在格子里的深度、面内 UV 映射都一样的，按行扫再往下一行并成长方形（ScanMesher2D），uv 跟着拉长、贴图按格平铺（着色器里取 fract）。
// - 按朝向分组：+x -x +y -y +z -z、「不沿轴」（花草的十字面）、「两面沿轴」（花草里两面画的沿轴面，见下）八组，再加 +x -x +y -y 四组裙边，
//   画的时候背对镜头的整组不画（Voxy 按区段、按朝向剔除）；后两组哪边都看得见，总画。
// - 按材质分：实心、镂空（第 0 级的树叶等）、实心树叶（粗级）、水、花草（不挡光的小东西，屏幕 AO 里不挡也不压，见 lib/体素/材质.ts）、半透明（渲染层 2：冰、染色玻璃、暮色力场，
//   照水逐网格画、不写深度；同种的挨着不画，照游戏 HalfTransparentBlock 的 skipRendering：只比方块、不比属性，不同种的半透明方块之间照画）。
//   面表的明暗字段标了满亮的（模型 forge_data block_light 15）不受光照，顶点「两面」那格记 1（半透明、镂空两种材质认，lib/体素/材质.ts）。
// - 暮色城堡门（条件面，关键帧方块.py 的 DOOR_LOADER）：每面四个象限，符文层五种连法都导了，照 CastleDoorModel 看这一象限两边和斜角的邻居是不是门，只画对上的那张；
//   底色象限在前、符文在后，顶点一样，后画的盖住先画的。区段边上看不到的邻居当不是门。
// - 暮色力场（条件面，sourcing/extract/关键帧方块.py 的 FF_EXTRA）：板、端帽导表时按状态定好；斜角板要不要、相邻力场之间的面剔不剔照暮色
//   ForceFieldModel 当场算：斜角连着 = 两个方向都连 且 cornerConnects（任一边的邻居是整格方块或同向连着的力场，整格不透明当 isFaceSturdy）；
//   连着的那块（板、斜角）朝 s 的面，s 那边的邻居是力场、且它连着这块按 s 的轴镜像过去的方向，就不画（skipRender）。
//   力场之间不用上面的同种剔面（ForceFieldBlock 直接继承 Block）。邻居的连接要再往外看一格，区段边上看不到的当没有。
// - 花草两面画（用户 11-16 定做，照 Linker「Blender 精简」的「植被 · 双面」）：方块模型里同一张面片正反各一张面（草的十字面、海草的四片），
//   只出一张，花草材质两面都画（`twoSidedTable`）。背面贴图原来多半是左右镜像的，顶点里记着，着色器在背面把 u 翻回去；
//   没配对的面照旧单面，着色器在背面丢掉。法线、光照、阴影不用另管：体素材质平面着色、法线按屏幕导数算，总朝镜头；花草不投影。
// - 挡光面（`shadowPlanes`，只进阴影图）：区段里每隔 `shadowPlaneCells` 格一道竖线，线两边按裙边的规矩出被剔掉的侧面。阴影图只画背光面，
//   受光的台阶面离挡它的背光面不到一个偏移（级联阴影.ts 往光源挪两个阴影像素）就漏光；32×32 时这些线就是区段边，裙边在阴影图里多挡一层，
//   区段改成 64×64 后少了中间那道，6-穿塔斩首领 1060 的洞壁漏出棋盘格光斑。补回来以后阴影和 32×32 时一样（用户 11-16 定修到和改前一样暗）。
// - 随机模型（方块表的 变体，真实方块表.ts、方块随机.ts）：第 0 级、体素块带了游戏原点的（区段包导入的地形）才照游戏按方块坐标挑候选。
//   只差贴图和 uv 转法的整块实心（石头、地狱岩、深板岩、木板……，真实方块表.ts 的 shaderSet）网格照第一个候选建、照常合并，
//   顶点「两面」那格记 1 + 朝向 + 8 × 套号，片元按格子的游戏坐标挑（材质.ts 的 exactVariantGlsl，区段的游戏原点是 `game`）；合并签名带套号，不和别的方块并。
//   别的（台阶、栅栏、火、巨型方块……）网格逐块挑，面取候选的，剔面、材质、染色照它的方块（候选属性一样）；候选之间 uv 不一样，并不到一起。
//   粗级一格不是一块方块，照旧画第一个（草方块这类顶面还按 转 随机转）。
// - 面朝向亮度不烤进顶点（不照 Voxy 的 computeDirectionalFaceTint）：明暗全交给灯算，和导出网格（lib/方块网格.tsx）一致（用户 10-04 定）。
// - 环境光遮蔽不在网格里：照 Voxy 用屏幕空间的（lib/体素/屏幕AO.tsx），网格不算顶点 AO，四个角一样亮，合并得更多。
// - 海底层（体素块的 `海底抬高`，engine/voxel/区段包.ts「海底层」，用户 11-23 定）：粗格子里海底面画在子级平均出来的真实高度，不画在格子边上。存档里粗级的陆地也用这层（抬的同样是每列最高的整格方块）。
//   抬的是这列最高那块整格方块（海底）的顶面，往上伸进上面那格（水、水草），抬 r 格（0 < r < 1）：
//   · 顶面挪到 k + 1 + r，不参加合并（各列 r 不一样）；
//   · 四个侧面另出一条竖面（台阶）补上 [k + 1, k + 1 + r] 里露出来的那段：邻列那一格（k + 1）是整格的不出，邻列海底在同一格（k）的从它抬到的高度起，
//     邻列 k 不是整格的（更深）从 k + 1 起（k 那格本身的侧面照常出）；挨着区段边的整段归裙边，露出来的那段由拼缝按邻段的边列出；
//   · 上面那格的水草（花草）跟着抬 r，不被海底埋掉；水面照旧在海面高度，透水的深度从深度缓冲来，几何对了就对了。
import type { BlockTable } from './真实方块表.ts';
import { faceStride } from './面格式.ts';
import { variantPicker } from './方块随机.ts';
import { seabedSteps } from './区段数据.ts';
import type { VoxelGrid, PaletteEntry } from './生成.ts';

// 一组面（同一种材质）：每个顶点 位置 xyz（相对体素块原点、以格为单位 × 64，Int16）、uv（× 16，Int16）、
// 贴图（底层号 + 4096 × 乘染色 + 8192 × 随机转；叠加层 + 4096 × 叠加层满亮，65535 = 没有；另一面的贴图号 + 4096 × 乘染色：侧面存这块方块的顶面、顶面存它的侧面，65535 = 没有，远处两面按它混成一样的颜色，见 lib/体素/材质.ts 的 台阶并色；
// 两面：0 = 单面，1 = 两面画、背面贴图照正面，S + 1 = 两面画、背面 u 换成 S − u（u 以 1/16 张贴图为单位，同 uv），只有花草用，花草再加 32 × 朝面心的方向（`markTowardCenter`）；实心里这格是着色器挑随机模型的标记，见文件头；半透明、镂空里是满亮）、颜色（染色 rgb，sRGB 字节；第 4 个字节 = 255 − 贴图发光，真实方块表.ts 的 贴图发光，不发光的是 255）。
// 面按朝向排好：段[g]～段[g + 1] 是第 g 组（+x -x +y -y +z -z 不沿轴 两面沿轴，再是 +x -x +y -y 的裙边，见文件头）
// 批绘制工人可把四角相同的 tex、col 每面只写一份，传给 GPU 前再展开。花草的四角清除方向不同，不能合并。
export type FaceGroup = { n: number; pos: Int16Array; uv: Int16Array; tex: Uint16Array; col: Uint8Array; segment: number[]; perFace?: true };
// game：着色器挑随机模型用的区段游戏原点：顶点位置（格）(x, y, z) 那格是游戏方块 (game[0] + x, game[1] + z, game[2] − y)；不挑的（粗级、不带游戏原点）没有
export type SectionMesh = { 实心: FaceGroup; 镂空: FaceGroup; 实心树叶: FaceGroup; 水: FaceGroup; 花草: FaceGroup; 半透明: FaceGroup; shadowPlanes: FaceGroup; faceCount: number; game?: [number, number, number] };
// 区段一侧的边列（拼缝用，见文件头）：vox[k * len + t]，t 沿着边走（朝 ±x 的沿 y，朝 ±y 的沿 x）；at = 这一列在核心里的下标（横着那个轴）。
// inner 是往里一列（同排法）：边列上「剔面方向朝里」的面要它剔，同一格同一朝向几张面谁留下（见 buildSeamMesh）也要它定。
// 色板只留这四条边用到的（四条共用一份），raise 是边列的海底层（没有是 null），gameOrigin 同 体素块 的（挑随机模型用）
export type EdgeStrip = { origin: [number, number, number]; cell: number; nz: number; len: number; at: number; palette: PaletteEntry[]; vox: Uint16Array; inner: Uint16Array; raise: Uint8Array | null; gameOrigin?: [number, number, number] };
export const sectionEdges = (voxels: VoxelGrid): EdgeStrip[] => {
  const { nx, ny, nz, vox, floorRaise } = voxels, sz = nx * ny;
  const remap = new Int32Array(voxels.palette.length).fill(-1), palette: PaletteEntry[] = [voxels.palette[0]!];
  remap[0] = 0;
  return [0, 1, 2, 3].map((d) => {
    const alongX = d >= 2, len = alongX ? nx - 2 : ny - 2, at = d === 0 ? nx - 3 : d === 2 ? ny - 3 : 0;
    const inward = d === 0 || d === 2 ? -1 : 1;
    const col = (t: number, c = at) => (alongX ? (c + 1) * nx + t + 1 : (t + 1) * nx + c + 1);
    const out = new Uint16Array(len * nz), inner = new Uint16Array(len * nz);
    let raise: Uint8Array | null = null;
    for (let t = 0; t < len; t++) {
      const c = col(t), ci = col(t, at + inward);
      // 外列先于内列登记色板；避免为每个格子创建两组下标和目标数组。
      for (let k = 0; k < nz; k++) {
        const outerBlock = vox[k * sz + c]!, innerBlock = vox[k * sz + ci]!;
        if (remap[outerBlock]! < 0) remap[outerBlock] = palette.push(voxels.palette[outerBlock]!) - 1;
        if (remap[innerBlock]! < 0) remap[innerBlock] = palette.push(voxels.palette[innerBlock]!) - 1;
        out[k * len + t] = remap[outerBlock]!;
        inner[k * len + t] = remap[innerBlock]!;
      }
      if (floorRaise?.[c]) (raise ??= new Uint8Array(len))[t] = floorRaise[c]!;
    }
    return { origin: voxels.origin, cell: voxels.cell, nz, len, at, palette, vox: out, inner, raise, ...(voxels.gameOrigin ? { gameOrigin: voxels.gameOrigin } : {}) };
  });
};

export const posScale = 64;
export const groupCount = 12;
export const crossGroup = 6; // 不沿轴（十字面）
export const twoSidedGroup = 7; // 两面沿轴
export const skirtGroupStart = 8; // 第 裙边起 + d 组是朝 d（0～3：+x -x +y -y）的裙边
export const uvScale = 16;
export const shadowPlaneCells = 32; // 挡光面的间隔（格），见文件头
const shadowOnly = 5; // 挡光面在第几套面组（前五套是五种材质）
const translucentSet = 6; // 半透明在第几套（排在挡光面后面，前六套的号不动）
const plantSet = 4; // 花草在第几套
// 暮色力场的方向（照 ExtraDirection 的顺序：下 上 北 南 西 东，再是 12 个斜角），见文件头
// 六个基本方向在格子里的步子：[di, dj, dk]（场景 +y 是北）；斜角 = 哪两个基本方向；镜像[轴][方向]（轴 0 X 西东、1 Y 下上、2 Z 北南）
const ffStep = [[0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0], [-1, 0, 0], [1, 0, 0]] as const;
const ffCornerDirs = [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5], [3, 4], [3, 5]] as const;
const ffMirror = [
  [0, 1, 2, 3, 5, 4, 6, 7, 9, 8, 10, 11, 13, 12, 15, 14, 17, 16],
  [1, 0, 2, 3, 4, 5, 10, 11, 12, 13, 6, 7, 8, 9, 14, 15, 16, 17],
  [0, 1, 3, 2, 4, 5, 7, 6, 8, 9, 11, 10, 12, 13, 16, 17, 14, 15],
] as const;
const ffAxis = [1, 1, 2, 2, 0, 0]; // 基本方向在哪个轴
const sceneDirToFf = [5, 4, 2, 3, 1, 0]; // 场景朝向（+x -x +y -y +z -z）→ 基本方向号
// 暮色城堡门（条件面，关键帧方块.py 的 DOOR_LOADER）：条件 = 64 + (轴 × 4 + 象限) × 5 + 连法；各轴面内的四个方向（ConnectionLogic.AXIS_PLANE_DIRECTIONS，号同 ffStep）
const doorCodeBase = 64;
const doorPlane = [[1, 2, 0, 3], [2, 5, 3, 4], [1, 5, 0, 4]] as const; // x：上 北 下 南；y：北 东 南 西；z：上 东 下 西

class FaceBuffer {
  // 贴图发光（方块表的 textureGlow），写进第 4 个颜色字节
  readonly glow: Uint8Array;
  readonly stride: number;
  constructor(glow: Uint8Array, perFace: boolean) {
    this.glow = glow;
    this.stride = perFace ? 4 : 16;
  }
  n = 0;
  // 组可能一直为空；第一次写入才分配，避免为没有用到的材质、朝向清零大数组。
  pos = new Int16Array(0);
  uv = new Int16Array(0);
  tex = new Uint16Array(0);
  col = new Uint8Array(0);
  grow() {
    const capacity = this.pos.length ? this.pos.length / 12 * 2 : 256;
    const pos = new Int16Array(capacity * 12), uv = new Int16Array(capacity * 8);
    const tex = new Uint16Array(capacity * this.stride), col = new Uint8Array(capacity * this.stride);
    pos.set(this.pos);
    uv.set(this.uv);
    tex.set(this.tex);
    col.set(this.col);
    this.pos = pos;
    this.uv = uv;
    this.tex = tex;
    this.col = col;
  }
  // 四个角（从外面看逆时针）、uv、贴图、染色
  push(corners: ArrayLike<number>, uv: ArrayLike<number>, t0: number, t1: number, red: number, green: number, blue: number, otherTex: number, twoSided = 0) {
    if ((this.n + 1) * 12 > this.pos.length) this.grow();
    const vertexBase = this.n * 4;
    for (let k = 0; k < 4; k++) {
      this.pos[(vertexBase + k) * 3] = Math.round(corners[k * 3] * posScale);
      this.pos[(vertexBase + k) * 3 + 1] = Math.round(corners[k * 3 + 1] * posScale);
      this.pos[(vertexBase + k) * 3 + 2] = Math.round(corners[k * 3 + 2] * posScale);
      this.uv[(vertexBase + k) * 2] = Math.round(uv[k * 2] * uvScale);
      this.uv[(vertexBase + k) * 2 + 1] = Math.round(uv[k * 2 + 1] * uvScale);
    }
    const end = (this.n + 1) * this.stride;
    for (let i = end - this.stride; i < end; i += 4) {
      this.tex[i] = t0;
      this.tex[i + 1] = t1;
      this.tex[i + 2] = otherTex;
      this.tex[i + 3] = twoSided;
      this.col[i] = red;
      this.col[i + 1] = green;
      this.col[i + 2] = blue;
      this.col[i + 3] = 255 - this.glow[t0 & 4095];
    }
    this.n++;
  }
  // 花草（清草用，材质.ts 的 plantClearVertex）：刚放进来的面每个顶点记朝面心的方向，x、y 各 0 / 1 / 2（往负 / 不动 / 往正），编成 32 × (x + 3y) 加进「两面」那格。
  // 着色器把顶点往面心挪 0.4 格再判在不在清草矩形里：十字面四个顶点（各离面心 0.45 格，按位置偏移最多再偏 0.25 格）都落回自己那格，整张面一起清或一起留
  markTowardCenter() {
    const v = (this.n - 1) * 4, pos = this.pos;
    const cx = pos[v * 3]! + pos[v * 3 + 3]! + pos[v * 3 + 6]! + pos[v * 3 + 9]!, cy = pos[v * 3 + 1]! + pos[v * 3 + 4]! + pos[v * 3 + 7]! + pos[v * 3 + 10]!;
    for (let k = 0; k < 4; k++) {
      const x = pos[(v + k) * 3]! * 4, y = pos[(v + k) * 3 + 1]! * 4;
      this.tex[(v + k) * 4 + 3] += 32 * ((cx > x ? 2 : cx < x ? 0 : 1) + 3 * (cy > y ? 2 : cy < y ? 0 : 1));
    }
  }
}
const packFaceGroup = (bs: FaceBuffer[]): FaceGroup => {
  const faceCount = bs.reduce((s, b) => s + b.n, 0);
  const stride = bs[0]!.stride;
  const out: FaceGroup = { n: faceCount, pos: new Int16Array(faceCount * 12), uv: new Int16Array(faceCount * 8), tex: new Uint16Array(faceCount * stride), col: new Uint8Array(faceCount * stride), segment: [0] };
  if (stride === 4 && faceCount) out.perFace = true;
  let at = 0;
  for (const buffer of bs) {
    if (buffer.n) {
      out.pos.set(buffer.pos.subarray(0, buffer.n * 12), at * 12);
      out.uv.set(buffer.uv.subarray(0, buffer.n * 8), at * 8);
      out.tex.set(buffer.tex.subarray(0, buffer.n * stride), at * stride);
      out.col.set(buffer.col.subarray(0, buffer.n * stride), at * stride);
    }
    at += buffer.n;
    out.segment.push(at);
  }
  return out;
};

export type MeshFaceUpdate = [number, Float32Array][];
export type MeshTable = Pick<BlockTable, 'faceTable' | 'meshData'>;

// 每个工人各记一份已收体素号。工人按消息顺序执行，面表只增不改，
// 因此主网格、边列和后续跨画布的区段能共用已发的面，不用在每个线程解整张方块表。
export const meshFaceUpdates = ({ faceTable, meshData }: MeshTable) => {
  const sent = new Uint8Array(faceTable.length);
  const { stone, random } = meshData;
  const take = (palette: readonly PaletteEntry[], other?: readonly PaletteEntry[]): MeshFaceUpdate => {
    const update: MeshFaceUpdate = [];
    const add = (v: number) => {
      if (sent[v]) return;
      sent[v] = 1;
      update.push([v, faceTable[v]!]);
    };
    // 候选由工人按游戏坐标挑。色板也可能直接存一个写死的候选号。
    const addFamily = (v: number) => {
      if (sent[v]) return;
      add(v);
      const count = random.count[v] ?? 0;
      for (let i = 0; i < count; i++) add(random.count.length + random.from[v]! + i);
    };
    add(0);
    addFamily(stone); // 拼缝在较浅邻居的下方补石，源色板不一定包含它
    for (const { v } of palette) addFamily(v);
    if (other) for (const { v } of other) addFamily(v);
    return update;
  };
  // 结构化克隆若在发送时抛错，下一件任务仍要补齐这些面。
  const rollback = (update: MeshFaceUpdate) => {
    for (const [v] of update) sent[v] = 0;
  };
  return { take, rollback };
};

// 工人只需要属性和这批色板涉及的模型，离线核对也从同一份方块表建相同的函数。
export const sectionMesher = ({ faceTable, meshData }: MeshTable, packBatches = false) => {
  const { textureGlow, random, blockId, castleDoor, stone: STONE, shaderSet } = meshData;
  const pickVariant = variantPicker(random);
  // 面表里有按需拼接的多部件状态。热循环只对每种方块查一次属性，之后访问普通数组。
  const faceCache = new Array<Float32Array>(faceTable.length);
  const facesOf = (voxel: number) => faceCache[voxel] ??= faceTable[voxel]!;
  const { full: FULL, leaf: LEAF, layer: CLS, tint: TINT, spin: SPIN, offset: OFFS, plant: PLANT } = meshData.blockProps;

  // 和 `keyGrid` 一样只作同步调用的暂存区；合组仍复制到独立数组，后续区段不会覆盖已返回的网格。保留各组的容量，省掉每个区段重新分配的开销。
  // 水和半透明仍走 three 逐网格路径。导出、离线分析和旧调用方保持逐顶点布局。
  const bufferSets = Array.from({ length: 7 }, (_, group) => {
    const packed = packBatches && (group < 3 || group === shadowOnly);
    return Array.from({ length: groupCount }, () => new FaceBuffer(textureGlow, packed));
  });
  // 力场（条件面）：0 = 还没看，1 = 不是，2 + 连着的基本方向（6 位）= 是（板的面在 = 那个方向连着）
  const ffCache = new Int16Array(faceTable.length);
  const ffInfo = (voxel: number) => {
    if (ffCache[voxel]) return ffCache[voxel];
    const faces = facesOf(voxel);
    let conditional = false, primary = 0;
    for (let faceOff = 0; faceOff < faces.length; faceOff += faceStride) {
      const code = faces[faceOff + 5] >> 2;
      if (!code || code >= doorCodeBase) continue;
      conditional = true;
      if ((code - 1) >> 1 < 6 && (code - 1) & 1) primary |= 1 << ((code - 1) >> 1);
    }
    return (ffCache[voxel] = conditional ? 2 + (primary << 1) : 1);
  };
  // 台阶并色用的「另一面」（见 面组 的贴图）：朝 d 的面配的贴图号 + 4096 × 乘染色。侧面（d 0～3）配顶面，顶面（d 4）配第一个侧面，别的 65535
  // 体素号连续且方块表不变，用定长表替代每个输出面的 Map 查找；0 留给未计算，实际贴图号加一保存。
  const otherFaceCache = new Uint32Array(faceTable.length * 2);
  const otherFaceTex = (voxel: number, dir: number) => {
    if (dir > 4) return 65535;
    const k = voxel * 2 + (dir === 4 ? 1 : 0);
    const cached = otherFaceCache[k];
    if (cached) return cached - 1;
    const faces = facesOf(voxel);
    let t = 65535;
    for (let faceOff = 0; faceOff < faces.length; faceOff += faceStride)
      if (dir === 4 ? faces[faceOff] < 4 : faces[faceOff] === 4) {
        t = faces[faceOff + 2] + (faces[faceOff + 4] ? 4096 : 0);
        break;
      }
    otherFaceCache[k] = t + 1;
    return t;
  };
  // 花草两面画（见文件头）：一种方块的每张面出不出、怎么出。-1 = 是别的面的背面，不出；0 = 单面；1、S + 1 = 两面（同顶点里的「两面」）。
  // 配对：都不沿轴或朝向相反，四个角重合、绕向相反，贴图、叠加、染色、远处另一面都一样，都不剔；背面的 v 和正面逐角相同，u 逐角相同或者逐角加起来是同一个数 S。
  // 配不上的（向日葵正反两张贴图、u v 换了轴的）两张照旧各出各的。只配花草：别的材质单面画。
  // 拼缝跳格用：第 s 位 = 有朝 s 或剔面方向朝 s 的面（拼缝可能要出的），第 4 + s 位 = 有朝 s 但剔面方向不朝 s 的面（邻居挡住也可能出的）
  const seamKindCache = new Int16Array(faceTable.length).fill(-1);
  const seamKind = (voxel: number) => {
    if (seamKindCache[voxel] >= 0) return seamKindCache[voxel];
    const faces = facesOf(voxel);
    let bits = 0;
    for (let f = 0; f < faces.length / faceStride; f++) {
      const dir = faces[f * faceStride], cullDir = faces[f * faceStride + 1];
      if (dir < 4) bits |= (1 << dir) | (cullDir !== dir ? 16 << dir : 0);
      if (cullDir < 4) bits |= 1 << cullDir;
    }
    return (seamKindCache[voxel] = bits);
  };
  const twoSidedCache: Int32Array[] = [];
  const buildTwoSided = (voxel: number) => {
    const faces = facesOf(voxel);
    const nf = faces.length / faceStride;
    const table = new Int32Array(nf);
    twoSidedCache[voxel] = table;
    if (!PLANT[voxel]) return table;
    for (let a = 0; a < nf; a++) {
      const fa = a * faceStride, da = faces[fa];
      if (table[a] || faces[fa + 1] !== 6) continue;
      for (let b = a + 1; b < nf; b++) {
        const fb = b * faceStride, db = faces[fb];
        if (table[b] || faces[fb + 1] !== 6 || (da === 6 ? db !== 6 : db !== (da ^ 1))) continue;
        if (faces[fa + 2] !== faces[fb + 2] || faces[fa + 3] !== faces[fb + 3] || faces[fa + 4] !== faces[fb + 4] || otherFaceTex(voxel, da) !== otherFaceTex(voxel, db)) continue;
        // b 的第 m 角和 a 的第 0 角重合；绕向相反，a 的第 c 角对 b 的第 (m − c) mod 4 角
        let m = -1;
        for (let c = 0; c < 4 && m < 0; c++) if (faces[fb + 6 + c * 3] === faces[fa + 6] && faces[fb + 7 + c * 3] === faces[fa + 7] && faces[fb + 8 + c * 3] === faces[fa + 8]) m = c;
        if (m < 0) continue;
        let ok = true, same = true, sum = NaN;
        for (let c = 0; c < 4 && ok; c++) {
          const bc = (m - c + 4) % 4;
          for (let t = 0; t < 3; t++) if (faces[fa + 6 + c * 3 + t] !== faces[fb + 6 + bc * 3 + t]) ok = false;
          const ua = Math.round(faces[fa + 18 + c * 2] * 16), ub = Math.round(faces[fb + 18 + bc * 2] * 16);
          if (faces[fa + 19 + c * 2] !== faces[fb + 19 + bc * 2]) ok = false;
          if (ua !== ub) same = false;
          if (c === 0) sum = ua + ub;
          else if (ua + ub !== sum) sum = NaN;
        }
        if (!ok || (!same && !(sum > 0))) continue;
        table[a] = same ? 1 : sum + 1;
        table[b] = -1;
        break;
      }
    }
    return table;
  };
  // 每个朝向的面内两个轴（u 轴、v 轴）：合并时在面内按 u 行、v 列扫
  const faceAxes = [[1, 2], [1, 2], [0, 2], [0, 2], [0, 1], [0, 1]];
  // 面内 UV 只由方块模型决定，不随区段、合并宽高改变；每种模型算一次，免去每个矩形找角和分配 du/dv。
  // 用 Float64 保存差值，保持 JS 数值计算的精度和乘加顺序。
  const mergedUvCache: Float64Array[] = [];
  const buildMergedUv = (voxel: number) => {
    const faces = facesOf(voxel);
    const table = new Float64Array(faces.length / faceStride * 6);
    for (let faceOff = 0; faceOff < faces.length; faceOff += faceStride) {
      if (!faces[faceOff + 29]) continue;
      const ua = faceAxes[faces[faceOff]][0], va = faceAxes[faces[faceOff]][1];
      let s00 = 0, s10 = 0, s01 = 0;
      for (let corner = 3; corner >= 0; corner--) {
        const cu = faces[faceOff + 6 + corner * 3 + ua], cv = faces[faceOff + 6 + corner * 3 + va];
        if (cu === 0 && cv === 0) s00 = corner;
        if (cu === 1 && cv === 0) s10 = corner;
        if (cu === 0 && cv === 1) s01 = corner;
      }
      const at = faceOff / faceStride * 6;
      table[at] = faces[faceOff + 18 + s00 * 2];
      table[at + 1] = faces[faceOff + 19 + s00 * 2];
      table[at + 2] = faces[faceOff + 18 + s10 * 2] - table[at];
      table[at + 3] = faces[faceOff + 19 + s10 * 2] - table[at + 1];
      table[at + 4] = faces[faceOff + 18 + s01 * 2] - table[at];
      table[at + 5] = faces[faceOff + 19 + s01 * 2] - table[at + 1];
    }
    mergedUvCache[voxel] = table;
    return table;
  };
  // 合并签名：面在格子里的深度 + 面内 UV 映射（上面那六个数）+ 两面，一样才能并，否则下半砖挨上半砖时顶面错半格、横放原木 x 挨 z 时树皮纹转错 90°。
  // 照 Linker 游戏端的合并键（RenderableBakeGreedyMesher$GreedyGroupKey 的 plane 和四角 UV）。
  // 编号按出现先后给，只用来比相等，各 Worker 各编一套不影响网格；整张方块表只有 179 种（11-16 数的），键里留了 10 位。
  const mergeSigBits = 10;
  const mergeSigCache: Int32Array[] = [];
  const mergeSigIds = new Map<string, number>();
  // 着色器挑随机模型的（见文件头）另一套签名，带套号
  const mergeSigExactCache: Int32Array[] = [];
  const buildMergeSig = (voxel: number, exactSet = 0) => {
    const faces = facesOf(voxel);
    const uvTable = mergedUvCache[voxel] || buildMergedUv(voxel);
    const twoSided = twoSidedCache[voxel] || buildTwoSided(voxel);
    const sig = new Int32Array(faces.length / faceStride);
    for (let faceOff = 0; faceOff < faces.length; faceOff += faceStride) {
      if (!faces[faceOff + 29]) continue;
      const at = faceOff / faceStride;
      const depth = faces[faceOff + 6 + (faces[faceOff] >> 1)];
      const text = `${depth},${Array.from(uvTable.subarray(at * 6, at * 6 + 6)).join(',')}${twoSided[at] ? `,${twoSided[at]}` : ''}${exactSet ? `,s${exactSet}` : ''}`;
      let id = mergeSigIds.get(text);
      if (id === undefined) {
        id = mergeSigIds.size;
        if (id >= 2 ** mergeSigBits) throw new Error(`网格合并签名超过 ${2 ** mergeSigBits} 种，键放不下，要重排键的位`);
        mergeSigIds.set(text, id);
      }
      sig[at] = id;
    }
    (exactSet ? mergeSigExactCache : mergeSigCache)[voxel] = sig;
    return sig;
  };
  // 键：合并签名、贴图、叠加层、染色、类别、是不是裙边都一样才并（数值放得下 53 位：10 + 14 + 12 + 12 + 3 + 1 + 1）
  const mergeKey = (sig: number, t0: number, t1: number, tk: number, faceSet: number, skirt: boolean) =>
    sig * 2 ** 43 + ((((t0 * 4096 + (t1 === 65535 ? 4095 : t1)) * 4096 + tk) * 8 + faceSet) * 2 + (skirt ? 1 : 0)) * 2 + 1;

  const baseTexture = (faces: Float32Array, off: number, v: number, exact: number, dir: number) =>
    faces[off + 2] + (faces[off + 4] ? 4096 : 0) + (SPIN[v] && !exact && (dir === 4 || dir === 5) ? 8192 : 0);
  const faceSignatures = (v: number, exact: number) =>
    exact ? mergeSigExactCache[v] || buildMergeSig(v, exact) : mergeSigCache[v] || buildMergeSig(v);
  // 各区段串行建网，只在本次合并前读写。不清旧键，是否可以用由本区段的标记决定。
  let cubeFace = new Int32Array(0), cubeKey = new Float64Array(0), cubeShadow = new Float64Array(0);
  const hash3 = (x: number, y: number, z: number) => {
    let hash = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f);
    hash = Math.imul(hash ^ (hash >>> 13), 0x5bd1e995);
    return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
  };

  // 合并用的格子（按朝向、按层）：键（0 = 这格没有能合并的面）和代表面（体素值、面号），用完清零，几块之间复用
  let keyGrid = new Float64Array(0);
  let faceGrid = new Int32Array(0);
  // 记录各行曾写入的 u 范围，合并时不用把整块体积里的空格再扫六遍；行尾为 0 表示空行，扫描后重置供下个区段复用。
  // 高区段有大量空行。只有首次写入时才给整行分配连续格，扫描顺序仍按朝向和层。
  let rowOffset = new Int32Array(0);
  const reserveCells = (count: number) => {
    const size = Math.max(count, 65536, Math.ceil(keyGrid.length * 1.5));
    const keys = new Float64Array(size), faces = new Int32Array(size);
    keys.set(keyGrid);
    faces.set(faceGrid);
    keyGrid = keys;
    faceGrid = faces;
  };
  let rowStart = new Int32Array(0);
  let rowEnd = new Int32Array(0);
  const belowMask = FULL[STONE] | (LEAF[STONE] << 1) | (CLS[STONE] === 3 ? 4 : 0);

  // 海面：液体的顶面按方块模型画在格子里 h 的高度（水是 14.222/16），第 L 级一格 2^L 米时顶面在 (k + h)·2^L，各级高低不一样，
  // 相邻两级交界处水面错开、中间漏一道亮缝。
  // 体素块给了 `水面`（海面的场景 z）时，跨着最上一格海水的那一格，液体顶面一律画在 水面 − 1 + h（和第 0 级一样高），各级海面齐平；
  // 不给就照旧（湖、河这些不在海面上的水也照旧，粗格子里不知道真实水面在哪）
  const liquidTop = (voxels: VoxelGrid, k: number, modelHeight: number) => {
    if (voxels.waterLevel === undefined || voxels.cell === 1) return k + modelHeight;
    const z0 = voxels.origin[2] + k * voxels.cell;
    if (!(z0 <= voxels.waterLevel - 1 && voxels.waterLevel - 1 < z0 + voxels.cell)) return k + modelHeight;
    return (voxels.waterLevel - 1 + modelHeight - voxels.origin[2]) / voxels.cell;
  };

  // 实心树叶：树叶画成实心（粗级）
  // 拼缝（seam）：buildSeamMesh 拼的 3 列（或 3 行）小格子，只出要邻居才定得了的面（见 buildSeamMesh），坐标、花草偏移按 shift 挪回本区段的位置
  const meshGrid = (voxels: VoxelGrid, solidLeaves: boolean, seam?: { side: number; shift: [number, number] }): SectionMesh => {
    const { nx, ny, nz, vox, palette: palette } = voxels;
    const sz = nx * ny;
    const paletteSize = palette.length;
    const PV = new Uint16Array(paletteSize);
    const occlusionMask = new Uint8Array(paletteSize);
    for (let i = 0; i < paletteSize; i++) {
      PV[i] = palette[i].v;
      const voxel = PV[i];
      occlusionMask[i] = FULL[voxel] | (LEAF[voxel] << 1) | (CLS[voxel] === 3 ? 4 : 0) | (CLS[voxel] === 2 ? 8 : 0);
    }
    // 半透明只被同种的挡（遮挡掩码第 3 位只说「是半透明」，挡没挡再比方块）
    const otherTranslucent = (nPi: number, voxel: number) => (occlusionMask[nPi] & 8) !== 0 && (ffInfo(voxel) > 1 || ffInfo(PV[nPi]) > 1 || blockId[PV[nPi]] !== blockId[voxel]);
    // 暮色力场（见文件头）：(i, j, k) 那格连着的方向（18 位，同 ExtraDirection）；不是力场或在格子外返回 -1
    const ffAt = (i: number, j: number, k: number) => {
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
      const pi = vox[(k * ny + j) * nx + i];
      return pi ? ffInfo(PV[pi]) : 1;
    };
    // 城堡门（见 doorCodeBase）：(i, j, k) 那格这一象限两边、斜角的邻居是不是门，定五种连法里画哪张（CastleDoorModel.getModelData），对得上这张面的条件才画。
    // 放在主循环外：循环里的闭包捕获了 i、j、k，V8 每一格都要新建一份上下文，没有门的区段也跟着慢（12-02 量：浏览器里建网格多七成、首帧多 3～4 秒）
    // 主循环里别再写箭头函数
    const doorAt = (i: number, j: number, k: number) => {
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return false;
      const p = vox[(k * ny + j) * nx + i]!;
      return p !== 0 && castleDoor[PV[p]!] === 1;
    };
    const doorQuadrantShown = (i: number, j: number, k: number, fcode: number) => {
      const dc = fcode - doorCodeBase, type = dc % 5, aq = (dc - type) / 5, q = aq & 3, plane = doorPlane[aq >> 2]!;
      const a = ffStep[plane[q]!]!, b = ffStep[plane[(q + 1) & 3]!]!;
      const s1 = doorAt(i + a[0], j + a[1], k + a[2]), s2 = doorAt(i + b[0], j + b[1], k + b[2]);
      const corner = s1 && s2 && doorAt(i + a[0] + b[0], j + a[1] + b[1], k + a[2] + b[2]);
      const h = q % 2 === 0 ? s1 : s2, v = q % 2 === 0 ? s2 : s1;
      return (corner ? 1 : h ? (v ? 4 : 3) : v ? 2 : 0) === type;
    };
    const ffExtra = (i: number, j: number, k: number) => {
      const info = ffAt(i, j, k);
      if (info < 2) return -1;
      const primary = (info - 2) >> 1;
      let m = primary;
      // 斜角：两个方向都连，且 cornerConnects（任一边的邻居整格不透明，或是同向连着的力场）
      const similar = (rel: number, sim: number) => {
        const [di, dj, dk] = ffStep[rel]!;
        const ni = i + di, nj = j + dj, nk = k + dk;
        if (ni < 0 || nj < 0 || nk < 0 || ni >= nx || nj >= ny || nk >= nz) return false;
        const pi = vox[(nk * ny + nj) * nx + ni];
        if (!pi) return false;
        const v = PV[pi], nInfo = ffInfo(v);
        return FULL[v] === 1 || (nInfo > 1 && ((((nInfo - 2) >> 1) >> sim) & 1) === 1);
      };
      for (let c = 0; c < 12; c++) {
        const [a, b] = ffCornerDirs[c]!;
        if ((primary >> a) & 1 && (primary >> b) & 1 && (similar(a, b) || similar(b, a))) m |= 1 << (6 + c);
      }
      return m;
    };
    // 这一块里用到的染色编号（合并的键里放编号，不放整个颜色）
    const tintIdx = new Int32Array(paletteSize).fill(-1);
    const tints: number[][] = [];
    const tintIdByRgb = new Map<number, number>();
    for (let i = 1; i < paletteSize; i++) {
      if (!TINT[PV[i]]) continue;
      const rgb = palette[i].c;
      const k = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
      let tintId = tintIdByRgb.get(k);
      if (tintId === undefined) {
        tintId = tints.length;
        tints.push(rgb);
        tintIdByRgb.set(k, tintId);
      }
      tintIdx[i] = tintId;
    }
    // 五种材质和挡光面 × 组数 组（八组朝向、四组裙边；挡光面只用前七组朝向）
    const bufs = bufferSets;
    for (const bs of bufs) for (const buffer of bs) buffer.n = 0;
    const apron = 1;
    // 邻居用线性下标偏移；边界在方块处算一次，避免每个面经闭包反复换算坐标、判断四条边。
    const neighborOffset = [1, -1, nx, -nx, sz, -sz];
    const Ni = nx - 2 * apron, Nj = ny - 2 * apron;
    const dims = [Ni, Nj, nz];
    let nextCell = 0;
    const rowCount = 2 * Ni * nz + 4 * Nj * nz;
    if (rowEnd.length < rowCount) {
      rowOffset = new Int32Array(rowCount);
      rowStart = new Int32Array(rowCount);
      rowEnd = new Int32Array(rowCount);
    }
    const dirRowBase = [0, Ni * nz, 2 * Ni * nz, 2 * Ni * nz + Nj * nz, 2 * Ni * nz + 2 * Nj * nz, 2 * Ni * nz + 3 * Nj * nz];
    const corners = new Float64Array(12);
    const uv = new Float64Array(8);
    const putFace = (dir: number, ci: number, cj: number, k: number, key: number, modelFace: number) => {
      const uCell = dir < 2 ? cj : ci;
      const rowInDir = dir < 2 ? ci * nz + k : dir < 4 ? cj * nz + k : k * Nj + cj;
      const row = dirRowBase[dir] + rowInDir;
      if (!rowEnd[row]) {
        rowOffset[row] = nextCell;
        nextCell += dir < 2 ? Nj : Ni;
        if (nextCell > keyGrid.length) reserveCells(nextCell);
        rowStart[row] = uCell;
      } else if (uCell < rowStart[row]) rowStart[row] = uCell;
      const cell = rowOffset[row] + uCell;
      if (uCell >= rowEnd[row]) rowEnd[row] = uCell + 1;
      keyGrid[cell] = key;
      faceGrid[cell] = modelFace;
    };
    // 海底层（见文件头）：每列海底的格号（最高那块整格方块，没有是 −1）、抬多少格（0 = 不抬）；不带这层的体素块不算
    const seamSide = seam ? seam.side : -1, si = seam ? seam.shift[0] : 0, sj = seam ? seam.shift[1] : 0, seamCross = seam ? (seamSide < 2 ? 3 : 12) : 0;
    // 随机模型（见文件头）：第 0 级、知道游戏坐标的才挑；场景格 (X, Y, Z) 是游戏方块 (X + ox, Z + oy, oz − 1 − Y)（区段包.ts 文件头）
    const game = voxels.cell === 1 ? voxels.gameOrigin : undefined;
    const gx0 = game ? game[0] + voxels.origin[0] + si - apron : 0, gy0 = game ? game[1] + voxels.origin[2] : 0, gz0 = game ? game[2] - 1 - voxels.origin[1] - sj + apron : 0;
    // 着色器挑的那格记进顶点的值（见文件头），只有实心材质认
    const exactTag = (voxel: number, dir: number, mi: number) => (game && mi === 0 && shaderSet[voxel] ? 1 + dir + 8 * (shaderSet[voxel]! - 1) : 0);
    // 常见方块每个方向恰好一张可合并的整面，剔除方向就是法向，合并键只依赖色板和朝向。
    // 预先算一次，挨着谁只决定通常面、挡光面、裙边还是不出。位置随机模型、力场等仍逐面挑。
    if (cubeFace.length < paletteSize * 6) {
      const cap = Math.max(paletteSize * 6, cubeFace.length * 2);
      cubeFace = new Int32Array(cap);
      cubeKey = new Float64Array(cap);
      cubeShadow = new Float64Array(cap);
    }
    const sets = new Uint8Array(paletteSize), masks = new Uint8Array(paletteSize);
    const simple = new Uint8Array(paletteSize);
    for (let pi = 1; pi < paletteSize; pi++) {
      const v = PV[pi], exact = game ? shaderSet[v] : 0;
      const layer = CLS[v], leaf = LEAF[v] === 1;
      // 半透明优先于花草，染色玻璃板、力场仍进半透明层。
      const mi = sets[pi] = layer === 3 ? 3 : layer === 2 ? translucentSet : PLANT[v] ? plantSet : leaf && solidLeaves ? 2 : layer === 0 ? 0 : 1;
      masks[pi] = 1 | (solidLeaves && (leaf || FULL[v] === 1) ? 2 : 0) | (layer === 3 ? 4 : 0) | (layer === 2 ? 8 : 0);
      if (OFFS[v] || PLANT[v] || layer === 2 || (game && random.count[v] && !exact)) continue;
      const faces = facesOf(v);
      if (faces.length !== 6 * faceStride) continue;
      let dirs = 0;
      for (let off = 0; off < faces.length; off += faceStride) {
        const dir = faces[off];
        if (dir >= 6 || dir !== faces[off + 1] || !faces[off + 29] || faces[off + 5] >= 2) break;
        dirs |= 1 << dir;
      }
      if (dirs !== 63) continue;
      simple[pi] = 1;
      const signatures = faceSignatures(v, exact);
      for (let face = 0; face < 6; face++) {
        const off = face * faceStride, dir = faces[off], at = pi * 6 + dir;
        const t0 = baseTexture(faces, off, v, exact, dir);
        const t1 = faces[off + 3] < 0 ? 65535 : faces[off + 3];
        const tint = (faces[off + 4] || t1 !== 65535) && tintIdx[pi] >= 0 ? tintIdx[pi] : 4095;
        cubeFace[at] = v * 64 + face;
        cubeKey[at] = mergeKey(signatures[face], t0, t1, tint, mi, false);
        if (mi < 3) cubeShadow[at] = mergeKey(signatures[face], 0, 65535, 4095, shadowOnly, false);
      }
    }
    const raiseByCol = voxels.floorRaise;
    let floorK: Int32Array | undefined, lift: Float64Array | undefined;
    if (raiseByCol?.some((r) => r)) {
      floorK = new Int32Array(sz).fill(-1);
      lift = new Float64Array(sz);
      for (let col = 0; col < sz; col++) {
        if (!raiseByCol[col]) continue;
        let k = nz - 1;
        while (k >= 0 && !(vox[k * sz + col] && FULL[PV[vox[k * sz + col]]])) k--;
        if (k < 0 || k + 1 >= nz) continue;
        floorK[col] = k;
        lift[col] = raiseByCol[col] / seabedSteps;
      }
    }
    for (let k = 0; k < nz; k++) {
      for (let j = apron; j < ny - apron; j++) {
        for (let i = apron; i < nx - apron; i++) {
          const idx = (k * ny + j) * nx + i;
          const pi = vox[idx];
          if (!pi) continue;
          const voxel = PV[pi];
          // 挨着挡光线的那几个朝向（同 edgeDirs 的位），见文件头
          const ci = i - apron, cj = j - apron;
          const planeDirs = seam ? 0 : ((ci + 1) % shadowPlaneCells === 0 && ci + 1 < Ni ? 1 : 0) | (ci % shadowPlaneCells === 0 && ci > 0 ? 2 : 0) | ((cj + 1) % shadowPlaneCells === 0 && cj + 1 < Nj ? 4 : 0) | (cj % shadowPlaneCells === 0 && cj > 0 ? 8 : 0);
          // 拼缝横向两边是真邻居，只有沿边两头当哨兵。
          const edgeDirs = ((i === nx - apron - 1 ? 1 : 0) | (i === apron ? 2 : 0) | (j === ny - apron - 1 ? 4 : 0) | (j === apron ? 8 : 0)) & ~seamCross;
          const mi = sets[pi], cullMask = masks[pi];
          if (simple[pi] && !(lift && floorK![j * nx + i] === k)) {
            if (seam) {
              // 每个方向仅一张，其他面的取舍不会覆盖这一张。
              if (!(occlusionMask[vox[idx + neighborOffset[seamSide]]] & cullMask)) {
                const at = pi * 6 + seamSide;
                putFace(seamSide, ci, cj, k, cubeKey[at], cubeFace[at]);
              }
              continue;
            }
            // 横向越出核心的面一律归裙边。上下越界分别按空气、石头。
            const visible = edgeDirs |
              (occlusionMask[vox[idx + 1]] & cullMask ? 0 : 1) |
              (occlusionMask[vox[idx - 1]] & cullMask ? 0 : 2) |
              (occlusionMask[vox[idx + nx]] & cullMask ? 0 : 4) |
              (occlusionMask[vox[idx - nx]] & cullMask ? 0 : 8) |
              (k + 1 === nz || !(occlusionMask[vox[idx + sz]] & cullMask) ? 16 : 0) |
              ((k ? occlusionMask[vox[idx - sz]] : belowMask) & cullMask ? 0 : 32);
            for (let dirs = visible | (mi < 3 ? planeDirs : 0); dirs; dirs &= dirs - 1) {
              const bit = dirs & -dirs;
              const dir = 31 - Math.clz32(bit);
              const at = pi * 6 + dir;
              // 合并键最低位表示有面，次低位是裙边标记。
              putFace(dir, ci, cj, k, visible & bit ? cubeKey[at] + (edgeDirs & bit ? 2 : 0) : cubeShadow[at], cubeFace[at]);
            }
            continue;
          }
          // 复杂模型里被整格完全包住的实心方块也不必逐面挑。
          if (FULL[voxel] && !planeDirs && i > apron && i < nx - apron - 1 && j > apron && j < ny - apron - 1 && k + 1 < nz &&
            (occlusionMask[vox[idx - 1]] & 1) && (occlusionMask[vox[idx + 1]] & 1) && (occlusionMask[vox[idx - nx]] & 1) && (occlusionMask[vox[idx + nx]] & 1) &&
            (occlusionMask[vox[idx + sz]] & 1) && ((k === 0 ? belowMask : occlusionMask[vox[idx - sz]]) & 1)) continue;
          // 面从挑到的候选取（属性和方块一样，见 真实方块表.ts）
          const exactSet = game ? shaderSet[voxel]! : 0;
          const fv = game && random.count[voxel] && !exactSet ? pickVariant(voxel, gx0 + i, gy0 + k, gz0 - j) : voxel;
          const faces = facesOf(fv);
          const nf = faces.length / faceStride;
          const twoSided = twoSidedCache[fv] || buildTwoSided(fv);
          let cellExtra = -1; // 力场这一格连着的方向，用到才算
          const ti = tintIdx[pi];
          const cr = ti >= 0 ? palette[pi].c[0] : 255, cg = ti >= 0 ? palette[pi].c[1] : 255, cb = ti >= 0 ? palette[pi].c[2] : 255;
          const renderLayer = CLS[voxel];
          // 花草按位置水平偏移（OffsetType.XZ，±0.25 格）
          let dx = 0, dy = 0;
          if (OFFS[voxel]) {
            dx = Math.round((hash3(i + si + voxels.origin[0], j + sj + voxels.origin[1], 7) - 0.5) * 0.5 * posScale) / posScale;
            dy = Math.round((hash3(i + si + voxels.origin[0], j + sj + voxels.origin[1], 8) - 0.5) * 0.5 * posScale) / posScale;
          }
          // 海底层：这格是抬高的海底（只抬顶面）、或海底上面那格的花草（整块跟着抬）
          const col = j * nx + i;
          const floorLift = lift && floorK![col] === k ? lift[col] : 0;
          const plantLift = lift && PLANT[voxel] && floorK![col] === k - 1 ? lift[col] : 0;
          // 拼缝：这格没有可能要出的面（或都靠邻居剔、邻居又挡住了）就整格跳过，同一格里谁留下也不用比了
          if (seam && !floorLift) {
            const kind = seamKind(fv);
            const seamNb = vox[idx + neighborOffset[seamSide]];
            if (!(kind & (1 << seamSide)) || (!(kind & (16 << seamSide)) && occlusionMask[seamNb] & cullMask && !((occlusionMask[seamNb] & cullMask) === 8 && otherTranslucent(seamNb, voxel)))) continue;
          }
          for (let face = 0; face < nf; face++) {
            const faceOff = face * faceStride;
            const dir = faces[faceOff], cullDir = faces[faceOff + 1];
            const side = twoSided[face];
            if (side < 0) continue;
            // 暮色力场的条件面（见文件头）：斜角板看连没连；连着的那块朝 dir 的面，邻居力场连回来就不画
            const fcode = faces[faceOff + 5] >> 2;
            if (fcode >= doorCodeBase) {
              if (!doorQuadrantShown(i, j, k, fcode)) continue;
            } else if (fcode) {
              if (cellExtra < 0) cellExtra = Math.max(0, ffExtra(i, j, k));
              const ed = (fcode - 1) >> 1, has = (cellExtra >> ed) & 1;
              if (ed >= 6 && has !== ((fcode - 1) & 1)) continue;
              if (has && dir < 6) {
                const s0 = sceneDirToFf[dir]!, m = ffMirror[ffAxis[s0]!]![ed]!;
                const [di, dj, dk] = ffStep[s0]!;
                if (m !== ed) {
                  const nExtra = ffExtra(i + di, j + dj, k + dk);
                  if (nExtra >= 0 && (nExtra >> m) & 1) continue;
                }
              }
            }
            const unlit = (faces[faceOff + 5] >> 1) & 1;
            // 区段边（见文件头）：apron 当整格不透明的哨兵，不读它；边上朝外的单面（不管剔面方向）一律进裙边，剔面方向朝外的照哨兵算（朝外的也进裙边，不朝外的剔掉）。上下仍分别当空气、石头。
            // 两面画的（花草）哪边都看得见，不能进按朝向剔的裙边组，除非它本来就要靠邻居剔。
            // 拼缝照常建这一列的每张面（同一格同一朝向只留一张，谁留下要大家一起比），只出主网格放进裙边的和剔面方向朝 seamSide 的（要邻居才定得了的），别的记成不出
            const outward = dir < 4 && (edgeDirs & (1 << dir)) !== 0 && (!side || dir === cullDir);
            const drop = seam !== undefined && cullDir !== seamSide && (dir !== seamSide || side !== 0);
            let isSkirt = outward && !seam;
            let faceSet = mi;
            if (cullDir < 6) {
              const sentinel = (edgeDirs & (1 << cullDir)) !== 0;
              const inside = !sentinel && !(cullDir === 5 && k === 0) && !(cullDir === 4 && k + 1 === nz);
              const nb = sentinel ? cullMask : !inside ? (cullDir === 5 ? belowMask : 0) : occlusionMask[vox[idx + neighborOffset[cullDir]]];
              if (nb & cullMask && !(inside && (nb & cullMask) === 8 && otherTranslucent(vox[idx + neighborOffset[cullDir]], voxel))) {
                // 被哨兵挡住的：朝外的留在裙边，不朝外的剔掉
                if (sentinel) { if (dir !== cullDir || seam) continue; }
                // 挡光线上被剔的面（区段里的竖线，同区段边上的裙边那样）只进挡光面；水、花草不投影
                else if (planeDirs & (1 << cullDir) && mi < 3) { faceSet = shadowOnly; isSkirt = false; }
                else continue;
              }
            }
            const group = isSkirt ? skirtGroupStart + dir : side && dir < 6 ? twoSidedGroup : dir;
            // 挡光面只画深度，贴图、染色都不要，并得更大
            const t0 = faceSet === shadowOnly ? 0 : baseTexture(faces, faceOff, fv, exactSet, dir);
            // 有叠加层又标了满亮的面（暮色城堡符文砖）：满亮的是叠加层，叠加层号 + 4096 带给着色器（怎么画见 材质.ts 的 glowK）；这种面不并（满亮的都不并）
            const overlayGlow = unlit && faces[faceOff + 3] >= 0;
            const t1 = faceSet === shadowOnly || faces[faceOff + 3] < 0 ? 65535 : faces[faceOff + 3] + (overlayGlow ? 4096 : 0);
            const dz = plantLift || (floorLift && dir === 4 ? floorLift : 0);
            // 能合并的：整格面、不偏移
            if (faces[faceOff + 29] && !dx && !dy && !dz && faces[faceOff + 5] < 2) {
              const tk = faceSet !== shadowOnly && (faces[faceOff + 4] || t1 !== 65535) && ti >= 0 ? ti : 4095;
              const sig = faceSignatures(fv, exactSet)[face];
              // 拼缝没有裙边，那一位拿来记「不出」
              putFace(dir, ci, cj, k, mergeKey(sig, t0, t1, tk, faceSet, isSkirt || drop), fv * 64 + face);
              continue;
            }
            if (drop) continue;
            // 角的顺序反过来（数据里从外面看是顺时针，three 的正面要逆时针）
            for (let corner = 0; corner < 4; corner++) {
              const srcCorner = 3 - corner;
              corners[corner * 3] = i - apron + si + dx + faces[faceOff + 6 + srcCorner * 3];
              corners[corner * 3 + 1] = j - apron + sj + dy + faces[faceOff + 7 + srcCorner * 3];
              corners[corner * 3 + 2] = renderLayer === 3 && dir === 4 ? liquidTop(voxels, k, faces[faceOff + 8 + srcCorner * 3]) : k + dz + faces[faceOff + 8 + srcCorner * 3];
              uv[corner * 2] = faces[faceOff + 18 + srcCorner * 2];
              uv[corner * 2 + 1] = faces[faceOff + 19 + srcCorner * 2];
            }
            if (faceSet === shadowOnly) bufs[shadowOnly][dir].push(corners, uv, 0, 65535, 255, 255, 255, 65535);
            else {
              bufs[mi][group].push(corners, uv, t0, t1, cr, cg, cb, otherFaceTex(fv, dir), mi === translucentSet || mi === 1 ? (overlayGlow ? 0 : unlit) : mi === 0 && exactSet && !dx && !dy && !dz && dir < 6 ? exactTag(fv, dir, mi) : side);
              if (mi === plantSet) bufs[mi][group].markTowardCenter();
            }
          }
          // 抬高的海底：四个侧面另出台阶的竖面（见文件头「海底层」）。侧面本身被邻列挡掉时也要出，所以不放在上面的循环里；
          // 贴图、染色、材质照这块朝 d 的那张侧面，uv 照这一段在上面那格里的高低截
          if (floorLift)
            for (let face = 0; face < nf; face++) {
              const faceOff = face * faceStride, dir = faces[faceOff];
              if (dir >= 4 || faces[faceOff + 1] !== dir || !faces[faceOff + 29] || (seam && dir !== seamSide)) continue;
              const nbIdx = idx + neighborOffset[dir], nbCol = col + neighborOffset[dir];
              const top = k + 1 + floorLift;
              // 区段边上朝外那段整段归裙边（同上，apron 当哨兵）；拼缝时按真邻居算，只出露出来的那段
              const sentinel = (edgeDirs & (1 << dir)) !== 0;
              let lo = k + 1;
              if (sentinel || FULL[PV[vox[nbIdx + sz]]]) lo = Infinity;
              else if (FULL[PV[vox[nbIdx]]]) lo = k + 1 + (floorK![nbCol] === k ? lift![nbCol] : 0);
              const t0 = faces[faceOff + 2] + (faces[faceOff + 4] ? 4096 : 0);
              const t1 = faces[faceOff + 3] < 0 ? 65535 : faces[faceOff + 3];
              for (const [z0, z1, skirt] of [[lo, top, false], [k + 1, Math.min(lo, top), true]] as const) {
                if (!(z0 < z1) || (skirt && !sentinel)) continue;
                for (let corner = 0; corner < 4; corner++) {
                  const srcCorner = 3 - corner;
                  // 侧面四个角两个在格底、两个在格顶；uv 在同一条竖边上的两个角之间按高低插
                  const cz = faces[faceOff + 8 + srcCorner * 3];
                  let partner = srcCorner;
                  for (let other = 0; other < 4; other++)
                    if (other !== srcCorner && faces[faceOff + 6 + other * 3] === faces[faceOff + 6 + srcCorner * 3] && faces[faceOff + 7 + other * 3] === faces[faceOff + 7 + srcCorner * 3]) partner = other;
                  const bottomCorner = cz ? partner : srcCorner, topCorner = cz ? srcCorner : partner;
                  const z = cz ? z1 : z0, t = z - (k + 1);
                  corners[corner * 3] = i - apron + si + faces[faceOff + 6 + srcCorner * 3];
                  corners[corner * 3 + 1] = j - apron + sj + faces[faceOff + 7 + srcCorner * 3];
                  corners[corner * 3 + 2] = z;
                  for (let a = 0; a < 2; a++) uv[corner * 2 + a] = faces[faceOff + 18 + bottomCorner * 2 + a] + (faces[faceOff + 18 + topCorner * 2 + a] - faces[faceOff + 18 + bottomCorner * 2 + a]) * t;
                }
                bufs[mi][skirt ? skirtGroupStart + dir : dir].push(corners, uv, t0, t1, cr, cg, cb, otherFaceTex(fv, dir), 0);
              }
            }
        }
      }
    }
    // 合并：每个朝向、每一层，按 u 方向连成一段，再往 v 方向一行行加长（ScanMesher2D）
    if (nextCell)
      for (let dir = 0; dir < 6; dir++) {
        const ua = faceAxes[dir][0], va = faceAxes[dir][1];
        const uSize = dims[ua], Vn = dims[va], sliceCount = dims[dir >> 1];
        for (let slice = 0; slice < sliceCount; slice++) {
          const rowBase = dirRowBase[dir] + slice * Vn;
          for (let vv = 0; vv < Vn; vv++) {
            const row = rowBase + vv, rowEndU = rowEnd[row];
            if (!rowEndU) continue;
            rowEnd[row] = 0;
            for (let uu = rowStart[row]; uu < rowEndU; uu++) {
              const c0 = rowOffset[row] + uu;
              const key = keyGrid[c0];
              if (!key) continue;
              let width = 1;
              while (uu + width < uSize && keyGrid[c0 + width] === key) width++;
              let height = 1;
              grow: while (vv + height < Vn) {
                if (!rowEnd[row + height]) break;
                const rowCell = rowOffset[row + height] + uu;
                for (let t = 0; t < width; t++) if (keyGrid[rowCell + t] !== key) break grow;
                height++;
              }
              for (let t = 0; t < height; t++) {
                const rowCell = rowOffset[row + t] + uu;
                for (let x = 0; x < width; x++) keyGrid[rowCell + x] = 0;
              }
              // 代表面：左下那格的面，按它的角和 uv 推出整块的角和 uv（贴图每格重复，uv 按格数拉长）
              const vf = faceGrid[c0];
              const faces = facesOf(vf >> 6);
              const faceOff = (vf & 63) * faceStride;
              const normalAxis = dir >> 1;
              const isLiquidTop = dir === 4 && CLS[vf >> 6] === 3;
              const uvTable = mergedUvCache[vf >> 6] || buildMergedUv(vf >> 6), at = (vf & 63) * 6;
              const u0 = uvTable[at], v0 = uvTable[at + 1];
              const du0 = uvTable[at + 2], du1 = uvTable[at + 3], dv0 = uvTable[at + 4], dv1 = uvTable[at + 5];
              for (let corner = 0; corner < 4; corner++) {
                const srcCorner = 3 - corner;
                const cu = faces[faceOff + 6 + srcCorner * 3 + ua], cv = faces[faceOff + 6 + srcCorner * 3 + va];
                corners[corner * 3 + normalAxis] = isLiquidTop ? liquidTop(voxels, slice, faces[faceOff + 8 + srcCorner * 3]) : slice + faces[faceOff + 6 + srcCorner * 3 + normalAxis];
                corners[corner * 3 + ua] = uu + cu * width;
                corners[corner * 3 + va] = vv + cv * height;
                uv[corner * 2] = u0 + du0 * cu * width + dv0 * cv * height;
                uv[corner * 2 + 1] = v0 + du1 * cu * width + dv1 * cv * height;
                corners[corner * 3] += si;
                corners[corner * 3 + 1] += sj;
              }
              // 这些字段全在低 29 位，用无符号位运算解码；高位贴图号仍用除法，不能截成 32 位。
              const lowBits = key >>> 0;
              const skirtBit = (lowBits >>> 1) & 1;
              const mi = (lowBits >>> 2) & 7;
              const tk = (lowBits >>> 5) & 4095;
              const t1k = (lowBits >>> 17) & 4095;
              const t0 = Math.floor(key / (32 * 4096 * 4096)) % 16384;   // 再往上是合并签名
              const tc = tk < 4095 ? tints[tk] : null;
              if (seam && skirtBit) { uu += width - 1; continue; }
              const side = mi === shadowOnly ? 0 : twoSidedCache[vf >> 6][vf & 63];
              const buf = bufs[mi][skirtBit ? skirtGroupStart + dir : side ? twoSidedGroup : dir];
              buf.push(corners, uv, t0, t1k === 4095 ? 65535 : t1k, tc ? tc[0] : 255, tc ? tc[1] : 255, tc ? tc[2] : 255, mi === shadowOnly ? 65535 : otherFaceTex(vf >> 6, dir), exactTag(vf >> 6, dir, mi) || side);
              if (mi === plantSet) buf.markTowardCenter();
              uu += width - 1;
            }
          }
        }
      }
    const groups = bufs.map(packFaceGroup);
    const sectionGame: [number, number, number] | undefined = game ? [game[0] + voxels.origin[0], game[1] + voxels.origin[2], game[2] - 1 - voxels.origin[1]] : undefined;
    return { 实心: groups[0], 镂空: groups[1], 实心树叶: groups[2], 水: groups[3], 花草: groups[4], 半透明: groups[6], shadowPlanes: groups[5], faceCount: groups.reduce((s, x) => s + x.n, 0), ...(sectionGame ? { game: sectionGame } : {}) };
  };
  const buildSectionMesh = (voxels: VoxelGrid, solidLeaves: boolean) => meshGrid(voxels, solidLeaves);

  // 拼缝：本段 a 朝 side 那一条边列（和往里一列）、同级邻段 b 朝回来的那一条（b = 邻段的 sectionEdges()[side ^ 1]）拼成 3 列宽的小格子，
  // 重出边列上要邻段才定得了的面：朝 side 的（裙边那些）和剔面方向朝 side 的，按真邻居剔，放普通组。
  // 别的面也照建、只是不出：同一格同一朝向的几张整格面（粉雪那样里外两层）合并时只留最后一张，少了它们留下的就和整段一起建时不一样。b 的 k 按它自己的原点换到 a 的：b 存的最下一格以下当石头（同区段最下一层下面当实心），存的顶以上当空气。
  const buildSeamMesh = (a: EdgeStrip, b: EdgeStrip, side: number, solidLeaves: boolean): SectionMesh => {
    const { nz, len } = a, along = len + 2, alongX = side >= 2;
    const nx = alongX ? along : 3, ny = alongX ? 3 : along, sz = nx * ny;
    const off = Math.round((a.origin[2] - b.origin[2]) / a.cell);
    const palette = [...a.palette, ...b.palette.slice(1)];
    const stone = palette.push({ v: STONE, c: [255, 255, 255] }) - 1;
    const bShift = a.palette.length - 1;
    const vox = new Uint16Array(sz * nz), floorRaise = a.raise || b.raise ? new Uint8Array(sz) : undefined;
    const bAt = side === 0 || side === 2 ? 2 : 0; // 本段那列在中间（1），另一边是本段往里一列
    const at = (cross: number, t: number) => (alongX ? cross * nx + t + 1 : (t + 1) * nx + cross);
    for (let t = 0; t < len; t++) {
      const ca = at(1, t), cb = at(bAt, t), ci = at(2 - bAt, t);
      for (let k = 0; k < nz; k++) {
        vox[k * sz + ca] = a.vox[k * len + t]!;
        vox[k * sz + ci] = a.inner[k * len + t]!;
        const kb = k + off;
        const p = kb < 0 ? -1 : kb >= b.nz ? 0 : b.vox[kb * len + t]!;
        vox[k * sz + cb] = p < 0 ? stone : p ? p + bShift : 0;
      }
      if (!floorRaise) continue;
      if (a.raise) floorRaise[ca] = a.raise[t]!;
      // 邻段的海底层抬的是它自己那列最高的整格方块；换到 a 的 k 以后不在 a 的范围里（a 的格子里找到的最高整格不是它）就不抬
      if (b.raise?.[t]) {
        let kb = b.nz - 1;
        while (kb >= 0 && !(b.vox[kb * len + t] && FULL[b.palette[b.vox[kb * len + t]!]!.v])) kb--;
        const k = kb - off;
        if (kb >= 0 && k >= 0 && k + 1 < nz) floorRaise[cb] = b.raise[t]!;
      }
    }
    const grid: VoxelGrid = { nx, ny, nz, cell: a.cell, origin: a.origin, vox, palette, floorRaise, ...(a.gameOrigin ? { gameOrigin: a.gameOrigin } : {}) };
    return meshGrid(grid, solidLeaves, { side, shift: alongX ? [0, a.at] : [a.at, 0] });
  };
  return { buildSectionMesh, buildSeamMesh };
};

// 一组面里，从镜头看得到正面的那几组朝向：盒子 [x0, y0, z0, x1, y1, z1] 是这块网格的范围（场景坐标）。
// 裙边[d]：朝 d（+x -x +y -y）那一侧要不要画裙边（同一级的邻居不在画才要，见文件头）；不给就都画
export const visibleDirs = (box: number[], camPos: number[], skirtVisible?: boolean[]) => {
  const visible = [camPos[0] > box[0], camPos[0] < box[3], camPos[1] > box[1], camPos[1] < box[4], camPos[2] > box[2], camPos[2] < box[5], true, true];
  for (let dir = 0; dir < 4; dir++) visible.push(visible[dir] && (!skirtVisible || skirtVisible[dir]));
  return visible;
};
