// 用户 12 月 12 日给的两行头衔。模组原配置按缩放后的 GUI 原点定位，成片用画幅上方的固定位置。
import { studies } from '../../试镜选项.ts';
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
type Mode = typeof studies.titles;
type Row = 'dimension' | 'biome';

// 2026-12-14 用户确定五处提示共用同一组阅读时长。第二行沿用原入场错峰，延迟不占用全亮时间。
// native 按 Traveler's Titles 1.20 Forge 4.0.2 的默认刻数折算，给试镜对照使用。
const timing = {
  film: {
    dimension: { delay: 0, fadeIn: .25, hold: 2, fadeOut: .5 },
    biome: { delay: .044, fadeIn: .25, hold: 1.8, fadeOut: .35 },
  },
  native: {
    dimension: { delay: 0, fadeIn: .5, hold: 3.5, fadeOut: 1 },
    biome: { delay: 0, fadeIn: .5, hold: 2.5, fadeOut: .5 },
  },
};

export function titleOpacity(elapsed: number, row: Row, mode: Mode) {
  if (mode === 'off') return 0;
  const { delay, fadeIn, hold, fadeOut } = timing[mode][row];
  const t = elapsed - delay;
  const fadeStart = fadeIn + hold;
  const alpha = Math.floor(255 * Math.min(1, t / fadeIn, 1 - (t - fadeStart) / fadeOut));
  return alpha > 8 ? alpha : 0;
}

export function Arrival({field,elapsed,mode=studies.titles}:{field:EventName;elapsed:number;mode?:Mode}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    if(!ref.current)return;
    const c=ref.current.getContext('2d')!,native=mode==='native';
    c.clearRect(0,0,3840,730);
    if(mode==='off'||elapsed<0)return;
    const [title,biome,raw,graded]=scenes[field];
    function line(row: Row, txt: string, format: number, shift: number, color: string) {
      const opacity = titleOpacity(elapsed, row, mode);
      if (!opacity) return;
      const second = row === 'biome';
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
    line('dimension', title, 3, -32, native ? raw : graded);
    line('biome', biome, 2.1, -33, '#ffffff');
  },[elapsed,field,mode]);
  return <canvas ref={ref} width={3840} height={730} style={{position:'absolute',left:0,top:0,width:1280,height:730/3,imageRendering:'pixelated',pointerEvents:'none'}}/>;
}
