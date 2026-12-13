// 用户本机 Noita 9dbd52ced019 的 inventory、ARROW 与 zh-cn。原图由本地配方读取。
// 所有绘图参数按画布实际像素计，坐标取左上角。图标可换色，透明度来自原图。
// 用户 12-13 指定天堂之箭的切割伤害与爆炸半径，其他法术参数取自本机 ARROW。
import { png } from '@engine/model/贴图.ts';
import uiAtlas from 'asset:贴图/天陨/女巫界面';
import uiData from 'asset:数据/天陨/女巫界面';

type Ctx = CanvasRenderingContext2D;
type Rect = [number, number, number, number];
export type NoitaIcon = 'shuffle'|'spells'|'delay'|'recharge'|'mana'|'gain'|'capacity'|'spread'|
  'always'|'type'|'drain'|'damage'|'radius'|'bounces'|'knockback'|'speed';
type Tile = NoitaIcon|'frame'|'small'|'slot'|'focus'|'projectile'|'arrow'|'sprite';
type Arrow = {
  mana:number; frames:number; spread:number; knockback:number; bounces:number; slice:number;
  radius:number; speed:[number,number]; lifetime:number; variation:number; gravity:number;
};
const {rects,labels,arrow} = uiData as unknown as {
  rects: Record<Tile,Rect>; labels: Record<string,string>; arrow: Arrow;
};
export { labels as noitaLabels, arrow as noitaArrow };
const seconds=(n:string)=>labels.inventory_seconds.replace('$0',n);
const degrees=(n:string)=>labels.inventory_degrees.replace('$0',n);
export const noitaWandRows=[
  ['shuffle',labels.inventory_shuffle,labels.menu_no],
  ['spells',labels.inventory_actionspercast,'1'],
  ['delay',labels.inventory_castdelay,seconds('0.00')],
  ['recharge',labels.inventory_rechargetime,seconds('0.00')],
  ['mana',labels.inventory_manamax,'∞'],
  ['gain',labels.inventory_manachargespeed,'∞'],
  ['capacity',labels.inventory_capacity,'∞'],
  ['spread',labels.inventory_spread,degrees('0.0')],
] as const;
export const noitaAlways=labels.inventory_alwayscasts;

// 先列类型和法力，突出本片主属性，再列施放修正。原件中未找到实机提示框的排版函数。
export const noitaArrowRows=[
  ['type',labels.inventory_actiontype,labels.inventory_actiontype_projectile],
  ['drain',labels.inventory_manadrain,String(arrow.mana)],
  ['damage',labels.inventory_dmg_slice,'2147483647'],
  ['radius',labels.inventory_explosion_radius,'255'],
  ['delay',labels.inventory_mod_castdelay,seconds('+'+(arrow.frames/60).toFixed(2))],
  ['bounces',labels.inventory_mod_bounces,String(arrow.bounces)],
  ['spread',labels.inventory_mod_spread,degrees(arrow.spread.toFixed(1))],
  ['knockback',labels.inventory_mod_knockback,String(arrow.knockback)],
] as const;

// Remotion 也会在无 DOM 的环境分析模块。只在首次绘制时建画布，同步取原像素。
export function noitaBitmap(uri:string){
  let sheet:HTMLCanvasElement|undefined;
  return ()=>{
    if(!sheet){
      const source=png(uri);
      sheet=document.createElement('canvas');
      sheet.width=source.w;
      sheet.height=source.h;
      const ctx=sheet.getContext('2d')!;
      const image=ctx.createImageData(source.w,source.h);
      image.data.set(source.px);
      ctx.putImageData(image,0,0);
    }
    return sheet;
  };
}
const atlas=noitaBitmap(uiAtlas);
let tint:Ctx|undefined;

function tile(ctx:Ctx,key:Tile,x:number,y:number,w:number,h:number){
  ctx.drawImage(atlas(),...rects[key],x,y,w,h);
}

export function drawNoitaIcon(ctx:Ctx,key:NoitaIcon,x:number,y:number,size:number,color?:string){
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if(color){
    if(!tint){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=7;
      tint=canvas.getContext('2d')!;
    }
    tint.clearRect(0,0,7,7);
    tile(tint,key,0,0,7,7);
    tint.globalCompositeOperation='source-in';
    tint.fillStyle=color;
    tint.fillRect(0,0,7,7);
    tint.globalCompositeOperation='source-over';
    ctx.drawImage(tint.canvas,x,y,size,size);
  }else tile(ctx,key,x,y,size,size);
  ctx.restore();
}

// 20 像素整格的中央 16 像素留给法术图。调用方可叠本片自己的天堂之箭。
export function drawNoitaSlot(ctx:Ctx,x:number,y:number,size:number,active:boolean){
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  tile(ctx,'slot',x,y,size,size);
  if(active){
    tile(ctx,'focus',x,y,size,size);
    tile(ctx,'projectile',x,y,size,size);
  }
  ctx.restore();
}

export function drawNoitaArrow(ctx:Ctx,x:number,y:number,size:number){
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  tile(ctx,'arrow',x,y,size,size);
  ctx.restore();
}

// info_box 的四边均为一个原生像素。九切片保留边和角，华丽底图可把 fill 关掉。
export function drawNoitaFrame(ctx:Ctx,x:number,y:number,w:number,h:number,unit=1,fill=true){
  const [u,v,sw,sh]=rects.frame;
  const edge=Math.min(unit,w/2,h/2);
  const xs=[x,x+edge,x+w-edge,x+w],ys=[y,y+edge,y+h-edge,y+h];
  const us=[u,u+1,u+sw-1,u+sw],vs=[v,v+1,v+sh-1,v+sh];
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    if(!fill&&i===1&&j===1)continue;
    ctx.drawImage(atlas(),us[i],vs[j],us[i+1]-us[i],vs[j+1]-vs[j],
      xs[i],ys[j],xs[i+1]-xs[i],ys[j+1]-ys[j]);
  }
  ctx.restore();
}
