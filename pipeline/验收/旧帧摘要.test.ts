import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { stableJson } from '../指纹/指纹.ts';
import { matchingProof, parseSourceFingerprints, sourceProof } from './旧帧摘要.ts';

it('从旧检出状态逐段重算完整指纹，不能只信前缀或错认相邻段', () => {
  const items = { terrain: {}, platform: 'darwin-arm64', code: { pictureRoot: 'x' } };
  const fp = createHash('sha256').update(stableJson(items)).digest('hex');
  const data = JSON.stringify(items, null, 2).replace(/^/gm, '    ');
  const output = ['✓ 1-01  1-甲  ' + fp.slice(0, 16) + '  沿用', data, '✗       核对-乙  1234567890123456  过期', data].join('\r\n');
  expect(parseSourceFingerprints(output)).toEqual(new Map([['1-甲', fp]]));
  const source = { commit: 'a', fingerprint: fp, via: '指纹记录' };
  const proof = sourceProof('作品', '甲', source, [0, 3], ['0'.repeat(64), '1'.repeat(64)]);
  expect(matchingProof(proof, '作品', '甲', source, [0, 3])).toEqual(proof);
  expect(matchingProof(proof, '作品', '甲', source, [3, 0])).toBeUndefined();
  expect(matchingProof(proof, '作品', '甲', { ...source, commit: 'b' }, [0, 3])).toBeUndefined();
  expect(matchingProof({ ...proof, hashes: [...proof.hashes].reverse() }, '作品', '甲', source, [0, 3])).toBeUndefined();
});
