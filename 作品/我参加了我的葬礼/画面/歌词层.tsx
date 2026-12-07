// B 站高质感手书电影感歌词层：照 配乐/逐字.ts 逐字墨迹柔现，按每镜实测画面留白精准落位，绝不遮挡人物面部与主体。
// 竖排采用外层 row-reverse 横向排布 + 内层双独立 vertical-rl 列，确保两短语左右错落成双列、永不堆叠出画。
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { beatGrid, sentences, songDurSec } from '../配乐/网格.ts';
import { perChar } from '../配乐/逐字.ts';

type LyricSlotStyle = {
  layout: 'vertical-right' | 'vertical-left' | 'bottom-left' | 'top-left' | 'bottom-center' | 'top-center';
  accentWord: string;
  accentColor: string;
};

// 逐镜按实测静帧留白精调位置：
// 镜1 左上雨空（避开右侧朝左俯瞰的旁观者头颅） | 镜2 左下暗雾 | 镜3 左上石板留白（避开右侧头盔与重锤） | 镜4 底部正中 | 镜5 左上蓝天 | 镜6 右上石碑雨空 | 镜7 左侧星空 | 镜8 顶部霞光正中
const slotStyles: readonly LyricSlotStyle[] = [
  { layout: 'vertical-left', accentWord: '葬礼', accentColor: '#8be9ff' },
  { layout: 'bottom-left', accentWord: '身体', accentColor: '#c7a4ff' },
  { layout: 'vertical-left', accentWord: '静静地', accentColor: '#9ad8f0' },
  { layout: 'bottom-center', accentWord: '毫无意义', accentColor: '#ff4d6d' },
  { layout: 'top-left', accentWord: '嬉戏', accentColor: '#ffe07d' },
  { layout: 'vertical-right', accentWord: '这里', accentColor: '#96d7f5' },
  { layout: 'vertical-left', accentWord: '记得', accentColor: '#cdb4ff' },
  { layout: 'top-center', accentWord: '多么靓丽', accentColor: '#ffd4e3' },
];

const barDurSec = beatGrid.beatSec * beatGrid.beatsPerBar;

export const LyricOverlay: React.FC<{ sec: number; totalSec: number }> = ({ sec, totalSec }) => {
  // 末句「终点前风景 多么靓丽」的「丽」唱至 17.60s，让歌词顺着静默樱雨留韵至 18.08s 再柔和消散
  const lastLyricEnd = songDurSec + 0.44;
  const inCoda = sec >= lastLyricEnd;
  const barIdx = Math.min(sentences.length - 1, Math.max(0, Math.floor((sec - beatGrid.firstBeat) / barDurSec)));
  const sentence = sentences[barIdx]!;
  const slot = slotStyles[barIdx]!;
  const charTimes = perChar[sentence.序] ?? [];

  const barStart = beatGrid.firstBeat + barIdx * barDurSec;
  const isLastBar = barIdx === sentences.length - 1;
  const barEnd = isLastBar ? lastLyricEnd : barStart + barDurSec;
  const lineFadeOut = clamp01((barEnd - sec) / (isLastBar ? 0.44 : 0.22));

  const [phraseA, phraseB] = sentence.phrases;
  const charsA = [...phraseA];
  const charsB = [...phraseB];
  const isVertical = slot.layout === 'vertical-right' || slot.layout === 'vertical-left';

  const renderChar = (ch: string, globalIdx: number, isAccent: boolean) => {
    const startAt = charTimes[globalIdx] ?? sentence.起;
    const progress = easeOutCubic(clamp01((sec - startAt + 0.04) / 0.24));
    const liftPx = (1 - progress) * 10;
    const blur = (1 - progress) * 4.5;
    return (
      <span
        key={globalIdx}
        style={{
          display: 'inline-block',
          opacity: progress,
          transform: isVertical ? `translateX(${liftPx.toFixed(1)}px)` : `translateY(${liftPx.toFixed(1)}px)`,
          filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
          color: isAccent ? slot.accentColor : '#f7f9fc',
          textShadow: isAccent
            ? `0 2px 10px rgba(0,0,0,0.98), 0 0 22px rgba(6,10,22,0.92), 0 0 18px ${slot.accentColor}dd`
            : '0 2px 10px rgba(0,0,0,0.98), 0 0 22px rgba(6,10,22,0.90), 0 0 34px rgba(0,0,0,0.72)',
        }}
      >
        {ch}
      </span>
    );
  };

  const accentStart = sentence.text.indexOf(slot.accentWord);
  const accentEnd = accentStart >= 0 ? accentStart + slot.accentWord.length : -1;
  const isAccentIdx = (idx: number) => idx >= accentStart && idx < accentEnd;

  const containerPos: React.CSSProperties =
    slot.layout === 'vertical-right'
      ? { top: 64, right: 62 }
      : slot.layout === 'vertical-left'
        ? { top: 68, left: 62 }
        : slot.layout === 'bottom-left'
          ? { bottom: 68, left: 58 }
          : slot.layout === 'top-left'
            ? { top: 102, left: 262 }
            : slot.layout === 'top-center'
              ? { top: 46, left: 0, right: 0, textAlign: 'center' }
              : { bottom: 54, left: 0, right: 0, textAlign: 'center' };

  const fontSize = slot.layout === 'bottom-center' ? 46 : isVertical ? 38 : 42;

  // 署名条在片尾最后 0.20s 彻底淡出至 0，保证黑场收尾干干净净
  const tailFade = clamp01((totalSec - 0.20 - sec) / 0.36);
  const creditAlpha =
    sec >= songDurSec - 0.1
      ? clamp01((sec - (songDurSec - 0.1)) / 0.35) * tailFade * 0.72
      : clamp01(sec / 0.6) * 0.36;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        fontFamily: '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif',
      }}
    >
      {!inCoda && sec >= 0.02 && (
        <div
          style={{
            position: 'absolute',
            ...containerPos,
            opacity: lineFadeOut,
            fontSize,
            fontWeight: 700,
            letterSpacing: isVertical ? 10 : 7,
            lineHeight: 1.4,
          }}
        >
          {isVertical ? (
            // 古典手书双竖列：右列首短语、左列下错 44px 接续短语
            <div style={{ display: 'flex', flexDirection: 'row-reverse', gap: 18, alignItems: 'flex-start' }}>
              <div style={{ writingMode: 'vertical-rl', textOrientation: 'upright' }}>
                {charsA.map((c, i) => renderChar(c, i, isAccentIdx(i)))}
              </div>
              <div style={{ writingMode: 'vertical-rl', textOrientation: 'upright', marginTop: 46 }}>
                {charsB.map((c, i) => renderChar(c, charsA.length + i, isAccentIdx(charsA.length + i)))}
              </div>
            </div>
          ) : (
            <div>
              {charsA.map((c, i) => renderChar(c, i, isAccentIdx(i)))}
              <span style={{ display: 'inline-block', width: 22 }} />
              {charsB.map((c, i) => renderChar(c, charsA.length + i, isAccentIdx(charsA.length + i)))}
            </div>
          )}
        </div>
      )}

      {/* 极克制的底部手书出处署名条 */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          left: 0,
          right: 0,
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: 3,
          color: 'rgba(235, 242, 255, 0.92)',
          opacity: creditAlpha,
          textShadow: '0 1px 8px rgba(0,0,0,0.9)',
          fontFamily: '"PingFang SC", "Hiragino Sans GB", sans-serif',
        }}
      >
        设身处地 · 天穹二创手书　|　原片《设身处地 9.0》敲萌豹风党　|　曲《我参加了我的葬礼》小猫小猫
      </div>
    </div>
  );
};
