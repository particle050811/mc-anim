// 4-产线：分镜 4-02，基地整条产线开动。场时间线用教堂前那条，歌不断。画面在 场/2-基地/产线.tsx，这里只给秒。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ProductionLine } from '../../场/2-基地/产线.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const Picture = () => <ProductionLine t={useSeg(seg).sceneSec} />;
export default definePicture(seg, soundUrl, Picture);
