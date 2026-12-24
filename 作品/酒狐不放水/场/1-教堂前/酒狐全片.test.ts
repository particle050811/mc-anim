// 酒狐在正片里的硬要求，照真走位逐帧量。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import { foxFlow, skirtKey } from '../../角色/酒狐飘动.ts';
import { actionSec, acts, foxStateAt, windAt } from './全场.ts';

const foxMoment = (t: number) => foxStateAt(actionSec(t));

describe('酒狐，照正片的走位', () => {
  it('飘动每半秒换一次起点，换的地方头发、尾巴、袖子、裙子都不跳', () => {
    const quat = (rot: readonly number[]) => new THREE.Quaternion().setFromEuler(boneEuler(rot as number[]));
    for (let t = 0.5; t < acts[acts.length - 1]!.to; t += 0.5) {
      // 人在这万分之一秒里没动，差的全是换起点换出来的
      const before = foxFlow(foxMoment, t - 1e-4, windAt), after = foxFlow(foxMoment, t, windAt), [x, y] = [before[skirtKey]!.pos!, after[skirtKey]!.pos!];
      for (const [bone, { rot }] of Object.entries(after)) if (rot) expect((quat(rot).angleTo(quat(before[bone]!.rot!)) * 180) / Math.PI, `${t} 秒 ${bone} 转了几度`).toBeLessThan(3);
      expect(Math.max(...y.map((v, i) => Math.abs(v - x[i]!))), `${t} 秒裙子挪了几像素`).toBeLessThan(0.6);
    }
  }, 120_000);
});
