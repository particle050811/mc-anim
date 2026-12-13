// Noita 简中背包标题与默认文字共用 notosans_zhcn_48，字形按游戏原步进和基线偏移定位。
// size 代表一个汉字的水平步进，以画布实际像素计。只提取本片用到的字形。
import atlas from 'asset:贴图/天陨/女巫字库';
import metrics from 'asset:字体/天陨/女巫字库';
import { noitaBitmap } from './女巫原件.ts';

type Ctx=CanvasRenderingContext2D;
type Glyph=[number,number,number,number,number,number,number];
const {em,baseline,glyphs}=metrics as unknown as {em:number;baseline:number;glyphs:Record<string,Glyph>};
const sheet=noitaBitmap(atlas);
let strip:Ctx|undefined;

function glyph(ch:string){
  if(!glyphs[ch])throw new Error('女巫字库缺「'+ch+'」，请补入界面/试镜字目.txt 后重提天陨女巫字库');
  return glyphs[ch];
}
export const noitaHasText=(text:string)=>Array.from(text).every(ch=>!!glyphs[ch]);
export function noitaTextWidth(text:string,size:number){
  let width=0;
  for(const ch of text)width+=glyph(ch)[6];
  return width*size/em;
}

export function drawNoitaText(ctx:Ctx,text:string,x:number,y:number,size:number,color:string,shadow=false){
  if(!text||size<=0)return 0;
  // 画布按成片分辨率绘制。按实际屏幕步进合字，避免 4K 先降到逻辑像素再拉大三倍。
  const ratio=Math.max(1,Math.abs(ctx.getTransform().a));
  const scale=size*ratio/em,advance=noitaTextWidth(text,size);
  const pad=Math.ceil(size*ratio*.35)+1;
  const w=Math.ceil(advance*ratio)+2*pad,h=Math.ceil(size*ratio)+2*pad;
  if(!strip)strip=document.createElement('canvas').getContext('2d')!;
  if(strip.canvas.width<w)strip.canvas.width=w;
  if(strip.canvas.height<h)strip.canvas.height=h;
  strip.clearRect(0,0,w,h);
  strip.imageSmoothingEnabled=true;
  let cursor=0;
  for(const ch of text){
    const [u,v,sw,sh,dx,dy,step]=glyph(ch);
    if(sw&&sh)strip.drawImage(sheet(),u,v,sw,sh,pad+(cursor+dx)*scale,
      pad+(baseline+dy)*scale,sw*scale,sh*scale);
    cursor+=step;
  }
  strip.globalCompositeOperation='source-in';
  strip.fillStyle=color;
  strip.fillRect(0,0,w,h);
  strip.globalCompositeOperation='source-over';
  ctx.save();
  if(shadow){
    ctx.shadowColor='#09111e';
    ctx.shadowOffsetX=ctx.shadowOffsetY=Math.max(1,Math.round(size*ratio/17));
    ctx.shadowBlur=0;
  }
  ctx.drawImage(strip.canvas,0,0,w,h,(Math.round(x*ratio)-pad)/ratio,
    (Math.round(y*ratio)-pad)/ratio,w/ratio,h/ratio);
  ctx.restore();
  return advance;
}
