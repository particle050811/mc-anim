// 单独重混一段的声音：照 段.ts 现在的 cue 在 Node 里混（渲/离线混音.ts，和出片同一份代码），一两秒，不开浏览器。
// 沿用旧画面切片时用（认指纹.ts 登记、沿用画面.ts）：画面可以是旧的，声音必须是现在代码的。
// 2026-12-23 以前认指纹把旧 wav 一起沿用，改过声音的段认下来放的还是旧声音，也不报错。
import fs from 'node:fs';
import path from 'node:path';
import { workRoot } from '../环境/作品.ts';
import type { SegInfo } from '../清单/清单.ts';
import { prepareOfflineMix, readOfflineSoundTable, type AudioDecodeCache } from '../渲/离线混音.ts';
import type { SegArtifact } from '../渲/段产物.ts';
import { filmProfile } from '../渲/设置.ts';
import type { AudioSig } from './认可.ts';
import { encodeSoundFlac, fileSha } from './段签.ts';
import { scanAudio } from './验收.ts';

/** 重混好的一份：wav、存段签的 flac（都是临时文件，调用方登记完删目录），和段签要记的几样 */
export type RemixedSound = { wav: string; wavSha: string; flac: string; flacSha: string; flacSize: number; signature: AudioSig };

/** 这段的声音能不能不开浏览器单独混：段框架的段、画面没自己挂音轨 */
export const canRemix = (segment: SegInfo) => readOfflineSoundTable(segment) !== null;

/** 混到 dir 里；混不了返回 null。资产锁按当前的材质包选用读，按段选材质包的作品要在那一组里调 */
export const remixSound = async (r: Pick<SegArtifact, 'segment' | 'outputFrames' | 'params'>, dir: string, cache?: AudioDecodeCache): Promise<RemixedSound | null> => {
  const plan = prepareOfflineMix(r.segment, { workDir: workRoot(), fps: filmProfile().fps, frameRange: [0, r.outputFrames - 1], inputProps: r.params.inputProps as Record<string, unknown>, cache });
  if (!plan) return null;
  fs.mkdirSync(dir, { recursive: true });
  const wav = path.join(dir, `${r.segment.key}.wav`), flac = path.join(dir, `${r.segment.key}.flac`);
  await plan.renderTo(wav);
  const [signature, encoded, wavSha] = await Promise.all([scanAudio(wav), encodeSoundFlac(wav, flac), fileSha(wav)]);
  if (encoded.pcmSha !== signature.audioSha) throw new Error(`${r.segment.key} 重混的声音存成 FLAC 再解回来对不上`);
  return { wav, wavSha, flac, flacSha: encoded.sha, flacSize: encoded.size, signature };
};
