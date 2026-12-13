// 血月 Boss 的原版式顶栏。离弦后跨两段共用场时钟，碰到月壳才掉血，主裂时留一个空槽再退。
// 纹饰和补字为原创点阵。与画面同用 1280×720 逻辑坐标，画布按正式片三倍建。
import { useLayoutEffect, useRef } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { makePixelFont, type GlyphTable } from '@库/界面/像素字表.ts';
import glyphs from 'asset:字体/天陨/四界字';
import timeline, { ruptureSec } from './时间线.ts';
import { contact } from './轨道.ts';

const faces = glyphs as unknown as GlyphTable;
const font = makePixelFont({
  ...faces,
  '月': faces['月'] ?? {
    w: 16, h: 16, scale: .5, adv: 9, shadow: .5, top: 0,
    rows: [0, 0x1ff8, 0x1008, 0x1008, 0x1008, 0x1ff8, 0x1008, 0x1008,
      0x1008, 0x1ff8, 0x1008, 0x1008, 0x1008, 0x2008, 0x2038, 0x4010],
  },
}, '字体/天陨/四界字');
const name = '血月 · 吞日者';
const start = timeline.events.loose.sec + .2;
const touch = timeline.events.escape.sec + contact;
const length = 180;
const ink = '#100912';

// 触壳冲掉前段，月壳开裂时抽走余量。浅色受伤残影也必须在主裂同一刻归零。
function barAt(sceneSec: number) {
  const age = sceneSec - ruptureSec;
  const hit = sceneSec - touch;
  const loss = .7 * smoothstep(0, .145, hit) + .3 * smoothstep(-.15, 0, age);
  const health = Math.floor(length * (1 - loss));
  const trail = Math.max(health, Math.round(length * (1 - smoothstep(touch + .046, ruptureSec, sceneSec))));
  const enter = smoothstep(start - .04, start + .085, sceneSec);
  const exit = smoothstep(.15, .39, age);
  return { health, trail, enter, exit, hit, age };
}

// 左侧骨颚的尖齿扣住槽口，外侧暗红组织包裹瞳孔。右侧原位镜像。
const jaw = [
  '.....KKK................KK...',
  '......KPKK...........KKKIK...',
  '......KWRPKKK......KKIWWK....',
  '....KKKBRRRPBKKKKKPIWWIK.....',
  '..KKPPRRBBRRRPPPPPIRIKKKKKK..',
  '...KWRBBKKBRRWIRRRRWIIWWWK...',
  '....KBBKRRKBRPIIRBBKWWIKK....',
  '...KBKKRPRRKBKPIIKKKWIK......',
  '.KKPKRPAAAPRKBKIIK.KIK.......',
  'KWRBKRWAKAAKRKKIK..KK........',
  '.KBRKRAAKARKBKKK.............',
  '..KBKKRAPARKBBKK.............',
  '...KBBKRRRKBPKKIK...K........',
  '....KRBKKKBRRKPIIK.KIK.......',
  '...KPRRBBRRRPBKIIKBKWIK......',
  '..KKBBPRRPPBBBRPPIIWWIIKK....',
  '.KK...KBRIBKKKKKBBRRIWIIWK...',
  '.....KBRIKK.....KKKKKBBKKKK..',
  '....KBIKK............KK......',
  '....KK.......................',
];
const bone: Record<string, string> = {
  K: ink, B: '#4b182e', R: '#a42b46', P: '#ed6265', I: '#c38b79', W: '#ffe8c0', A: '#ffad46',
};
type Context = CanvasRenderingContext2D;
function ornament(c: Context, dead: boolean, beat: number) {
  for (const [y, row] of jaw.entries()) {
    for (let x = 0; x < row.length; x++) {
      const mark = row[x];
      if (mark === '.') continue;
      c.fillStyle = mark === 'A' ? dead ? '#3e1a2b' : beat > .68 ? '#fff3b9' : bone.A : bone[mark];
      c.fillRect(x - 111, y - 10, 1, 1);
    }
  }
  // 从颚内长出的两条短肉须，朝槽口回钩，保持中段刻度可读。
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(1, sign);
    for (const [x, y, width] of [[-89, 5, 13], [-80, 6, 9], [-73, 7, 6], [-68, 6, 5], [-64, 5, 3]]) {
      c.fillStyle = ink;
      c.fillRect(x - 1, y, width + 2, 3);
      c.fillStyle = y === 7 ? bone.P : bone.R;
      c.fillRect(x, y + 1, width, 1);
    }
    c.restore();
  }
}

function drawBar(c: Context, sceneSec: number) {
  const { health, trail, hit, age } = barAt(sceneSec);
  const beat = .5 + .5 * Math.cos((sceneSec - start) * 8.2);
  const struck = hit >= 0 && hit < .083;
  const dead = age >= 0;
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  c.clearRect(0, 0, 1536, 240);
  c.save();
  c.scale(6, 6);
  c.translate(128, 26);
  rect(-92, -5, 184, 11, ink);
  rect(-91, -4, 182, 8, '#774056');
  rect(-90, -3, length, 6, '#271225');
  rect(-90, -3, length, 1, '#160c1b');
  rect(-90, 3, length, 1, '#4e253c');
  rect(-90, -3, trail, 6, '#ffb482');
  rect(-90, -3, health, 6, struck ? '#ff8274' : '#bc153e');
  rect(-90, -3, health, 1, struck ? '#fff5cf' : '#ff9986');
  rect(-90, -2, health, 2, struck ? '#ffce9e' : beat > .68 ? '#ff4457' : '#f53150');
  rect(-90, 2, health, 1, '#7a1234');
  if (health > 0 && health < length) rect(health - 91, -3, 1, 5, '#fffadd');
  for (let i = 1; i < 20; i++) {
    const x = i * 9 - 90;
    rect(x, -3, 1, 6, i % 5 === 0 ? '#291125' : '#48112c99');
    if (i % 5 === 0) rect(x, -4, 1, 1, '#d9968b');
  }
  for (const side of [1, -1]) {
    c.save();
    c.scale(side, 1);
    ornament(c, dead, beat);
    c.restore();
  }
  c.restore();

  // 白闪和反色两帧也要看得见名字。细墨边不跟相机一起泛光。
  const x = Math.round((1536 - font.textWidth(name) * 10) / 2);
  const y = 32;
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) {
    font.draw(c, name, { x: x + dx, y: y + dy }, 0, 0, ink, 10);
  }
  font.draw(c, [
    { text: '血月', color: dead ? '#c3adb3' : '#ff928c' },
    { text: ' · ', color: '#ffcf8a' },
    { text: '吞日者' },
  ], { x, y }, 0, 0, dead ? '#d4c0bc' : '#ffefda', 10, { shadow: true });
}

export function BloodMoonBar({ sceneSec }: { sceneSec: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (c) drawBar(c, sceneSec);
  }, [sceneSec]);
  if (sceneSec < start - 1e-7 || sceneSec >= ruptureSec + .39) return null;
  const { enter, exit } = barAt(sceneSec);
  return <canvas ref={ref} width={1536} height={240} aria-label={name}
    style={{ position: 'absolute', pointerEvents: 'none', imageRendering: 'pixelated',
      width: 512, height: 80, left: 384, top: -Math.round(4 * (1 - enter) + 7 * exit),
      opacity: (.3 + .7 * enter) * (1 - exit) }}/>;
}

