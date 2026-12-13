import { useLayoutEffect, useRef } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import fontData from 'asset:字体/天堂陨落长弓/像素字';
import station from 'asset:贴图/天陨/装配台';
import panel from 'asset:贴图/天陨/材料栏';
import { bowAt } from '../../场/1-天陨/长弓.tsx';
import { cell, installed, parts, placed, slot, partSprite, guiWidth, guiHeight, guiScale, detach } from './装配.ts';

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

const scale=12;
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
  // 只取金属皮肤外框与空白行，跳过 Tool Forge 自带的改名输入区。
  ctx.drawImage(sheet,0,0,176,4,0,0,176,4);
  ctx.drawImage(sheet,0,79,176,4,0,4,176,181);
  ctx.drawImage(sheet,0,167,176,6,0,185,176,6);
  text('无尽工具装配台',8,8,'#404040',false);
  text('天堂陨落长弓',168-font.textWidth('天堂陨落长弓'),8,'#404040',false);
  const middle=103;
  ctx.drawImage(sheet,89,37,23,17,108,middle-8,23,17);
  ctx.drawImage(sheet,119,33,26,26,137,middle-13,26,26);
  for(const part of parts){
    const {x,y}=cell(part);
    ctx.drawImage(sheet,7,91,18,18,x-9,y-9,18,18);
  }
  ctx.save();
  ctx.globalAlpha=smoothstep(2.20,2.40,sec);
  icon(ctx,'bow',150,middle,18,sec);
  ctx.restore();

  // 右侧从空的同一块金属框开始。行一旦出现就留在原位，后续只让计数轻亮一下。
  ctx.drawImage(metalPanel,126,83,126,5,178,0,126,5);
  ctx.drawImage(metalPanel,126,88,126,71,178,5,126,179);
  ctx.drawImage(metalPanel,126,159,126,7,178,184,126,7);
  const headerWidth=font.textWidth('组件');
  text('组件',241-headerWidth/2,9,'#f4f4f4');
  rect(241-headerWidth/2,18,headerWidth-.5,.55,'#e3e3e3');
  installed(sec).forEach(({id,name,color,count,arrived,changed},i)=>{
    const lift=1-smoothstep(0,.1,sec-arrived);
    const y=34+23*i;
    const tick=1-smoothstep(0,.123,sec-changed);
    ctx.save();
    ctx.globalAlpha=1-.24*lift;
    icon(ctx,id,192,y,14+1.7*tick,sec);
    text(name,202,y-4,color);
    const amount='×'+count;
    text(amount,295-font.textWidth(amount),y-4,tick>.5?'#ffffff':'#dfdfdf');
    ctx.restore();
  });
  // 先一次性擦去整张面板再画清晰材料，避免槽影与箭头叠两次。
  ctx.save();
  ctx.globalCompositeOperation='destination-out';
  ctx.globalAlpha=smoothstep(2.63,detach,sec);
  rect(0,0,guiWidth,guiHeight,'#000000');
  ctx.restore();
  for(const part of parts){
    const {x,y,angle,flip,size}=slot(part);
    const progress=placed(part,sec);
    ctx.globalAlpha=.056+.944*progress;
    icon(ctx,part.id,x,y,size*(1+.116*Math.sin(Math.PI*progress)),sec,angle,flip);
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
