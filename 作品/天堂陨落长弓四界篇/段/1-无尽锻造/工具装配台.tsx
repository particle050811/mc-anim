import { catalogue } from '../../场/1-天陨/材料.ts';
import { studies } from '../../试镜选项.ts';
// 同一张合成图保留原来十个弓臂位、七个弦位和催化剂。最右栏只滚动行内容，标题和外框固定。
import { useLayoutEffect, useRef } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import fontData from 'asset:字体/天陨/四界字';
import station from 'asset:贴图/天陨/装配台';
import panel from 'asset:贴图/天陨/材料栏';
import { bowAt } from '../../场/1-天陨/长弓.tsx';
import { drawToolSelection, toolSelections, type ToolPanel } from './工具选择.ts';
import { assemblyTime,placementRate,offset,split,scrollAt,cell,installed,parts,placed,slot,partSprite,guiWidth,guiHeight,guiScale,detach } from './装配.ts';
const font=makePixelFont(fontData,'字体/天陨/四界字');
const skins=new WeakMap<Png,HTMLCanvasElement>();
function surface(tex:Png){
  const cached=skins.get(tex);
  if(cached)return cached;
  const c=document.createElement('canvas');c.width=tex.w;c.height=tex.h;
  const ctx=c.getContext('2d')!,image=ctx.createImageData(tex.w,tex.h);
  image.data.set(tex.px);ctx.putImageData(image,0,0);skins.set(tex,c);return c;
}
type Canvas=CanvasRenderingContext2D;
function icon(ctx:Canvas,id:string,x:number,y:number,size:number,sec:number,angle=0,flip=1){
  ctx.save();ctx.translate(x,y);ctx.scale(size/16,size/16*flip);ctx.rotate(angle);
  ctx.drawImage(surface(id==='bow'?bowAt(sec):partSprite(id,assemblyTime(sec))),-8,-8);
  ctx.restore();
}
const scale=8;
const readable=(color:string)=>{
  const [r,g,b]=split(color);
  const y=.25*r+.63*g+.12*b;
  const w=Math.max(0,(172-y)/(255-y||1));
  return '#'+[r,g,b].map(c=>Math.round(c+(255-c)*w).toString(16).padStart(2,'0')).join('');
};
function draw(ctx:Canvas,sec:number,kind:ToolPanel){
  const sheet=surface(png(station)),frame=surface(png(panel)),metal=kind==='forge';
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.globalAlpha=1;ctx.imageSmoothingEnabled=false;ctx.scale(scale,scale);
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const text=(value:string,x:number,y:number,color:string,shadow=true,size=scale)=>{
    ctx.save();ctx.scale(1/scale,1/scale);
    font.draw(ctx,value,{x:x*scale,y:y*scale},0,0,color,size,{shadow});
    ctx.restore();
    return font.textWidth(value)*size/scale;
  };
  const chosen=sec>=.84;
  drawToolSelection(ctx,{x:2,y:9,kind,sec,surface,selected:chosen?'heaven':'repair',hover:sec>=.65&&!chosen?'heaven':undefined});
  const last=toolSelections[kind].last;
  const pulse=smoothstep(.68,.85,sec)*(1-smoothstep(.94,1.27,sec));
  if(pulse>0){
    ctx.save();ctx.globalAlpha=pulse;
    const x=2+last.x,y=9+last.y;
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){
      rect(x+i*12,y+j*17,6,1,'#f5edff');rect(x+i*17,y+j*12,1,6,'#f5edff');
    }
    ctx.restore();
  }
  ctx.save();ctx.translate(offset,0);
  ctx.drawImage(sheet,0,0,176,4,0,0,176,4);
  ctx.drawImage(sheet,0,79,176,4,0,4,176,181);
  ctx.drawImage(sheet,0,167,176,6,0,185,176,6);
  text('神匠锻铸之砧',10,8,'#404040',false);
  const selected=chosen?'天堂陨落长弓':'修复&强化';
  text(selected,168-font.textWidth(selected),8,'#404040',false);
  const middle=103;
  ctx.drawImage(sheet,89,37,23,17,108,middle-8,23,17);
  ctx.drawImage(sheet,119,33,26,26,137,middle-13,26,26);
  if(chosen)for(const part of parts){
    const {x,y}=cell(part);
    ctx.drawImage(sheet,7,91,18,18,x-offset-9,y-9,18,18);
  }
  ctx.save();ctx.globalAlpha=smoothstep(detach-.5,detach-.37,sec);
  icon(ctx,'bow',150,middle,18,sec);
  ctx.restore();ctx.restore();
  const pane=offset+178, w=guiWidth-pane;
  const strip=(src:number,srcH:number,y:number,h:number)=>{
    ctx.drawImage(frame,126,src,5,srcH,pane,y,5,h);
    ctx.drawImage(frame,131,src,116,srcH,pane+5,y,w-10,h);
    ctx.drawImage(frame,247,src,5,srcH,pane+w-5,y,5,h);
  };
  const base=metal?83:0;
  strip(base,5,0,5);strip(base+5,71,5,179);strip(base+76,7,184,7);
  const rows=installed(sec),head=chosen?'组件':'修复&强化';
  const x0=pane+(w-font.textWidth(head))/2;
  text(head,x0,9,'#f0f0f0');
  rect(x0,18,font.textWidth(head)-.5,.5,'#e5e5e5');
  if(chosen){
    const marker=String(rows.reduce((total,row)=>total+row.count,0)).padStart(2,'0')+'/18';
    text(marker,pane+w-10-font.textWidth(marker)*.75,10,'#b6b6b6',true,6);
  }
  const scroll=scrollAt(sec), rowPitch=22.5;
  ctx.save();ctx.beginPath();ctx.rect(pane+5,24,w-13,rowPitch*7+.2);ctx.clip();
  rows.forEach(({id,name,ink,traits,arrived,count},i)=>{
    const y=24.5+Math.floor((i-scroll)*rowPitch*scale)/scale;
    if(y<1||y>182)return;
    const tick=1-smoothstep(0,.12,(sec-arrived)*placementRate);
    ctx.save();
    if(tick>.001){ctx.save();ctx.globalAlpha=tick*.16;rect(pane+6,y,w-15,21,readable(ink));ctx.restore();}
    icon(ctx,id,pane+16,y+10.15,15+tick,sec);
    // 渐消物质没有原生特性。没有副行的零件将名字与数量居中，改编说明只放在逐格来源表。
    const rowY=y+(traits.length||catalogue[id].note?0:4.9);
    text(name,pane+27,rowY+1.3,readable(ink));
    text('×'+count,pane+w-22,rowY+2.1,count>1?readable(ink):'#e5e5e5',true,count>1?7:6);
    let x=pane+27;
    if(traits.length){
      const n=font.textWidth(traits.map(t=>t.text).join(' · '));
      const size=n*.875>w-38?Math.min(6,Math.floor((w-38)*8/n)):7;
      traits.forEach(({text:value,color},j)=>{
        if(j)x+=text(' · ',x,y+11.7,'#888888',true,size);
        x+=text(value,x,y+11.7,readable(color),true,size);
      });
    }else text(catalogue[id].note??'',x,y+11.7,'#bbbbbb',true,7);
    rect(pane+26,y+20.7,w-38,.25,metal?'#414141':'#493830');
    ctx.restore();
  });
  ctx.restore();
  if(rows.length>7){
    const handle=Math.floor(156*7/(7+scroll));
    rect(pane+w-8,24,2,156,'#141414');
    rect(pane+w-8,24+156-handle,2,handle,'#9c9c9c');
  }
  ctx.save();ctx.globalCompositeOperation='destination-out';
  ctx.globalAlpha=smoothstep(detach-.24,detach,sec);rect(0,0,guiWidth,guiHeight,'#000000');
  ctx.restore();
  if(chosen)for(const part of parts){
    const {x,y,angle,flip,size}=slot(part);
    const progress=placed(part,sec);
    ctx.globalAlpha=.056+.944*progress;
    icon(ctx,part.id,x,y,size*(1+.116*Math.sin(Math.PI*progress)),sec,angle,flip);
  }
}
export function ForgeScreen({sec,kind=studies.bench}:{sec:number;kind?:ToolPanel}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{draw(ref.current!.getContext('2d')!,sec,kind);},[sec,kind]);
  const show=smoothstep(.51,.72,sec);
  return <canvas ref={ref} width={guiWidth*scale} height={guiHeight*scale} style={{
    position:'absolute',width:guiWidth*guiScale,height:guiHeight*guiScale,top:'50%',left:'50%',
    opacity:show,transform:'translate(-50%,-50%)',imageRendering:'pixelated',
  }}/>;
}
