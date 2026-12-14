// 12 月 13 日按用户画的第 404 帧挪位。左列放宣告和箭，右列上特性下法杖，中央留给实物弓。
// 布局按用户的 01-Noita法杖面板参考.png。框、图标、法术格和字形都取自本机游戏。
// 这里接收全片秒，不能再经过酒狐的局部动作时钟。
import { useLayoutEffect, useRef } from 'react';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { loreEnd, loreStart } from '../../场/1-天陨/时间线.ts';
import heavenPng from 'asset:贴图/天陨/天堂之箭';
import { catalogue } from '../../场/1-天陨/材料.ts';
import { mergeTraits } from '../../场/1-天陨/匠魂词条.ts';
import { drawNoitaText, noitaTextWidth } from './女巫字库.ts';
import {
  noitaBitmap, drawNoitaFrame, drawNoitaIcon, drawNoitaSlot,
  noitaAlways, noitaArrowGroups, noitaWandRows, type NoitaIcon,
} from './女巫原件.ts';

type Ctx=CanvasRenderingContext2D;
type Box={x:number; y:number; w:number; h:number};
// 两个独立画布只占左右两列。按 1280×720 逻辑画幅布置，中间不建透明大画布。
const width=360, height=720, pixel=3;
const traitsBox={x:15,y:45,w:330,h:300};
const wand={x:15,y:355,w:330,h:320};
const spell={x:0,y:215,w:289,h:270};
const spellScale=1.2;
const heavenArrow=noitaBitmap(heavenPng);

// 和星冠箭同取无尽贪婪 heavenarrow.png 的白青侧面。只画原图左上 16×5，避开尾截面和紫箭。
// 法术格内净宽占八成。按实际画布像素整倍放大，保留一像素的箭杆和透明羽隙。
function arrowImage(ctx:Ctx,x:number,y:number,size:number){
  const {a,d,e,f}=ctx.getTransform();
  const step=Math.round(a*size/20);
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.setTransform(step,0,0,step,Math.round((x+size/2)*a+e-8*step),Math.round((y+size/2)*d+f-2.5*step));
  ctx.drawImage(heavenArrow(),0,0,16,5,0,0,16,5);
  ctx.restore();
}
const traits=mergeTraits(catalogue);
const commands=[
  ['让下界燃烧！','#ff8951'],
  ['让末地沸腾！','#d08bff'],
  ['让天堂陨落！','#ffd45e'],
] as const;
const origin='一砧铸十臂，七弦引星河。';
const effect=['此箭所至，命数归零。','余生，止于此刻。'];
const pearl='#fff8ec', ink='#ded9d5', green='#9cf68e', ice='#9fefff', gold='#f4ce89';
const iconColor:Record<NoitaIcon,string>={
  shuffle:'#c5e5eb',spells:'#e4c6f2',delay:'#c1eaff',recharge:'#f4d693',mana:'#83f3ee',
  gain:'#98daff',capacity:'#edcfac',spread:'#c3e3e7',always:'#bdefff',type:'#bee8f8',
  drain:'#dbbfef',damage:'#ffd879',radius:'#f6ad77',bounces:'#b1eabc',knockback:'#e6d1be',speed:ink,
};

function tint(hex:string,white:number){
  const rgb=parseInt(hex.slice(1),16);
  return '#'+[16,8,0].map(shift=>{
    const channel=rgb>>shift&255;
    return Math.round(channel+(255-channel)*white).toString(16).padStart(2,'0');
  }).join('');
}

// 让亮点在原始单像素边缘滑过。保持直角，保留原件的半透明棕黑底和浅灰边。
function panel(ctx:Ctx,box:Box,phase:number){
  const {w,h}=box;
  ctx.translate(box.x,box.y);
  ctx.fillStyle='rgba(3,4,9,.84)';
  ctx.shadowColor='#040104';ctx.shadowBlur=20;
  ctx.fillRect(1,1,w-2,h-2);
  ctx.shadowBlur=0;
  drawNoitaFrame(ctx,0,0,w,h,5/3,true);
  const wash=ctx.createLinearGradient(0,0,w*.62,h);
  wash.addColorStop(0,'#192b3b75');wash.addColorStop(.32,'#08060975');
  wash.addColorStop(.83,'#03040973');wash.addColorStop(1,'#2a182448');
  ctx.fillStyle=wash;ctx.fillRect(2,2,w-4,h-4);
  const at=.5+.385*Math.sin(phase);
  const gleam=ctx.createLinearGradient(0,h,w,0);
  gleam.addColorStop(0,'#c6905766');gleam.addColorStop(at-.105,'#f0be7700');
  gleam.addColorStop(at,'#c6fcff');gleam.addColorStop(at+.105,'#82ffff00');
  gleam.addColorStop(1,'#9b695a55');
  ctx.strokeStyle=gleam;ctx.lineWidth=1.33;
  ctx.shadowBlur=12;ctx.shadowColor='#75ecff';
  ctx.strokeRect(1,1,w-2,h-2);
  ctx.shadowBlur=0;
}

function rule(ctx:Ctx,w:number,y:number){
  ctx.fillStyle='#dfcfb028';ctx.fillRect(2,y,w-4,1);
  ctx.fillStyle='#090508ac';ctx.fillRect(2,y+1,w-4,1);
}

function star(ctx:Ctx,x:number,y:number,r:number,color:string){
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=11;
  ctx.beginPath();
  ctx.moveTo(0,-r);
  for(let i=0;i<4;i++){
    ctx.quadraticCurveTo(r*.075,-r*.075,r,0);
    ctx.rotate(Math.PI/2);
  }
  ctx.fill();ctx.restore();
}

// 只调字面的高光。长弓名、法术名和号令在阅读期间不改变位置及字距。
function shine(ctx:Ctx,text:string,x:number,y:number,size:number,hue:string,phase:number,outline=false){
  ctx.save();
  let cursor=x;
  for(const [i,ch] of Array.from(text).entries()){
    const glint=Math.max(0,Math.cos(phase-i*.64))**6;
    if(outline){
      ctx.shadowColor='#04020b';ctx.shadowBlur=9;
      drawNoitaText(ctx,ch,cursor,y+1,size,'#080411');
    }
    ctx.shadowColor=hue;ctx.shadowBlur=5+glint*11;
    drawNoitaText(ctx,ch,cursor,y,size,tint(hue,.09+.64*glint));
    cursor+=noitaTextWidth(ch,size)+.67;
  }
  ctx.restore();
}

// 参考图的数值从同一列起笔，左边是原件的图标和行名。法术修正不混入法杖自身属性。
function wandRows(ctx:Ctx){
  noitaWandRows.forEach(([key,label,value],i)=>{
    const y=49+i*20.33, size=value==='∞'?26:18;
    drawNoitaIcon(ctx,key,17,y+1.67,49/3,iconColor[key]);
    drawNoitaText(ctx,label,46,y,18,ink,true);
    drawNoitaText(ctx,value,183,y+(18-size)/2,size,green,true);
  });
}

// 原参考图右边的物品位由一小段星带接手。星点只沿外侧移动，远离数字列。
const motes=(()=>{
  const next=mulberry32(441);
  return Array.from({length:96},()=>({
    x:next(), y:next(), depth:next()**3, phase:next()*Math.PI*2,
  }));
})();
function starlight(ctx:Ctx,t:number){
  ctx.save();
  const band=ctx.createRadialGradient(307,115,3,307,115,102);
  band.addColorStop(0,'#2e80994d');band.addColorStop(.52,'#4c4b8f26');band.addColorStop(1,'#121a2e00');
  ctx.fillStyle=band;ctx.fillRect(203,4,123,216);
  for(const m of motes){
    const flicker=.5+.5*Math.sin(t*2.42+m.phase);
    const y=15+192*m.y+3*t*m.depth;
    const x=260+63*m.x-9*Math.sin(y*.018);
    const size=.5+1.1*m.depth;
    ctx.globalAlpha=.13+.6*flicker;
    ctx.fillStyle=m.depth>.65?pearl:ice;
    if(x<324)ctx.fillRect(x,y,size,size);
  }
  ctx.globalAlpha=.8;
  star(ctx,290,72,5+1.5*Math.cos(2.1*t),ice);
  star(ctx,304,151,3+Math.sin(2*t),gold);
  ctx.restore();
}

function wandCard(ctx:Ctx,t:number,focus:number){
  ctx.save();panel(ctx,wand,2.1*t);
  starlight(ctx,t);
  shine(ctx,'天堂陨落长弓',17,8,24,ice,t*3.2);
  rule(ctx,wand.w,37);
  wandRows(ctx);
  drawNoitaIcon(ctx,'always',17,222,49/3,ice);
  drawNoitaText(ctx,noitaAlways,46,220,18.5,ink,true);
  drawNoitaSlot(ctx,129,210,40,true);
  arrowImage(ctx,129,210,40);
  // 容量为无限，底行展示八个空位。固定法术只放在上面的常驻格内。
  for(let i=0;i<8;i++) drawNoitaSlot(ctx,14+i*38,262,36,false);
  ctx.globalAlpha*=focus;
  const link=ctx.createLinearGradient(170,0,wand.w,0);
  link.addColorStop(0,'#9affff');link.addColorStop(.15,'#66bffdcc');link.addColorStop(1,'#bbeaff28');
  ctx.fillStyle=link;ctx.fillRect(171,229.67,wand.w-171,1);
  star(ctx,320-148*smoothstep(.18,.78,t),230,4.5,ice);
  ctx.restore();
}

// 实机法术提示用暖色细边和同色字，箭的侧面图独立放在属性右侧。
function arrowCard(ctx:Ctx){
  ctx.save();
  ctx.translate(spell.x,spell.y);
  ctx.fillStyle='rgba(13,12,15,.96)';
  ctx.fillRect(0,0,spell.w,spell.h);
  ctx.strokeStyle='#efbd91';ctx.lineWidth=1.8;
  ctx.strokeRect(1,1,spell.w-2,spell.h-2);
  const size=15;
  drawNoitaText(ctx,'天堂之箭',14,13,size,pearl,true);
  effect.forEach((s,i)=>drawNoitaText(ctx,s,14,44+i*17,size,pearl,true));
  let y=88;
  for(const group of noitaArrowGroups){
    for(const [key,label,value] of group){
      drawNoitaIcon(ctx,key,14,y+1,14,pearl);
      drawNoitaText(ctx,label,37,y,size,pearl,true);
      drawNoitaText(ctx,value,143,y,size,pearl,true);
      y+=18;
    }
    y+=14;
  }
  arrowImage(ctx,215,138,64);
  ctx.restore();
}

function affixCard(ctx:Ctx,t:number){
  ctx.save();panel(ctx,traitsBox,t*2.1+.97);
  shine(ctx,'匠魂特性',17,11,19.5,gold,2.7*t);
  drawNoitaText(ctx,origin,17,39,16.5,'#ddd2b9',true);
  rule(ctx,traitsBox.w,63);
  // 深色材料用原色作菱形标记，旁边把同色字提亮。两列从上往下各读十条。
  for(const [i,trait] of traits.entries()){
    const x=17+Math.floor(i/10)*155,y=74+i%10*21.5;
    ctx.save();
    ctx.translate(x+4,y+8);ctx.rotate(Math.PI/4);
    ctx.fillStyle=tint(trait.color,.54);ctx.fillRect(-3.67,-3.67,7.33,7.33);
    ctx.fillStyle=trait.color;ctx.fillRect(-2.67,-2.67,5.33,5.33);
    ctx.restore();
    drawNoitaText(ctx,trait.text,x+16,y,16.8,tint(trait.color,.58),true);
  }
  ctx.restore();
}

function invocation(ctx:Ctx,t:number){
  // 三句号令与天堂之箭共用左列中轴。
  const center=spell.x+spell.w/2;
  ctx.save();ctx.translate(center,122);
  ctx.scale(1.22,1);
  const sky=ctx.createRadialGradient(0,0,18,0,0,110);
  sky.addColorStop(0,'#05081beb');sky.addColorStop(.56,'#120e228f');sky.addColorStop(1,'#100f1a00');
  ctx.fillStyle=sky;ctx.fillRect(-110,-110,220,220);
  ctx.restore();
  for(const [i,[text,hue]] of commands.entries()){
    const y=73+i*34,size=22;
    const x=center-(noitaTextWidth(text,size)+(text.length-1)*.67)/2+3.67;
    ctx.save();
    const a=smoothstep(.02+.05*i,.18+.05*i,t);
    ctx.globalAlpha*=a;
    shine(ctx,text,x,y,size,hue,t*3.2-1.05*i,true);
    ctx.restore();
  }
  ctx.save();
  const color=ctx.createLinearGradient(center-97,0,center+97,0);
  color.addColorStop(0,'#8be8ff00');color.addColorStop(.5,'#bceaffb0');color.addColorStop(1,'#8be8ff00');
  ctx.fillStyle=color;
  for(const y of [54,181]){
    ctx.fillRect(center-97,y,194,.67);
    star(ctx,center,y,7+1.8*Math.cos(t*3.2),ice);
  }
  ctx.restore();
}

function paint(ctx:Ctx,t:number,left:boolean){
  ctx.setTransform(pixel,0,0,pixel,0,0);ctx.clearRect(0,0,width,height);
  const focus=smoothstep(.08,.24,t);
  ctx.save();
  if(left){
    // 两侧中线距画幅外缘各 215。宣告上沿为 54，箭卡下沿为 485，整列按这两端居中。
    ctx.translate((width-spell.w*spellScale)/2,(height-(54+spell.y+spell.h)*spellScale)/2);
    ctx.scale(spellScale,spellScale);
    invocation(ctx,t);
    ctx.globalAlpha=focus;
    arrowCard(ctx);
  }else{
    wandCard(ctx,t,focus);
    ctx.globalAlpha=smoothstep(.04,.21,t);
    affixCard(ctx,t);
  }
  ctx.restore();
}

export function ItemLore({sec}:{sec:number}){
  const left=useRef<HTMLCanvasElement>(null), right=useRef<HTMLCanvasElement>(null);
  const t=sec-loreStart;
  const opacity=smoothstep(0,.14,t)*(1-smoothstep(loreEnd-9/60,loreEnd,sec));
  useLayoutEffect(()=>{
    if(opacity<=0)return;
    if(left.current) paint(left.current.getContext('2d')!,t,true);
    if(right.current) paint(right.current.getContext('2d')!,t,false);
  },[t,opacity]);
  if(opacity<=0)return null;
  const style={position:'absolute',width,height,top:0,opacity,pointerEvents:'none'} as const;
  return <>
    <canvas ref={left} width={width*pixel} height={height*pixel} style={{...style,left:35}}/>
    <canvas ref={right} width={width*pixel} height={height*pixel} style={{...style,right:35}}/>
  </>;
}
