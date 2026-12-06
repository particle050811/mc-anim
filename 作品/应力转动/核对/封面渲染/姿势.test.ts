// 核对-封面渲染 李樱的姿势过姿势体检（库/角色/姿势体检.ts 的 poseIssues）：没有「问题」级的（超出真人活动度、反关节、四肢插进身子）。
import { expect, test } from 'vitest';
import { poseIssues } from '@库/角色/姿势体检.ts';
import { coverPose } from './姿势.ts';

test('封面姿势过体检', () => {
  const issues = poseIssues({ ...coverPose, loc: [0, 0, 0] }, { height: 1.875, headH: 8, torsoD: 4 }, 'feet');
  expect(issues.filter((i) => i.level === '问题')).toEqual([]);
});
