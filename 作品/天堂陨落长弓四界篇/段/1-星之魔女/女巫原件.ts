// 用户本机 Noita 9dbd52ced019 的 inventory、ARROW 与 zh-cn。原图由本地配方读取。
// 所有绘图参数按画布实际像素计，坐标取左上角。图标可换色，透明度来自原图。
// 用户 12-14 指定天堂之箭显示投射物伤害，沿用原伤害值与爆炸半径。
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

// 12-14 按实机提示分组。无限法力的长弓常驻此箭，离弦即发。
// 速度用跨界飞行的夸张量级，数值仅供物品介绍，不参与飞行计时。
export const noitaArrowGroups=[
  [
    ['type',labels.inventory_actiontype,labels.inventory_actiontype_projectile],
    ['drain',labels.inventory_manadrain,'0'],
  ],
  [
    ['projectileDamage','投射物伤害','2147483647'],
    ['radius',labels.inventory_explosion_radius,'255'],
    ['speed',labels.inventory_actiontype_projectile+labels.inventory_speed,'4096'],
  ],
  [
    ['delay',labels.inventory_mod_castdelay,seconds('+0.00')],
    ['spread',labels.inventory_spread,degrees('0.0')],
  ],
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

export function drawNoitaIcon(ctx:Ctx,key:NoitaIcon|'projectileDamage',x:number,y:number,size:number,color?:string){
  // 本机图集只收了切割伤害。按用户实机截图的七格点阵画投射物和两点尾迹。
  if(key==='projectileDamage'){
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(size/7,size/7);
    ctx.fillStyle=color??'#fff';
    ctx.fillRect(0,3,1,1);
    ctx.fillRect(2,3,1,1);
    ctx.fillRect(4,3,3,1);
    ctx.fillRect(5,2,1,3);
    ctx.restore();
    return;
  }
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
