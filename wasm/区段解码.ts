// 区段解码（AssemblyScript，编成 WASM）：逐格预测压缩的解码半边。格式和编码半边见 pipeline/世界/烘焙/区段编码.ts，两边逐位对应，改码流才要升 engine/voxel/区段包.ts 的格式版本。
// 不在 tsconfig 的 include 里（AssemblyScript 的类型 tsc 不认）。编译和写回：anim world decoder（.agents/memory/决策/0011-地形压缩.md）。
// 内存由 engine/voxel/区段解码.ts 排，这里只收指针；这个模块没有静态数据、不分配。
// 算法：自适应二进制区间编码（LZMA 那一种，算法公开），这里是自己写的，没有拷第三方代码。
// 每边列数 = engine/voxel/区段.ts 的 sectionCells（格式 7 起只存 64×64 核心；格式 5、6 的 66 列冻结在 pipeline/世界/烘焙/格式5解码器.生成.ts，格式 3 的 34 列在 格式3解码器.生成.ts）
const sectionSide: i32 = 64, columnCount: i32 = sectionSide * sectionSide;
// 空间概率按 1/32 更新；字面值显式传 4，按 1/16 更新。
const offsetPlane2: usize = 768, offsetPlane3: usize = 1536, offsetJump: usize = 2304, offsetColumn: usize = 2688, tableBytes: usize = 2742;

let range: u32 = 0, code: u32 = 0, at: usize = 0, inputEnd: usize = 0;

// @ts-ignore
@inline function bit(ps: usize, i: i32, shift: u32 = 5): i32 {
  const a = ps + (<usize>i << 1);
  const p = <u32>load<u16>(a);
  const bound = (range >>> 11) * p;
  let o: i32;
  if (code < bound) {
    range = bound;
    store<u16>(a, <u16>(p + ((2048 - p) >> shift)));
    o = 0;
  } else {
    code -= bound;
    range -= bound;
    store<u16>(a, <u16>(p - (p >> shift)));
    o = 1;
  }
  while (range < 0x1000000) {
    code = (code << 8) | (at < inputEnd ? <u32>load<u8>(at) : 0);
    at++;
    range <<= 8;
  }
  return o;
}
// @ts-ignore
@inline function readAt(p: usize, i: i32): i32 {
  return <i32>load<u16>(p + (<usize>i << 1));
}
// @ts-ignore
@inline function writeNode(p: usize, i: i32, v: i32): void {
  store<u16>(p + (<usize>i << 1), <u16>v);
}

// 直接解出每列从顶到底的行程。每列只读西、北已完成的行程，行程号从 starts 查，列数固定。
// 工作区末尾平分给色号和长度。每列开始前按最坏一格一行程检查余量，扩容只搬已写的长度。
// 返回行程数；流读过头或没读完（截断、错位、坏字节）返回 −1
export function decodeSection(inPtr: usize, inLength: i32, tablePtr: usize, workPtr: usize, treeOff: usize, starts: usize, countsOffset: usize, idsOffset: usize, nz: i32, paletteSize: i32, L: i32, pal: usize, classmap: usize, weights: usize, scratch: usize, classes: i32, stride: i32): i32 {
  at = inPtr;
  inputEnd = inPtr + <usize>inLength;
  range = 0xffffffff;
  code = 0;
  for (let i = 0; i < 4; i++) code = (code << 8) | <u32>load<u8>(at++);
  memory.copy(workPtr, tablePtr, <usize>(classes * 2742));
  const p1 = workPtr, p2 = workPtr + offsetPlane2, p3 = workPtr + offsetPlane3, jumpOffset = workPtr + offsetJump, colOffset = workPtr + offsetColumn;
  let bits: i32 = 1;
  while ((1 << bits) < paletteSize) bits++;
  const nodes: i32 = 1 << bits;
  const local = scratch + (<usize>nodes << 3);
  for (let v = 0; v < paletteSize; v++) store<u8>(local + <usize>v, load<u8>(classmap + <usize>load<u16>(pal + (<usize>v << 2))));
  for (let c = 0; c < classes; c++) {
    for (let v = 0; v < nodes; v++) {
      let w: u32 = 0;
      if (v < paletteSize) {
        const s: i32 = load<u16>(pal + (<usize>v << 2));
        w = s < stride ? <u32>load<u16>(weights + (<usize>(c * stride + s) << 1)) : 1;
      }
      store<u32>(scratch + (<usize>(nodes + v) << 2), w);
    }
    for (let i = nodes - 1; i > 0; i--) {
      const a = load<u32>(scratch + (<usize>i << 3)), b = load<u32>(scratch + (<usize>i << 3) + 4);
      store<u32>(scratch + (<usize>i << 2), a + b);
      const p: i32 = a + b ? <i32>(<f64>a / <f64>(a + b) * 2048.0 + 0.5) : 1024;
      writeNode(treeOff, c * nodes + i, min<i32>(2033, max<i32>(15, p)));
    }
  }
  const l = L == 0 ? 0 : L <= 2 ? 1 : 2, ctxOffset = l * 128;
  let lastMiss: i32 = 0, prevCol: i32 = 2;
  let written: i32 = 0;
  let capacity = <i32>(((<usize>memory.size() << 16) - idsOffset) >> 2);
  let lengths = idsOffset + (<usize>capacity << 1);
  for (let c = 0; c < columnCount; c++) {
    if (written + nz > capacity) {
      const pages = (max<i32>(capacity, written + nz - capacity) + 16383) >>> 14;
      if (memory.grow(pages) < 0) return -1;
      capacity += pages << 14;
      const next = idsOffset + (<usize>capacity << 1);
      memory.copy(next, lengths, <usize>written << 1);
      lengths = next;
    }
    const first = written;
    store<u32>(starts + (<usize>c << 2), first);
    const west = c % sectionSide > 0 ? c - 1 : c - sectionSide;
    const north = c >= sectionSide ? c - sectionSide : west;
    if (west >= 0) {
      const ctx = prevCol + 3 * l;
      let source = -1;
      if (!bit(colOffset, ctx)) {
        source = west;
        prevCol = 0;
      } else if (north != west && !bit(colOffset, ctx + 9)) {
        source = north;
        prevCol = 1;
      } else {
        prevCol = 2;
      }
      if (source >= 0) {
        const start = <usize>load<u32>(starts + (<usize>source << 2)) << 1;
        const count = readAt(countsOffset, source);
        memory.copy(idsOffset + (<usize>written << 1), idsOffset + start, <usize>count << 1);
        memory.copy(lengths + (<usize>written << 1), lengths + start, <usize>count << 1);
        writeNode(countsOffset, c, count);
        written += count;
        continue;
      }
    }
    // 首列无邻居，整根当空气。一次跳过最多到两邻列中较近的边界，所以下一步各自最多前进一条。
    let westRun = west >= 0 ? <i32>load<u32>(starts + (<usize>west << 2)) : -1;
    let northRun = north >= 0 ? <i32>load<u32>(starts + (<usize>north << 2)) : -1;
    let westBottom = west >= 0 ? nz : 0, northBottom = north >= 0 ? nz : 0;
    let W = 0, N = 0, U = 0, limit = nz, k = nz - 1;
    while (k >= 0) {
      const isTop = k == nz - 1;
      const westChanged = k < westBottom, northChanged = k < northBottom;
      if (westChanged) {
        W = readAt(idsOffset, westRun);
        westBottom -= readAt(lengths, westRun++);
      }
      if (northChanged) {
        N = readAt(idsOffset, northRun);
        northBottom -= readAt(lengths, northRun++);
      }
      if (isTop) U = W;
      let length = 1, value = U;
      if (k < limit && U == W && U == N) {
        const m = k - max<i32>(westBottom, northBottom) + 1;
        if (m >= 2) {
          const bucket = 31 - clz<i32>(m);
          const ctx = (bucket > 7 ? 7 : bucket) | (U == 0 ? 8 : 0) | (lastMiss << 4) | (isTop ? 32 : 0);
          if (!bit(jumpOffset, ctx + 64 * l + 1371 * <i32>load<u8>(local + <usize>U))) {
            length = m;
            lastMiss = 0;
          } else {
            limit = k - m + 1;
          }
        }
      }
      if (length == 1) {
        const changes = isTop ? 0 : (westChanged ? 1 : 0) | (northChanged ? 2 : 0);
        const ctx = ctxOffset + (changes | (W == U ? 4 : 0) | (N == U ? 8 : 0) | (W == N ? 16 : 0) | (lastMiss << 5) | (U == 0 ? 64 : 0));
        const cls = <i32>load<u8>(local + <usize>U);
        lastMiss = bit(p1, ctx + 1371 * cls);
        if (lastMiss) {
          if (W != U && !bit(p2, ctx + 1371 * <i32>load<u8>(local + <usize>W))) {
            value = W;
          } else if (N != U && N != W && !bit(p3, ctx + 1371 * <i32>load<u8>(local + <usize>N))) {
            value = N;
          } else {
            let node = 1;
            for (let i = 0; i < bits; i++) node = (node << 1) | bit(treeOff, node + nodes * cls, 4);
            value = node - nodes;
            if (value >= paletteSize) return -1;
          }
        }
      }
      if (!isTop && value == U) {
        writeNode(lengths, written - 1, readAt(lengths, written - 1) + length);
      } else {
        writeNode(idsOffset, written, value);
        writeNode(lengths, written++, length);
        U = value;
      }
      k -= length;
    }
    writeNode(countsOffset, c, written - first);
  }
  return at == inputEnd ? written : -1;
}
