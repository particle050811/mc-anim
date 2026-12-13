// 使用原存档的方块注册名与朝向面。锁门和陷阱保留伪装外皮，银殿的柱头和柱身分别取面。
// 静态场景仅画箱子和围栏的外轮廓，门内方块实体及战利品不进入镜头。
import * as T from 'three';
import { blightArt, type BlightSprite } from './寄染原图.ts';
import { decode,convertIndexedToRgb } from 'fast-png';
import { textureNames } from '@engine/voxel/真实方块表.ts';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { base64Bytes } from '@engine/core/base64.ts';
import islands from 'asset:数据/天境/浮岛';
import tex0 from 'asset:贴图/天境/aether_dirt';
import tex1 from 'asset:贴图/天境/aether_grass_block_side';
import tex2 from 'asset:贴图/天境/aether_grass_block_top';
import tex3 from 'asset:贴图/天境/ambrosium_ore';
import tex4 from 'asset:贴图/天境/angelic_stone';
import tex5 from 'asset:贴图/天境/berry_bush';
import tex6 from 'asset:贴图/天境/blue_aercloud';
import tex7 from 'asset:贴图/天境/carved_stone';
import tex8 from 'asset:贴图/天境/cold_aercloud';
import tex9 from 'asset:贴图/天境/crystal_fruit_leaves';
import tex10 from 'asset:贴图/天境/crystal_leaves';
import tex11 from 'asset:贴图/天境/decorated_holiday_leaves';
import tex12 from 'asset:贴图/天境/golden_aercloud';
import tex13 from 'asset:贴图/天境/golden_oak_leaves';
import tex14 from 'asset:贴图/天境/golden_oak_log';
import tex15 from 'asset:贴图/天境/golden_oak_sapling';
import tex16 from 'asset:贴图/天境/gravitite_ore';
import tex17 from 'asset:贴图/天境/hellfire_stone';
import tex18 from 'asset:贴图/天境/holiday_leaves';
import tex19 from 'asset:贴图/天境/holystone';
import tex20 from 'asset:贴图/天境/icestone';
import tex21 from 'asset:贴图/天境/light_angelic_stone';
import tex22 from 'asset:贴图/天境/light_hellfire_stone';
import tex23 from 'asset:贴图/天境/mossy_holystone';
import tex24 from 'asset:贴图/天境/pillar_carved';
import tex25 from 'asset:贴图/天境/pillar_side';
import tex26 from 'asset:贴图/天境/pillar_top';
import tex27 from 'asset:贴图/天境/purple_flower';
import tex28 from 'asset:贴图/天境/quicksoil';
import tex29 from 'asset:贴图/天境/sentry_stone';
import tex30 from 'asset:贴图/天境/skyroot_leaves';
import tex31 from 'asset:贴图/天境/skyroot_log';
import tex32 from 'asset:贴图/天境/skyroot_log_top';
import tex33 from 'asset:贴图/天境/white_flower';
import tex34 from 'asset:贴图/天境/zanite_ore';
import tex35 from 'asset:贴图/天陨/mycelium_block';
import tex36 from 'asset:贴图/天陨/mycelium_roots';
import tex37 from 'asset:贴图/天陨/fibrous_flesh';
import tex38 from 'asset:贴图/天陨/malignant_flesh';

type Ruin={tag:number;blocks:number;clipped:boolean;taggedBounds:number[]};
const raw=islands as unknown as {palette:string[];boxes:string;dungeons:Ruin[]};
const art:Record<string,string>={
  aether_dirt:tex0,
  aether_grass_block_side:tex1,
  aether_grass_block_top:tex2,
  ambrosium_ore:tex3,
  angelic_stone:tex4,
  berry_bush:tex5,
  blue_aercloud:tex6,
  carved_stone:tex7,
  cold_aercloud:tex8,
  crystal_fruit_leaves:tex9,
  crystal_leaves:tex10,
  decorated_holiday_leaves:tex11,
  golden_aercloud:tex12,
  golden_oak_leaves:tex13,
  golden_oak_log:tex14,
  golden_oak_sapling:tex15,
  gravitite_ore:tex16,
  hellfire_stone:tex17,
  holiday_leaves:tex18,
  holystone:tex19,
  icestone:tex20,
  light_angelic_stone:tex21,
  light_hellfire_stone:tex22,
  mossy_holystone:tex23,
  pillar_carved:tex24,
  pillar_side:tex25,
  pillar_top:tex26,
  purple_flower:tex27,
  quicksoil:tex28,
  sentry_stone:tex29,
  skyroot_leaves:tex30,
  skyroot_log:tex31,
  skyroot_log_top:tex32,
  white_flower:tex33,
  zanite_ore:tex34,
  mycelium_block:tex35,
  mycelium_roots:tex36,
  fibrous_flesh:tex37,
  malignant_flesh:tex38,
  ...blightArt,
};
export const voxelNames=raw.palette.map(s=>s.split(':')[1]);
export const dungeons=raw.dungeons;
let decoded:Int16Array|undefined;
export const islandBoxes=()=>decoded??=new Int16Array(base64Bytes(raw.boxes).buffer);
const names=Object.keys(art);
const builtins=['grass','tall_grass_top','smooth_stone','snow','blue_wool','glowstone','poppy','dandelion','netherrack','water_still','fire_0','oak_planks','torch'];
const tiles=names.concat(builtins);
const face=(key:string)=>tiles.indexOf(key);
export const tissueLayer=face('mycelium_block');

// 原存档提供树种、柱位、冠层轮廓与断裂归属。天根树变为寄染木，晶叶、金橡和节日树变为凋败木。
// 漏出的那半个百分点取原岛土色。保留地表地形和菌床掩码，剥去孤立的一格鲜草顶。
const blooms: Readonly<Record<string,BlightSprite>>={
  grass:'rotten_grass', tall_grass:'rotten_fern', berry_bush:'rotten_bush', golden_oak_sapling:'rotten_bush',
  purple_flower:'growth_mycelium2', white_flower:'mycelium_growths_big', poppy:'growth_mycelium2', dandelion:'mycelium_growths_big',
};
function skin(name:string){
  const base=name.replace(/^(locked_|trapped_|boss_doorway_|treasure_doorway_)/,'').replace(/_slab$/,'');
  const tree=base.endsWith('_leaves');
  const trunk=base.endsWith('_log');
  const flora=blooms[base];
  const cloud=base.endsWith('_aercloud');
  const grass=base==='aether_grass_block';
  const exposed=grass||['holystone','aether_dirt','quicksoil','icestone','mossy_holystone'].includes(base)||base.endsWith('_ore');
  const aliases:Record<string,string>={
    aether_grass_block:'aether_dirt',pillar:'pillar_side',pillar_top:'pillar_carved',ambrosium_torch:'torch',
    skyroot_fence:'skyroot_log',chest:'oak_planks',treasure_chest:'angelic_stone',
    chest_mimic:'oak_planks',present:'oak_planks',water:'water_still',fire:'fire_0',air:'holystone',
  };
  const withered=base!=='skyroot_leaves'&&base!=='skyroot_log';
  const material=tree?(withered?'deadhead_leaves':'infested_leaves'):
    trunk?(withered?'parasitetrunk_deadhead_side':'infestedtrunk_side'):flora??aliases[base]??base;
  const side=face(material);
  const top=trunk?face(withered?'parasitetrunk_deadhead':'infestedtrunk'):base.startsWith('pillar')?face('pillar_top'):side;
  const below=top;
  const kind=grass?1:exposed?2:tree?3:cloud?4:flora?5:trunk?8:base.includes('light_')||base==='sentry_stone'||base==='glowstone'?6:base==='water'?7:0;
  if(Math.min(top,side,below)<0)throw Error('天境缺面材 '+name);
  return {side,top,below,kind,thin:name.endsWith('_slab')?.5:base==='snow'?.15:1};
}
export const faces=voxelNames.map(skin);

// 天境原包混用了索引色和 RGBA。保留原包字节，建图集时一次展开调色板（含树叶的透明度）。
function originalTile(uri:string){
  const source=decode(base64Bytes(uri.slice(uri.indexOf(',')+1)));
  const bytes=source.palette?convertIndexedToRgb(source):source.data;
  const cell=source.width,n=cell*source.height;
  if(bytes.length===n*4)return {w:cell,px:bytes};
  if(bytes.length!==n*3)throw Error('天境原件不是 RGB、索引色或 RGBA');
  const rgba=new Uint8Array(n*4);
  for(let i=0;i<n;i++){rgba.set(bytes.subarray(i*3,i*3+3),i*4);rgba[i*4+3]=255;}
  return {w:cell,px:rgba};
}
export function islandArt(){
  const bytes=new Uint8Array(tiles.length*16*16*4);
  const atlas=blockAtlas();
  for(const [layer,key] of tiles.entries()){
    const image=art[key]?originalTile(art[key]):null;
    const cell=image?.w??atlas.cell;
    const k=image?0:textureNames.indexOf('minecraft:block/'+key);
    const px=image?.px??atlas.original.image.data!;
    const width=image?.w??atlas.original.image.width;
    const ix=image?0:(k%atlas.cols)*cell, iy=image?0:Math.floor(k/atlas.cols)*cell;
    for(let row=0;row<16;row++)for(let col=0;col<16;col++){
      const src=4*((iy+Math.floor(row*cell/16))*width+ix+Math.floor(col*cell/16));
      const dst=(256*layer+16*row+col)*4;
      if(k<0)throw Error('天境缺失原版衬材 '+key);
      // 镂空处的隐藏彩色像素会漏入粗级平均色。只在运行时清空这些透明格，原图不动。
      if(key in blightArt&&px[src+3]===0)continue;
      for(let i=0;i<4;i++)bytes[dst+i]=px[src+i];
    }
  }
  const out=new T.DataArrayTexture(bytes,16,16,tiles.length);
  out.colorSpace=T.SRGBColorSpace;
  out.magFilter=T.NearestFilter;out.minFilter=T.LinearMipmapLinearFilter;
  out.generateMipmaps=true;
  out.wrapS=out.wrapT=T.RepeatWrapping;
  out.needsUpdate=true;
  return out;
}
