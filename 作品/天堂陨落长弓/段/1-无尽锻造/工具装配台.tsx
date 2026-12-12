import { useLayoutEffect, useRef } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import fontData from 'asset:字体/天堂陨落长弓/像素字';
import station from 'asset:贴图/天陨/装配台';
import panel from 'asset:贴图/天陨/材料栏';
import { bowAt } from '../../场/1-天陨/长弓.tsx';
import { armLabelColors, limbTypes, parts, placed, slot, partSprite, guiWidth, guiHeight, guiScale, detach } from './装配.ts';

const font=makePixelFont(fontData,'字体/天堂陨落长弓/像素字');
const skins=new WeakMap<Png,HTMLCanvasElement>();
function surface(tex:Png) {
  let canvas=skins.get(tex);
  if(canvas) return canvas;
  canvas=document.createElement('canvas');
  canvas.width=tex.w;
  canvas.height=tex.h;
  const context=canvas.getContext('2d')!;
  const image=context.createImageData(tex.w,tex.h);
  image.data.set(tex.px);
  context.putImageData(image,0,0);
  skins.set(tex,canvas);
  return canvas;
}

function icon(ctx:CanvasRenderingContext2D,id:string,x:number,y:number,size:number,sec:number,angle=0,flip=1) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/16,size/16*flip);
  ctx.rotate(angle);
  ctx.drawImage(surface(id==='bow'?bowAt(sec):partSprite(id,sec)),-8,-8);
  ctx.restore();
}

const scale=10;
function draw(ctx:CanvasRenderingContext2D,sec:number){
  const sheet=surface(png(station));
  const metalPanel=surface(png(panel));
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.globalAlpha=1;
  ctx.imageSmoothingEnabled=false;
  ctx.scale(scale,scale);
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  };
  const text=(value:string,x:number,y:number,color:string,shadow=true)=>{
    ctx.save();
    ctx.scale(1/scale,1/scale);
    font.draw(ctx,value,{x:0,y:0},x,y,color,scale,{shadow});
    ctx.restore();
  };

  ctx.globalAlpha=1;
  // 只取工具装配台中间和右栏。保留原版宽度与金属框，纵向留出九行，隐藏其他工具、背包和无关物品。
  ctx.drawImage(sheet,0,0,176,18,0,0,176,18);
  ctx.drawImage(sheet,0,79,176,4,0,18,176,167);
  ctx.drawImage(sheet,0,167,176,6,0,185,176,6);
  text('工具装配台',7,6,'#404040',false);
  text('天堂陨落长弓',72,8,'#ffffff');
  const middle=103;
  ctx.drawImage(sheet,89,37,23,17,108,middle-8,23,17);
  ctx.drawImage(sheet,119,33,26,26,137,middle-13,26,26);
  for(const part of parts){
    const {x,y}=slot(part);
    ctx.drawImage(sheet,7,91,18,18,x-9,y-9,18,18);
  }
  ctx.save();
  ctx.globalAlpha=.34*smoothstep(2.29,2.54,sec);
  ctx.filter='grayscale(100%)';
  icon(ctx,'bow',150,middle,18,sec);
  ctx.restore();

  // panel.png 右下为 Tool Forge 金属皮肤。沿中间深色行延伸，四边不做平滑缩放。
  for(const [y,h] of [[0,108],[109,80]]){
    ctx.drawImage(metalPanel,126,83,126,5,178,y,126,5);
    ctx.drawImage(metalPanel,126,88,126,71,178,y+5,126,h-10);
    ctx.drawImage(metalPanel,126,159,126,7,178,y+h-5,126,7);
  }
  const header=(title:string,y:number)=>{
    const w=font.textWidth(title);
    text(title,241-w/2,y,'#f4f4f4');
    rect(241-w/2,y+9,w-.5,.55,'#e3e3e3');
  };
  header('天堂陨落长弓',7);
  limbTypes.forEach((name,i)=>{
    icon(ctx,String(i),191,27+16*i,14,sec);
    text(name+'弓臂',202,23+16*i,armLabelColors[i]);
    text('×2',277,23+16*i,'#dfdfdf');
  });
  header('组件',115);
  for (const [idx,id,label,count] of [[0,'C','无尽催化剂','×1'],[1,'S','闪耀多彩合金弓弦','×7']] as const) {
    icon(ctx,id,192,138+idx*22,15,sec);
    text(label,202,134+idx*22,idx?'#84ffe2':'#aafcff');
    text(count,277,134+idx*22,'#eeeeee');
  }
  // 先一次性擦去整张面板再画清晰材料，避免槽影与箭头叠两次。
  ctx.save();
  ctx.globalCompositeOperation='destination-out';
  ctx.globalAlpha=smoothstep(2.63,detach,sec);
  rect(0,0,guiWidth,guiHeight,'#000000');
  ctx.restore();
  for(const part of parts){
    const {x,y,angle,flip}=slot(part);
    const progress=placed(part,sec);
    ctx.globalAlpha=.16+.84*progress;
    icon(ctx,part.id,x,y,16*(1+.22*Math.sin(Math.PI*progress)),sec,angle,flip);
  }
}

export function ForgeScreen({sec}:{sec:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{draw(ref.current!.getContext('2d')!,sec);},[sec]);
  const show=smoothstep(.63,.89,sec);
  return <canvas ref={ref} width={guiWidth*scale} height={guiHeight*scale} style={{
    position:'absolute',width:guiWidth*guiScale,height:guiHeight*guiScale,top:'50%',left:'50%',
    opacity:show,transform:'translate(-50%,-50%) scale('+(.9+.1*smoothstep(.63,.89,sec))+')',imageRendering:'pixelated',
    filter:'drop-shadow(0 7px 20px #07020b9c)',
  }}/>;
}


// 原版物品提示框的切角、渐变紫边与标题下两像素行距。沿用装配台的字形表和阴影。
const lore = [
  ['天堂陨落长弓', '#55ffff'],
  ['让下界燃烧！', '#ff9865'],
  ['让末地沸腾！', '#e2a6ff'],
  ['让天堂陨落！', '#ffe992'],
] as const;
const panelWidth = Math.ceil(Math.max(...lore.map(([words])=>font.textWidth(words))))+10;
const panelHeight = 49;
const pixel = 6;
export function ItemLore({sec}:{sec:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  const opacity=smoothstep(5.58,5.78,sec)*(1-smoothstep(7.39,7.63,sec));
  useLayoutEffect(()=>{
    const ctx=ref.current!.getContext('2d')!;
    const w=panelWidth, h=panelHeight;
    ctx.save();
    ctx.scale(pixel,pixel);
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#100010f0';
    ctx.fillRect(1,0,w-2,h);
    ctx.fillRect(0,1,1,h-2);
    ctx.fillRect(w-1,1,1,h-2);
    const edge=ctx.createLinearGradient(0,1,0,h-1);
    edge.addColorStop(0,'#5000ff50');
    edge.addColorStop(1,'#28007f50');
    ctx.fillStyle=edge;
    ctx.fillRect(1,1,w-2,1);
    ctx.fillRect(1,h-2,w-2,1);
    ctx.fillRect(1,2,1,h-4);
    ctx.fillRect(w-2,2,1,h-4);
    ctx.restore();
    lore.forEach(([words,ink],i)=>font.draw(ctx,words,{x:0,y:0},5,4+10*i+(i===0?0:2),ink,pixel,{shadow:true}));
  },[]);
  return <canvas ref={ref} width={panelWidth*pixel} height={panelHeight*pixel}
    style={{position:'absolute',left:690,top:360-panelHeight*pixel/2,opacity,imageRendering:'pixelated'}}/>;
}
