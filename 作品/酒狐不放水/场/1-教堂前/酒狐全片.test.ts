// 酒狐在正片里的硬要求，照真走位、真机位逐帧量。
import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { placeCamera, sceneToThree } from '@engine/core/three换算.ts';
import { boneEuler } from '@engine/model/基岩骨骼.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import { foxBones, foxStance } from '../../角色/酒狐骨骼.ts';
import { foxFlow, skirtKey } from '../../角色/酒狐飘动.ts';
import { exposureFrom } from '../../角色/酒狐裙底.ts';
import { actionSec, acts, foxStateAt, hairWindAt, impacts, shotAt } from './全场.ts';
import { cutIn } from './戏/世界斩.ts';
import { aspect } from './戏/小工具.ts';
import { spellSec } from './戏/蓄势.ts';

const foxMoment = (t: number) => foxStateAt(actionSec(t)), end = acts[acts.length - 1]!.to;
/** 场景里头发、裙子用的钟：抽空那一小节停住，切到出刀那一镜再走 */
const clock = (t: number) => (t < cutIn ? spellSec(t) : t);

it('全片每一帧：真机位看不见裙底；飘动每半秒换一次起点，换的地方头发、尾巴、袖子、裙子都不跳', () => {
  const camera = new THREE.PerspectiveCamera(), at = new THREE.Vector3(), seen: string[] = [], jumps: string[] = [];
  const project = (p: V3) => at.copy(sceneToThree(p)).project(camera), quat = (rot: readonly number[]) => new THREE.Quaternion().setFromEuler(boneEuler(rot as number[]));
  const compare = (t: number, before: Record<string, BonePose>, after: Record<string, BonePose>) => {
    for (const [bone, { rot }] of Object.entries(after)) if (rot) { const turn = (quat(rot).angleTo(quat(before[bone]!.rot!)) * 180) / Math.PI; if (turn >= 3) jumps.push(`${t} 秒 ${bone} 转了 ${turn.toFixed(1)} 度`); }
    const x = before[skirtKey]!.pos!, moved = Math.max(...after[skirtKey]!.pos!.map((v, i) => Math.abs(v - x[i]!)));
    if (moved >= 0.6) jumps.push(`${t} 秒裙子挪了 ${moved.toFixed(2)} 像素`);
  };
  for (let f = 0; f / 60 < end; f++) {
    const t = f / 60, now = clock(t), flow = foxFlow(foxMoment, now, hairWindAt);
    // 人在这万分之一秒里没动，差的全是换起点换出来的
    if (f > 0 && f % 30 === 0) compare(t, foxFlow(foxMoment, t - 1e-4, hairWindAt), now === t ? flow : foxFlow(foxMoment, t, hairWindAt));
    const shot = shotAt(t), rig = shakeCam(shot.cam(t), t, impacts), s = foxMoment(t);
    placeCamera(camera, rig, aspect, { near: 0.05, far: 4000 });
    project([s.loc[0], s.loc[1], s.loc[2] + 0.8]);
    if (Math.abs(at.z) > 1 || Math.abs(at.x) > 1.4 || Math.abs(at.y) > 1.7 || rig.pos[2] < groundY) continue;
    const { under } = exposureFrom(foxStance(s.loc, s.yaw, s.pose), { ...foxBones(s.pose), ...flow }, flow[skirtKey]!.pos!, rig.pos as V3, (p) => { project(p.toArray() as V3); return Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && at.z < 1; });
    if (under > 0) seen.push(`${t.toFixed(3)} 秒 ${shot.name} 露了 ${(under * 100).toFixed(1)}%`);
  }
  expect(seen).toEqual([]);
  expect(jumps).toEqual([]);
  // 时限只防死循环：几路同时检查时机器很挤，放短了会误报
}, 600_000);
