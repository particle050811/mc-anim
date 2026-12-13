import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import cast from '../../段/1-星之魔女/地形视图.ts';
import closing from '../../段/1-日照余音/地形视图.ts';
import { previewAt } from './机位表.ts';

export default defineTerrainView({width:1280,height:720,at:(sec,clock)=>{
  const shot=previewAt(sec);
  if(shot.view!=='cast'&&shot.view!=='closing')return [];
  return (shot.view==='cast'?cast:closing).at(shot.sec,clock);
}});
