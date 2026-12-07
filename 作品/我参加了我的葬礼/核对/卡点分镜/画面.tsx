// 核对-卡点分镜画面：挂上真实配乐，在 1280×720 画布上实时显示小节/拍点脉动、逐字歌词、当前分镜卡与运镜/转场标注，
// 供用户在 anim studio 边听边看核对节奏（memory/声音/music-sync-workflow.md）。
import { AbsoluteFill } from 'remotion';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { shotPlan } from '../../场/1-葬礼/时间线.ts';
import { beatGrid, sentences, songDurSec } from '../../配乐/网格.ts';
import { perChar } from '../../配乐/逐字.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const barDurSec = beatGrid.beatSec * beatGrid.beatsPerBar;

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);

  const relSec = Math.max(0, sec - beatGrid.firstBeat);
  const exactBeat = relSec / beatGrid.beatSec;
  const beatIndex = Math.floor(exactBeat);
  const beatPhase = exactBeat - beatIndex;
  const barIndex = Math.min(shotPlan.length - 1, Math.max(0, Math.floor(beatIndex / beatGrid.beatsPerBar)));
  const beatInBar = beatIndex % beatGrid.beatsPerBar;

  const shot = shotPlan[barIndex]!;
  const sentence = sentences[barIndex]!;
  const charTimes = perChar[sentence.序] ?? [];
  const barStart = beatGrid.firstBeat + barIndex * barDurSec;
  const shotProgress = clamp01((sec - barStart) / barDurSec);

  // 强拍下拍短促闪烁、普通拍柔和呼吸，方便肉眼直看卡点准不准
  const downbeatPulse = beatInBar === 0 ? Math.max(0, 1 - beatPhase * 4.2) : 0;
  const beatPulse = Math.max(0, 1 - beatPhase * 3.4);
  const cardEnter = easeOutCubic(clamp01((sec - barStart) / 0.28));

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 42%, ${shot.moodColor} 0%, #090b10 86%)`,
        color: '#f4f6fb',
        fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        overflow: 'hidden',
      }}
    >
      {/* 强拍边缘微光提示 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          boxShadow: `inset 0 0 ${48 + downbeatPulse * 64}px ${shot.accentColor}${Math.round((0.12 + downbeatPulse * 0.35) * 255)
            .toString(16)
            .padStart(2, '0')}`,
          pointerEvents: 'none',
        }}
      />

      {/* 顶栏：作品、时间戳、BPM 与 4 拍指示灯 */}
      <div
        style={{
          position: 'absolute',
          top: 28,
          left: 40,
          right: 40,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 18,
          letterSpacing: 1,
          opacity: 0.92,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span
            style={{
              padding: '4px 12px',
              borderRadius: 6,
              background: 'rgba(255,255,255,0.1)',
              border: `1px solid ${shot.accentColor}`,
              color: shot.accentColor,
              fontWeight: 700,
            }}
          >
            {`Bar ${barIndex + 1} / 8`}
          </span>
          <span style={{ fontWeight: 600 }}>设身处地 · 天穹《我参加了我的葬礼》分镜卡点核对</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {[0, 1, 2, 3].map((b) => {
              const active = b === beatInBar;
              const scale = active ? 1 + beatPulse * 0.35 : 0.88;
              return (
                <div
                  key={b}
                  style={{
                    width: b === 0 ? 18 : 13,
                    height: b === 0 ? 18 : 13,
                    borderRadius: '50%',
                    background: active ? shot.accentColor : 'rgba(255,255,255,0.2)',
                    transform: `scale(${scale})`,
                    boxShadow: active ? `0 0 14px ${shot.accentColor}` : 'none',
                  }}
                />
              );
            })}
          </div>
          <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.85 }}>
            {`${sec.toFixed(2)}s / ${songDurSec.toFixed(2)}s · ${beatGrid.bpm} BPM`}
          </span>
        </div>
      </div>

      {/* 中央分镜主卡 */}
      <div
        style={{
          position: 'absolute',
          top: 108,
          left: 64,
          right: 64,
          bottom: 136,
          borderRadius: 18,
          border: `1px solid rgba(255,255,255,0.16)`,
          background: 'rgba(8, 10, 16, 0.56)',
          padding: '38px 48px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          transform: `translateY(${(1 - cardEnter) * 14}px) scale(${0.985 + cardEnter * 0.015})`,
          opacity: 0.35 + cardEnter * 0.65,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ fontSize: 34, fontWeight: 700, color: shot.accentColor }}>{shot.title}</div>
          <div style={{ fontSize: 17, opacity: 0.78, fontVariantNumeric: 'tabular-nums' }}>
            {`${barStart.toFixed(2)}s → ${Math.min(songDurSec, barStart + barDurSec).toFixed(2)}s`}
          </div>
        </div>

        {/* 逐字高亮歌词 */}
        <div style={{ textAlign: 'center', margin: '14px 0' }}>
          <div style={{ fontSize: 58, fontWeight: 800, letterSpacing: 6, lineHeight: 1.3 }}>
            {[...sentence.text].map((ch, idx) => {
              const charAt = charTimes[idx] ?? sentence.起;
              const lit = sec >= charAt;
              return (
                <span
                  key={`${sentence.序}-${idx}`}
                  style={{
                    color: lit ? '#ffffff' : 'rgba(255,255,255,0.28)',
                    textShadow: lit ? `0 0 22px ${shot.accentColor}` : 'none',
                    display: 'inline-block',
                    transform: lit ? 'translateY(0px)' : 'translateY(4px)',
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </div>
          <div style={{ marginTop: 18, fontSize: 22, color: 'rgba(235,241,252,0.88)', lineHeight: 1.55 }}>
            {shot.summary}
          </div>
        </div>

        {/* 运镜与转场规格 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.06)',
              borderLeft: `4px solid ${shot.accentColor}`,
            }}
          >
            <div style={{ fontSize: 13, opacity: 0.65, marginBottom: 4 }}>运镜 / 类 Live2D 动效</div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{shot.camera}</div>
          </div>
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.06)',
              borderLeft: '4px solid rgba(255,255,255,0.45)',
            }}
          >
            <div style={{ fontSize: 13, opacity: 0.65, marginBottom: 4 }}>入镜转场</div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{shot.transitionIn}</div>
          </div>
        </div>
      </div>

      {/* 底栏：8 小节进度条 */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          bottom: 34,
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 10,
        }}
      >
        {shotPlan.map((item, idx) => {
          const past = idx < barIndex;
          const current = idx === barIndex;
          const fillPct = past ? 100 : current ? Math.round(shotProgress * 100) : 0;
          return (
            <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  height: 8,
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.14)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${fillPct}%`,
                    height: '100%',
                    background: current ? item.accentColor : 'rgba(255,255,255,0.55)',
                  }}
                />
              </div>
              <div
                style={{
                  fontSize: 13,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: current ? item.accentColor : 'rgba(255,255,255,0.55)',
                  fontWeight: current ? 700 : 400,
                }}
              >
                {`${item.id}. ${item.lyric.slice(0, 4)}`}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
});
