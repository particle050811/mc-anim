import { studies } from '../../试镜选项.ts';
// 用户 12 月 12 日给的两行头衔。原配置按压缩后的 GUI 原点分开缩放，预演的剪辑版提前退出。
import { useLayoutEffect,useRef } from 'react';
import { makePixelFont } from '@库/界面/像素字表.ts';
import glyphs from 'asset:字体/天堂陨落长弓/试镜字';
const font=makePixelFont(glyphs,'字体/天堂陨落长弓/试镜字');
const scenes={
  earth:['主世界','寄生平原','#ffffff','#fff4e3'],
  nether:['下界','寄生下界荒地','#750909','#ffd3b3'],
  end:['末地','寄生末地内陆','#4f219e','#efd8ff'],
  sky:['天堂','恶性增殖空屿','#ffffff','#fff2c6'],
  coda:['主世界','余烬平原','#ffffff','#fff4e3'],
} as const;
export type EventName=keyof typeof scenes;
export function Arrival({field,elapsed,mode=studies.titles}:{field:EventName;elapsed:number;mode?:'native'|'film'|'off'}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    if(!ref.current)return;
    const c=ref.current.getContext('2d')!,native=mode==='native';
    c.clearRect(0,0,3840,730);
    if(mode==='off'||elapsed<0)return;
    const [title,biome,raw,graded]=scenes[field];
    function line(txt:string,format:number,shift:number,hold:number,fade:number,color:string,second:boolean){
      const t=native?elapsed:elapsed-(second?.044:0);
      const intro=native?.5:.16;
      const last=native?hold:field==='coda'?.83:field==='nether'?.68:field==='earth'?.96:.92;
      const release=native?fade:second?.24:.31;
      const opacity=Math.min(255,Math.floor(Math.min(t/intro,(intro+last+release-t)/release)*255));
      if(opacity<=8)return;
      // 全尺寸按 720p GUI 三倍缩放。小标题的基准高度为模组的 70%，留出同字间距。
      const scale=native?9*format:second?12.6:18;
      const y=native?1080+format*shift*9:second?270:107;
      const x=1920-scale*Math.floor(font.textWidth(txt)/2);
      c.save();c.globalAlpha=opacity/255;
      if(!native){
        c.save();
        // 末地的白热箭迹穿过字缝时，压住字背的一小片亮度，遮罩边缘随笔画退远。
        c.translate(1920,y+scale*3.5);
        c.scale((font.textWidth(txt)*scale*.5+108),scale*7.7);
        const shade=c.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,'rgba(4,3,12,.65)');
        shade.addColorStop(.57,'rgba(8,3,14,.48)');
        shade.addColorStop(1,'rgba(6,2,13,0)');
        c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
        c.save();
        c.shadowColor='rgba(1,0,8,.78)';c.shadowBlur=8;
        for(const [dx,dy] of [[0,-3],[0,3],[-3,0],[3,0]])font.draw(c,txt,{x:x+dx,y:y+dy},0,0,'#1d1027',scale);
        c.restore();
      }
      font.draw(c,txt,{x,y},0,0,color,scale,{shadow:true});c.restore();
    }
    line(title,3,-32,3.5,1,native?raw:graded,false);
    line(biome,2.1,-33,2.5,.5,'#ffffff',true);
  },[elapsed,field,mode]);
  return <canvas ref={ref} width={3840} height={730} style={{position:'absolute',left:0,top:0,width:1280,height:730/3,imageRendering:'pixelated',pointerEvents:'none'}}/>;
}
