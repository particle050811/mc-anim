// 仅供本片封面。笔锋与切面来自手绘字形，六字均不依赖宿主字体。
// 使用虚拟 1280 × 720 的画面坐标，外层 SVG 直接裁定居中 4:3 安全区。
import { useId } from 'react';
import { carved, dryBrush, facets, pitch, running } from './字形.ts';

const gold=[
  [0,'#fffefa'],[.16,'#fff9df'],[.37,'#fff2c2'],[.53,'#fffef5'],
  [.63,'#fff0c5'],[.83,'#f8bc64'],[.94,'#ffd886'],[1,'#fff6d7'],
] as const;
const silver=[
  [0,'#c0f4ff'],[.13,'#ffffff'],[.35,'#efffff'],[.46,'#cfe8fb'],
  [.48,'#9abddd'],[.57,'#bcf3ff'],[.78,'#ebffff'],[.92,'#9cdef4'],[1,'#5fcbe6'],
] as const;

// 星芒压在提按处，光心避开口和贝的内白。每一处都以同一套字形坐标定位。
const glints=[
  [11,49,13],[178,32,6],[377,9,9],[451,102,5],[546,17,15],
  [613,59,8],[718,111,6],[833,9,16],[829,111,7],
] as const;
const chips=[
  [-23,37,2.7],[-12,32,1.3],[-14,55,2.4],[14,82,1.5],[6,100,2.3],
  [76,1,1.4],[110,29,1.7],[145,119,1.8],[193,3,2.1],[231,125,2.2],
  [271,87,1.2],[315,105,1.8],[368,2,1.5],[408,31,2.2],[441,42,1.4],
  [490,2,2.3],[570,97,1.6],[635,117,2.2],[705,29,1.5],[732,115,2.2],
  [790,104,1.8],[864,11,1.5],[879,42,2.1],[860,58,1.5],[853,93,3],
  [868,75,1.6],[841,107,2.1],[794,126,1.3],
] as const;

export function BowTitle({variant}:{variant:number}){
  const silvered=variant===1;
  const id='heaven'+useId().replace(/[^a-z0-9]/gi,'');
  const ref=(key:string)=>`url(#${id}-${key})`;
  const shape='#'+id+'-shape';
  const glyphs=silvered?carved:running;
  const letters=glyphs.flatMap((strokes,index)=>strokes.map((d,k)=>
    <path key={index+'-'+k} d={d} transform={`translate(${pitch[index]} 0)`}/>));
  const pale=silvered?'#ecffff':'#fff6d1';
  const accent=silvered?'#66f7fc':'#ffe19c';
  const border=silvered?'#17203b':'#151021';
  const matrix=silvered?'matrix(1 -.032 -.055 1.047 222 531)':'matrix(1 -.043 -.115 1 227 546)';
  return <svg viewBox="160 0 960 720" width={960} height={720}
    style={{position:'absolute',left:160,top:0,width:960,height:720,overflow:'hidden',pointerEvents:'none'}}
    role="img" aria-label="天堂陨落长弓">
    <defs>
      <g id={id+'-shape'}>{letters}</g>
      <clipPath id={id+'-fill'}>{letters}</clipPath>
      <linearGradient id={id+'-face'} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="129">
        {(silvered?silver:gold).map(([offset,color])=><stop key={offset} offset={offset} stopColor={color}/>)}
      </linearGradient>
      <linearGradient id={id+'-metal'} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="132">
        <stop stopColor={silvered?'#699bc7':'#a0551e'}/>
        <stop offset=".47" stopColor={silvered?'#2f5878':'#713420'}/>
        <stop offset=".78" stopColor={silvered?'#176883':'#b55d18'}/>
        <stop offset="1" stopColor={silvered?'#62b4c9':'#ffce69'}/>
      </linearGradient>
      <radialGradient id={id+'-flare'}>
        <stop stopColor="#fff" stopOpacity="1"/>
        <stop offset=".14" stopColor={pale} stopOpacity=".94"/>
        <stop offset=".4" stopColor={accent} stopOpacity=".46"/>
        <stop offset="1" stopColor={accent} stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'-streak'}>
        <stop stopColor={accent} stopOpacity="0"/>
        <stop offset=".55" stopColor={pale} stopOpacity=".9"/>
        <stop offset=".79" stopColor="#fff"/>
        <stop offset="1" stopColor={accent} stopOpacity="0"/>
      </linearGradient>
    </defs>
    <g transform={matrix} strokeLinejoin="round">
      {/* 先合笔画外轮廓再叠字面，交会处不会多一条深色缝。 */}
      <use href={shape} x={-1.6} y={5.2} fill={border} stroke={border} strokeWidth={12}/>
      <use href={shape} x={-.9} y={3.7} fill={ref('metal')} stroke={ref('metal')} strokeWidth={6.6}/>
      <use href={shape} fill={border} stroke={border} strokeWidth={10}/>
      <use href={shape} fill={ref('metal')} stroke={ref('metal')} strokeWidth={5.5} y={2.6}/>
      <use href={shape} fill={pale} stroke={silvered?'#b0ffff':'#c6ecff'} strokeWidth={3.7} y={-.55}/>
      <use href={shape} fill={ref('metal')} stroke={silvered?'#326d94':'#975420'} strokeWidth={1.65}/>
      <use href={shape} fill={ref('face')}/>
      <g clipPath={ref('fill')}>
        {/* 大块斜光横穿字面。飞白为笔内浅缺口，避免长笔画切断。 */}
        {silvered?
          <path fill="#fff" opacity=".4" d="M0 43L240 56 407 38 556 65 772 45 864 61V66L782 54 547 72 401 49 247 64 0 53Z"/>:
          <path fill="#fffef1" opacity=".57" d="M-3 80L182 62 439 49 664 71 870 37 870 43 683 79 440 56 174 71Z"/>}
        {(silvered?facets:dryBrush).map((d,i)=><g key={i} transform={`translate(${pitch[i]} 0)`}>
          <path d={d} fill={silvered?'#fff':'#80502e'} opacity={silvered?.86:.56}/>
          <path d={d} transform={silvered?'translate(1 6)':'translate(-1.8 2.4)'}
            fill={silvered?'#306b9c':'#fff'} opacity={silvered?.19:.88}/>
        </g>)}
      </g>
      {!silvered&&<g fill="#ffe7a7">
        <path d="M-19 48L15 47 -10 51Z M-14 58L24 53 -5 58Z M8 121L39 108 23 117Z"/>
        <path d="M143 130L177 124 157 129Z M344 127L361 118 350 127Z M574 52L630 49 604 54Z"/>
        <path d="M719 22L745 18 730 23Z M846 66L878 60 853 66Z M817 126L838 111 827 122Z"/>
      </g>}
      <g fill={ref('streak')}>
        <path d="M-27 51L122 42 13 52Z"/>
        <path d="M398 20L577 12 493 20Z"/>
        <path d="M678 23L872 5 827 14Z"/>
      </g>
      {chips.map(([x,y,r],i)=><path key={i} transform={`translate(${x} ${y}) scale(${r})`}
        fill={i%3===0?'#edffff':accent} opacity={i%3===1?.62:.93} d="M-1 -.24L.6 -1 1 .55 -.68 1Z"/>)}
      {glints.map(([x,y,r],i)=><g key={i} transform={`translate(${x} ${y}) scale(${r})`}>
        <circle r={1.45} fill={ref('flare')}/>
        <path fill="#fff" d="M0 -1.12Q.052 -.11 .18 -.052L1.84 0 .18 .052Q.052 .11 0 1.12Q-.052 .11 -.18 .052L-1.84 0 -.18 -.052Q-.052 -.11 0 -1.12Z"/>
      </g>)}
    </g>
  </svg>;
}
