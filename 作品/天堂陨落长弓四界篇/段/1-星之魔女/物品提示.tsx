// 物品名、三句铭文和词条沿用游戏像素字。法力与投射物参数用 Noita 简中位图、法术格和原生图标。
// 字框铺在本片的银河上。成品合并特性与装配台按同一套部件求值，右侧不再放第二把弓。
import { useLayoutEffect,useRef } from 'react';
import { png } from '@engine/model/贴图.ts';
import { smoothstep,mulberry32 } from '@engine/core/数学.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import galaxy from 'asset:贴图/星空/银河赤道8K';
import fontData from 'asset:字体/天陨/四界字';
import { catalogue } from '../../场/1-天陨/材料.ts';
import { mergeTraits } from '../../场/1-天陨/匠魂词条.ts';
import { drawNoitaText,noitaTextWidth } from './女巫字库.ts';
import { drawNoitaIcon,drawNoitaSlot,drawNoitaFrame,drawNoitaArrow,noitaWandRows,noitaArrowRows,noitaAlways,type NoitaIcon } from './女巫原件.ts';

type Ctx=CanvasRenderingContext2D;
const font=makePixelFont(fontData,'字体/天陨/四界字');
const traits=mergeTraits(catalogue);
const width=522,height=672,pixel=3;
const lore=[
  ['让下界燃烧！','#ff8951'],
  ['让末地沸腾！','#d08bff'],
  ['让天堂陨落！','#ffd45e'],
] as const;
const poem=['那一日，四界共见一线寒光。','熔岩倒悬，群岛失岸。','云上的城，落作人间的雨。','此箭所至，命数归零。余生，止于此刻。'];
const ice='#8ee7ff',milk='#ecfbff',silver='#c3d4ee',turquoise='#57ffdd';
const symbols=[ice,'#e2c1ff','#94fdff','#ffd387',turquoise,'#94e2ff','#f4daac','#b5e3fc'];
const rays=(()=>{
  const rand=mulberry32(355292);
  return Array.from({length:430},()=>[rand()*width,rand()*height,.23+rand()**5*1.05,rand()*6.28]);
})();

function lighten(hex:string,a:number){
  const color=parseInt(hex.slice(1),16);
  return '#'+[16,8,0].map(t=>{
    const v=(color>>t)&255;
    return Math.min(255,Math.round(v+(255-v)*a)).toString(16).padStart(2,'0');
  }).join('');
}

let band:HTMLCanvasElement|undefined;
function milkyWay(){
  if(band)return band;
  const sheet=png(galaxy);
  band=document.createElement('canvas');
  const w=band.width=1800,h=band.height=1840;
  const ctx=band.getContext('2d')!,image=ctx.createImageData(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const src=4*((j+Math.floor(sheet.h*.66)-h/2)*sheet.w+i+Math.floor(sheet.w*.76)-w/2);
    const pos=4*(j*w+i);
    for(let k=0;k<3;k++){
      const g=sheet.px[src+k]/255;
      image.data[pos+k]=Math.min(255,(Math.pow(2,6.3*g)-1)*[4.4,6.25,9.12][k]);
    }
    image.data[pos+3]=255;
  }
  ctx.putImageData(image,0,0);
  return band;
}
function background(ctx:Ctx,sec:number){
  const base=ctx.createLinearGradient(0,0,200,height);
  base.addColorStop(0,'#0a1021');base.addColorStop(.55,'#030918');base.addColorStop(1,'#160c1b');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,width,height);
  ctx.save();
  ctx.translate(250,219);
  ctx.rotate(-.48);
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=.91;
  ctx.drawImage(milkyWay(),-468+7*Math.sin(sec),-468,936,997);
  ctx.restore();
  const shade=ctx.createLinearGradient(0,0,0,height);
  shade.addColorStop(0,'#03071431');shade.addColorStop(.23,'#050e1ccc');shade.addColorStop(.65,'#030818e7');shade.addColorStop(1,'#0e051140');
  ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
  for(const [x,y,d,t] of rays){
    ctx.fillStyle='rgba(181,235,255,'+(.27+.21*Math.sin(t+sec*3))+')';
    ctx.fillRect(x,y,d,d);
  }
  // 以方日食和一颗掠过冠层的星作页眉，亮面只在文字另一侧展开。
  ctx.save();ctx.translate(412,68);
  const corona=ctx.createRadialGradient(0,0,23,0,0,101);
  corona.addColorStop(0,'#fff4ce');corona.addColorStop(.15,'#ffad75');corona.addColorStop(.28,'#ff46449d');corona.addColorStop(1,'#be161500');
  ctx.fillStyle=corona;ctx.fillRect(-104,-104,208,208);
  ctx.rotate(.164);
  const rim=ctx.createLinearGradient(-33,-33,33,34);
  rim.addColorStop(0,'#a84352');rim.addColorStop(.33,'#33091f');rim.addColorStop(1,'#080611');
  ctx.fillStyle=rim;ctx.fillRect(-32,-32,64,64);
  ctx.strokeStyle='#ffba89';ctx.lineWidth=.87;ctx.strokeRect(-32,-32,64,64);
  ctx.fillStyle='#ec4343';
  for(let i=-12;i<=12;i++){
    const w=9*Math.sin((12+i)*Math.PI/24);
    ctx.fillRect(-w,i*1.72,w*2,2);
  }
  ctx.fillStyle='#14071c';ctx.fillRect(-2.9,-12,5.8,25);
  ctx.rotate(-.62);ctx.translate(39+sec*1.3,3);
  ctx.shadowColor=ice;ctx.shadowBlur=14;ctx.fillStyle='#ddffff';
  ctx.fillRect(-157,-.54,237,1.15);ctx.fillRect(-1,-13,2,26);ctx.fillRect(-3,-3,6,6);
  ctx.restore();
}

function luminous(ctx:Ctx,sec:number,text:string,x:number,y:number,scale:number,color:string,pace:number){
  let at=x;
  for(const [i,ch] of Array.from(text).entries()){
    const energy=Math.max(0,Math.cos(4.6*sec-i*.81+pace))**4;
    const ink=lighten(color,.12+.79*energy);
    ctx.save();
    ctx.scale(1/pixel,1/pixel);
    ctx.shadowColor=color;ctx.shadowBlur=2+energy*9;
    font.draw(ctx,ch,{x:Math.round(at*pixel),y:Math.round(y*pixel)},0,0,ink,scale,{shadow:true});
    ctx.restore();
    at+=font.textWidth(ch)*scale/pixel+scale*.083;
  }
}
function divide(ctx:Ctx,y:number){
  const fill=ctx.createLinearGradient(16,0,width-16,0);
  fill.addColorStop(0,'#65cfff0a');fill.addColorStop(.48,'#79d3ffaa');fill.addColorStop(1,'#65cfff0a');
  ctx.fillStyle=fill;ctx.fillRect(15,y,width-30,.8);
}
function frame(ctx:Ctx,sec:number){
  drawNoitaFrame(ctx,0,0,width,height,2.3,false);
  ctx.save();
  const u=.5+.43*Math.sin(3.25*sec);
  const glow=ctx.createLinearGradient(0,height,width,0);
  glow.addColorStop(0,'#c4bd7f');glow.addColorStop(u-.065,'#5997ad');
  glow.addColorStop(u,'#edffff');glow.addColorStop(u+.065,'#56cadd');glow.addColorStop(1,'#8e89de');
  ctx.shadowColor='#64dfff';ctx.shadowBlur=13;ctx.strokeStyle=glow;ctx.lineWidth=1.5;ctx.strokeRect(4.5,4.5,width-9,height-9);
  for(const x of [0,1])for(const y of [0,1]){
    ctx.save();ctx.translate(x*width,y*height);ctx.scale(1-2*x,1-2*y);
    ctx.fillStyle=ice;
    ctx.fillRect(8,8,31,2);ctx.fillRect(8,8,2,31);ctx.fillRect(12,12,4,4);
    ctx.restore();
  }
  ctx.restore();
}
type DataRow=readonly [NoitaIcon,string,string];
function entries(ctx:Ctx,rows:readonly DataRow[],x:number,right:number){
  rows.forEach(([key,label,value],i)=>{
    const y=182+i*22;
    const peak=key==='damage'||key==='radius';
    const hue=peak?'#ffcf84':symbols[i];
    drawNoitaIcon(ctx,key,x,y+2,14,hue);
    drawNoitaText(ctx,label,x+23,y,15.6,peak?milk:silver,true);
    const size=peak?17:15.6;
    if(value==='∞'){
      ctx.save();ctx.translate(right-17,y+3);ctx.strokeStyle=turquoise;ctx.lineWidth=2;
      ctx.beginPath();
      for(let k=0;k<=64;k++){
        const t=k*Math.PI/32;
        ctx.lineTo(8*Math.sin(t)+8,4.4*Math.sin(2*t)+5);
      }
      ctx.stroke();ctx.restore();
    }else drawNoitaText(ctx,value,right-noitaTextWidth(value,size),y,size,peak?'#ffe6a3':turquoise,true);
  });
}
function paint(ctx:Ctx,time:number){
  const sec=time-5.75;
  ctx.setTransform(pixel,0,0,pixel,0,0);ctx.clearRect(0,0,width,height);
  background(ctx,sec);
  luminous(ctx,sec,'天堂陨落长弓',26,18,11,ice,0);
  lore.forEach(([line,ink],i)=>luminous(ctx,sec,line,27,61+i*23,6.5,ink,.54*i));
  divide(ctx,137);
  drawNoitaIcon(ctx,'always',23,151,16,ice);
  drawNoitaText(ctx,noitaAlways,47,149,17.5,milk,true);
  drawNoitaSlot(ctx,128,144,26,true);
  drawNoitaArrow(ctx,131,147,20);
  luminous(ctx,sec,'天堂之箭',166,148,6.5,ice,3.2);
  // 空槽属于后备栏。让原箭紧贴始终施放，先读清固定法术，再读额外空位。
  for(let i=0;i<8;i++)drawNoitaSlot(ctx,290+i*26,146,21,false);
  ctx.fillStyle='#6feaff33';ctx.fillRect(260,176,1,176);
  entries(ctx,noitaWandRows,23,241);
  entries(ctx,noitaArrowRows,279,width-24);
  divide(ctx,363);
  luminous(ctx,sec,'匠魂特性',25,377,6.7,'#e8d2a7',-.85);
  for(let i=0;i<traits.length;i++){
    const t=traits[i];
    const x=27+Math.floor(i/7)*163,y=405+i%7*20;
    ctx.save();ctx.scale(1/pixel,1/pixel);
    const formatted=lighten(t.color,.56);
    ctx.fillStyle=t.color;
    ctx.fillRect(x*pixel,(y+4)*pixel,10,20);
    font.draw(ctx,t.text,{x:(x+9)*pixel,y:y*pixel},0,0,formatted,5.6,{shadow:true});
    ctx.restore();
  }
  divide(ctx,552);
  for(const [i,line] of poem.entries()){
    const size=i===3?17:15;
    const center=(width-noitaTextWidth(line,size))/2;
    drawNoitaText(ctx,line,center,565+i*22+(i===3?4:0),size,i===3?'#fff1cb':'#e9ddec',true);
  }
  frame(ctx,sec);
}

export function ItemLore({sec}:{sec:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{paint(ref.current!.getContext('2d')!,sec);},[sec]);
  const opacity=smoothstep(5.79,5.985,sec)*(1-smoothstep(7.26,7.455,sec));
  const x=733+32*(1-smoothstep(5.79,6.04,sec));
  return <canvas width={width*pixel} height={height*pixel} ref={ref} style={{
    position:'absolute',width,height,top:24,left:x,opacity,boxShadow:'0 0 19px #152948ae',pointerEvents:'none',
  }}/>;
}
