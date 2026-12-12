import { useLayoutEffect, useRef } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { makePixelFont } from '@库/界面/像素字表.ts';
import fontData from 'asset:字体/天堂陨落长弓/像素字';

const font=makePixelFont(fontData,'字体/天堂陨落长弓/像素字');
// 所用 1.12.2 发行包的弓没有额外描述。白名下的彩色三行是本片写入的 Lore。
// 原版物品提示框的切角、渐变紫边与标题下两像素行距。沿用装配台的字形表和阴影。
const lore = [
  ['天堂陨落长弓', '#ffffff'],
  ['让下界燃烧！', '#ff9865'],
  ['让末地沸腾！', '#e2a6ff'],
  ['让天堂陨落！', '#ffe992'],
] as const;
const panelWidth = Math.ceil(Math.max(...lore.map(([words])=>font.textWidth(words))))+8;
const panelHeight = 48;
// 中文 Unicode 模式下 3840×2160 画布取偶数 UI 缩放 8。保持点阵的半像素笔画。
const pixel = 8;
export function ItemLore({sec}:{sec:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  const opacity=smoothstep(5.79,5.93,sec)*(1-smoothstep(7.245,7.415,sec));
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
    lore.forEach(([words,ink],i)=>font.draw(ctx,words,{x:0,y:0},4,4+10*i+(i===0?0:2),ink,pixel,{shadow:true}));
  },[]);
  return <canvas ref={ref} width={panelWidth*pixel} height={panelHeight*pixel}
    style={{position:'absolute',left:1040,top:318-panelHeight*pixel/6,width:panelWidth*pixel/3,height:panelHeight*pixel/3,opacity,imageRendering:'pixelated'}}/>;
}
