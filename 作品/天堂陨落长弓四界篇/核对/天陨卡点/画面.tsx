import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { scoreIn, ruptureSec } from '../../场/1-天陨/时间线.ts';
import { EclipseSequence } from '../../场/1-天陨/血月.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

export default definePicture(seg, soundUrl, () => {
  const { sec,sceneSec }=useSeg(seg);
  const frame=Math.round((sceneSec-ruptureSec)*60);
  return <AbsoluteFill>
    <EclipseSequence sec={sec}/>
    <div style={{position:'absolute',bottom:35,left:45,right:45,padding:'15px 20px',
      background:'#090518cc',color:'#fff',fontSize:21,fontFamily:'monospace'}}>
      音源 {(scoreIn+sceneSec).toFixed(3)} s　　正片 {sceneSec.toFixed(3)} s　　{frame===0?'爆心':frame<0?'距爆心 '+(-frame)+' 帧':'爆开后 '+frame+' 帧'}
      <div style={{marginTop:12,background:'#3b334d',height:6,position:'relative'}}>
        <div style={{width:(100*sec/seg.sec)+'%',height:6,background:'#6addff'}}/>
        <div style={{position:'absolute',left:(100*(ruptureSec-sceneSec+sec)/seg.sec)+'%',top:-7,width:3,height:20,background:'#ffc052'}}/>
      </div>
    </div>
  </AbsoluteFill>;
});
