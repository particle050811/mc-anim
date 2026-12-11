// 伤害数字透明层（旧 6-1-2-伤害数字层），和本段同帧同机位，合成整片时叠上去；只引本层用到的伤害数字组件。
import React from 'react';
import { stitchScene1 } from '../../场/6-暮色森林/6-1/分段.tsx';
import { official } from '../../场/6-暮色森林/6-1-2/动作改进.ts';
import { NagaDamageLayer } from '../../场/6-暮色森林/6-1-2/伤害数字层.tsx';

const NagaDamage: React.FC = () => <NagaDamageLayer {...official} />;
export default stitchScene1('6-1-2', { '6-1-2': NagaDamage });
