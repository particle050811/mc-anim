// 匠魂 2.13.0.183 的 GuiButtonsToolStation 与 GuiSideButtons。按收获、近战、远程的登记顺序逐行排。
// 金属台保留匠魂的工具顺序，另接十件原色工具。末行第三格仍是本片的长弓，使用成弓相同的动图帧。
import { png, type Png } from '@engine/model/贴图.ts';
import { bowAt } from '../../场/1-天陨/无尽动图.ts';
import { drawModLayers, modTools } from './模组工具.ts';
import station from 'asset:贴图/天陨/装配台';
import icons from 'asset:贴图/天陨/工具选样/icons';
import pickaxeHandle from 'asset:贴图/天陨/工具选样/pickaxe_handle';
import pickaxeHead from 'asset:贴图/天陨/工具选样/pickaxe_head';
import pickaxeBinding from 'asset:贴图/天陨/工具选样/pickaxe_binding';
import shovelHandle from 'asset:贴图/天陨/工具选样/shovel_handle';
import shovelHead from 'asset:贴图/天陨/工具选样/shovel_head';
import shovelBinding from 'asset:贴图/天陨/工具选样/shovel_binding';
import hatchetHead from 'asset:贴图/天陨/工具选样/hatchet_head';
import hatchetBinding from 'asset:贴图/天陨/工具选样/hatchet_binding';
import mattockHandle from 'asset:贴图/天陨/工具选样/mattock_handle';
import mattockHead from 'asset:贴图/天陨/工具选样/mattock_head';
import mattockBack from 'asset:贴图/天陨/工具选样/mattock_back';
import kamaHead from 'asset:贴图/天陨/工具选样/kama_head';
import kamaBinding from 'asset:贴图/天陨/工具选样/kama_binding';
import hammerHandle from 'asset:贴图/天陨/工具选样/hammer_handle';
import hammerHead from 'asset:贴图/天陨/工具选样/hammer_head';
import hammerBack from 'asset:贴图/天陨/工具选样/hammer_back';
import hammerFront from 'asset:贴图/天陨/工具选样/hammer_front';
import excavatorHandle from 'asset:贴图/天陨/工具选样/excavator_handle';
import excavatorHead from 'asset:贴图/天陨/工具选样/excavator_head';
import excavatorBinding from 'asset:贴图/天陨/工具选样/excavator_binding';
import excavatorGrip from 'asset:贴图/天陨/工具选样/excavator_grip';
import lumberaxeHandle from 'asset:贴图/天陨/工具选样/lumberaxe_handle';
import lumberaxeHead from 'asset:贴图/天陨/工具选样/lumberaxe_head';
import lumberaxeShield from 'asset:贴图/天陨/工具选样/lumberaxe_shield';
import lumberaxeBinding from 'asset:贴图/天陨/工具选样/lumberaxe_binding';
import scytheHandle from 'asset:贴图/天陨/工具选样/scythe_handle';
import scytheHead from 'asset:贴图/天陨/工具选样/scythe_head';
import scytheBinding from 'asset:贴图/天陨/工具选样/scythe_binding';
import scytheAccessory from 'asset:贴图/天陨/工具选样/scythe_accessory';
import broadswordHandle from 'asset:贴图/天陨/工具选样/broadsword_handle';
import broadswordBlade from 'asset:贴图/天陨/工具选样/broadsword_blade';
import broadswordGuard from 'asset:贴图/天陨/工具选样/broadsword_guard';
import longswordBlade from 'asset:贴图/天陨/工具选样/longsword_blade';
import longswordGuard from 'asset:贴图/天陨/工具选样/longsword_guard';
import rapierBlade from 'asset:贴图/天陨/工具选样/rapier_blade';
import rapierGuard from 'asset:贴图/天陨/工具选样/rapier_guard';
import frypanHead from 'asset:贴图/天陨/工具选样/frypan_head';
import battlesignHandle from 'asset:贴图/天陨/工具选样/battlesign_handle';
import battlesignHead from 'asset:贴图/天陨/工具选样/battlesign_head';
import cleaverHead from 'asset:贴图/天陨/工具选样/cleaver_head';
import cleaverShield from 'asset:贴图/天陨/工具选样/cleaver_shield';
import cleaverGuard from 'asset:贴图/天陨/工具选样/cleaver_guard';
import shortbowLimbTop from 'asset:贴图/天陨/工具选样/shortbow_limb_top';
import shortbowLimbBottom from 'asset:贴图/天陨/弓臂底图';
import shortbowBowstring from 'asset:贴图/天陨/工具选样/shortbow_bowstring';
import longbowLimbTop from 'asset:贴图/天陨/工具选样/longbow_limb_top';
import longbowLimbBottom from 'asset:贴图/天陨/工具选样/longbow_limb_bottom';
import longbowGrip from 'asset:贴图/天陨/工具选样/longbow_grip';
import longbowBowstring from 'asset:贴图/天陨/工具选样/longbow_bowstring';
import arrowShaft from 'asset:贴图/天陨/工具选样/arrow_shaft';
import arrowHead from 'asset:贴图/天陨/工具选样/arrow_head';
import arrowFletching from 'asset:贴图/天陨/工具选样/arrow_fletching';
import crossbowBody from 'asset:贴图/天陨/工具选样/crossbow_body';
import crossbowLimb from 'asset:贴图/天陨/工具选样/crossbow_limb';
import crossbowBinding from 'asset:贴图/天陨/工具选样/crossbow_binding';
import crossbowBowstring from 'asset:贴图/天陨/工具选样/crossbow_bowstring';
import boltShaft from 'asset:贴图/天陨/工具选样/bolt_shaft';
import boltHead from 'asset:贴图/天陨/工具选样/bolt_head';
import boltFletching from 'asset:贴图/天陨/工具选样/bolt_fletching';
import shurikenShuriken from 'asset:贴图/天陨/工具选样/shuriken_shuriken';
import shurikenShuriken2 from 'asset:贴图/天陨/工具选样/shuriken_shuriken2';
import shurikenShuriken3 from 'asset:贴图/天陨/工具选样/shuriken_shuriken3';
import shurikenShuriken4 from 'asset:贴图/天陨/工具选样/shuriken_shuriken4';

const tools = [
  { key: 'pickaxe', name: '镐', forgeOnly: false, layers: [pickaxeHandle, pickaxeHead, pickaxeBinding] },
  { key: 'shovel', name: '铲', forgeOnly: false, layers: [shovelHandle, shovelHead, shovelBinding] },
  { key: 'hatchet', name: '手斧', forgeOnly: false, layers: [pickaxeHandle, hatchetHead, hatchetBinding] },
  { key: 'mattock', name: '鹤嘴锄', forgeOnly: false, layers: [mattockHandle, mattockHead, mattockBack] },
  { key: 'kama', name: '园艺镰', forgeOnly: false, layers: [pickaxeHandle, kamaHead, kamaBinding] },
  { key: 'hammer', name: '锤', forgeOnly: true, layers: [hammerHandle, hammerHead, hammerBack, hammerFront] },
  { key: 'excavator', name: '开掘铲', forgeOnly: true, layers: [excavatorHandle, excavatorHead, excavatorBinding, excavatorGrip] },
  { key: 'lumberaxe', name: '伐木斧', forgeOnly: true, layers: [lumberaxeHandle, lumberaxeHead, lumberaxeShield, lumberaxeBinding] },
  { key: 'scythe', name: '镰刀', forgeOnly: true, layers: [scytheHandle, scytheHead, scytheBinding, scytheAccessory] },
  { key: 'broadsword', name: '大剑', forgeOnly: false, layers: [broadswordHandle, broadswordBlade, broadswordGuard] },
  { key: 'longsword', name: '长剑', forgeOnly: false, layers: [broadswordHandle, longswordBlade, longswordGuard] },
  { key: 'rapier', name: '西洋剑', forgeOnly: false, layers: [broadswordHandle, rapierBlade, rapierGuard] },
  { key: 'frypan', name: '煎锅', forgeOnly: false, layers: [broadswordHandle, frypanHead] },
  { key: 'battlesign', name: '战斗牌子', forgeOnly: false, layers: [battlesignHandle, battlesignHead] },
  { key: 'cleaver', name: '劈刀', forgeOnly: true, layers: [broadswordHandle, cleaverHead, cleaverShield, cleaverGuard] },
  { key: 'shortbow', name: '短弓', forgeOnly: false, layers: [shortbowLimbTop, shortbowLimbBottom, shortbowBowstring] },
  { key: 'longbow', name: '长弓', forgeOnly: true, layers: [longbowLimbTop, longbowLimbBottom, longbowGrip, longbowBowstring] },
  { key: 'arrow', name: '箭矢', forgeOnly: false, layers: [arrowShaft, arrowHead, arrowFletching] },
  { key: 'crossbow', name: '十字弓', forgeOnly: true, layers: [crossbowBody, crossbowLimb, crossbowBinding, crossbowBowstring] },
  { key: 'bolt', name: '弩箭', forgeOnly: true, layers: [boltShaft, boltHead, boltFletching] },
  { key: 'shuriken', name: '回旋镖', forgeOnly: true, layers: [shurikenShuriken, shurikenShuriken2, shurikenShuriken3, shurikenShuriken4] },
] as const;

export type ToolPanel = 'station' | 'forge';
export type ToolKey = 'repair' | 'heaven' | typeof tools[number]['key'] | typeof modTools[number]['key'];
type Button = { key: ToolKey; name: string; layers: readonly string[]; animation?: typeof modTools[number]['animation'] };
type Options = {
  kind: ToolPanel;
  x: number;
  y: number;
  sec: number;
  surface: (texture: Png) => CanvasImageSource;
  selected?: ToolKey;
  hover?: ToolKey;
  beam?: boolean;
};

const columns = 5;
const pitch = 22;
const edge = 18;
const width = pitch * (columns - 1) + edge;
const repair: Button = { key: 'repair', name: '修复&强化', layers: [] };
const heaven: Button = { key: 'heaven', name: '天堂陨落长弓', layers: [] };

function layout(kind: ToolPanel) {
  const choices: readonly Button[] = [
    repair, ...tools.filter(t => kind==='forge' || !t.forgeOnly),
    ...(kind==='forge' ? modTools : []), heaven,
  ];
  const buttons = choices.map((item,i) => ({...item, x: i%columns*pitch, y: Math.floor(i/columns)*pitch}));
  const last = buttons[buttons.length-1];
  return { width, height: last.y+edge, buttons, last };
}

export const toolSelections = { station: layout('station'), forge: layout('forge') };

// ClientProxy.initRenderMaterials 的四种顶点色。BowCore 调换中间两层，最后的弦单独用白色。
const palette = [0x684e1e,0xc1c1c1,0x2376dd,0x7146b0];
const bowPalette = [palette[0],palette[2],palette[1]];
const tints = new WeakMap<Png,Map<number,Png>>();
function tinted(url: string, colour: number): Png {
  const base = png(url);
  if (colour===0xffffff) return base;
  let saved = tints.get(base);
  if (!saved) {
    saved = new Map();
    tints.set(base,saved);
  }
  const cached = saved.get(colour);
  if (cached) return cached;
  const px = base.px.slice();
  for (let p=0;p<px.length;p+=4) {
    if (!px[p+3]) continue;
    px[p] = Math.round(px[p]*(colour>>16 & 255)/255);
    px[p+1] = Math.round(px[p+1]*(colour>>8 & 255)/255);
    px[p+2] = Math.round(px[p+2]*(colour & 255)/255);
  }
  const image = { w: base.w, h: base.h, px };
  saved.set(colour,image);
  return image;
}

// x、y 是第一颗按钮左上角。横梁向左右各伸出 2 像素、向上伸出 9 像素，传 (2,9) 可贴齐画布。
export function drawToolSelection(ctx: CanvasRenderingContext2D, {
  kind, x, y, sec, surface, selected='heaven', hover, beam=true,
}: Options) {
  const { buttons } = toolSelections[kind];
  const atlas = surface(png(icons));
  const body = surface(png(station));
  const metal = kind==='forge';
  const buttonV = metal ? 198 : 180;
  const decorationU = metal ? 36 : 18;
  const beamV = metal ? 187 : 180;
  ctx.save();
  ctx.translate(x,y);
  ctx.imageSmoothingEnabled = false;
  if (beam) {
    ctx.drawImage(body,0,beamV,2,7,-2,-9,2,7);
    ctx.drawImage(body,2,beamV,129,7,0,-9,width,7);
    ctx.drawImage(body,131,beamV,2,7,width,-9,2,7);
  }
  for (const [i,item] of buttons.entries()) {
    ctx.save();
    ctx.translate(item.x,item.y);
    if (beam || i>=columns) ctx.drawImage(body,decorationU,176,18,2,0,-2,18,2);
    if (i+columns<buttons.length) ctx.drawImage(body,decorationU,174,18,2,0,18,18,2);
    const buttonU = item.key===selected ? 144 : item.key===hover ? 216 : 180;
    ctx.drawImage(atlas,buttonU,buttonV,edge,edge,0,0,edge,edge);
    if (item.key==='repair') {
      ctx.drawImage(atlas,54,0,18,18,0,0,18,18);
    } else if (item.key==='heaven') {
      ctx.drawImage(surface(bowAt(sec)),1,1,16,16);
    } else if (item.animation) {
      drawModLayers(ctx, surface, item.layers, item.animation, sec);
    } else {
      // rapier.tcon.json 的 GUI 绕 Z 轴转 90°。画布的 Y 轴向下。
      if (item.key==='rapier') ctx.transform(0,-1,1,0,0,18);
      const bow = item.key==='shortbow' || item.key==='longbow' || item.key==='crossbow';
      for (const [layer,url] of item.layers.entries()) {
        const colour = bow ? (layer===item.layers.length-1 ? 0xffffff : bowPalette[layer]) : palette[layer];
        ctx.drawImage(surface(tinted(url,colour)),1,1,16,16);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
