// 《熔星坊》南入北作，西炉东架。格心为 (x,y+.5,z)，给室内漫游和验收保留同一条通道。
// 匠魂的机器直接占用方块格。楼梯高边按游戏的 facing，倒扣楼梯在檐下，窗台与材料架用半砖。
import type { MachineKind,MachinePlacement } from '@库/物品/匠魂工坊构件.tsx';
type Vec=[number,number,number];
type Cell={p:Vec;state:string};
type Fixture=Omit<MachinePlacement,'at'|'kind'>;
type Build={name:string;min:Vec;max:Vec;entry:Vec;inside:Vec};
const full=(x:number,y:number,z:number)=>x+32+(z+32)*64+(y+8)*4096;
const slab=(id:string,up=false)=>id+'_slab[type='+(up?'top':'bottom')+']';
const stair=(id:string,facing:string,up=false)=>id+'_stairs[facing='+facing+',half='+(up?'top':'bottom')+',shape=straight]';
const axis=(id:string,dir:string)=>id+'[axis='+dir+']';

export function workshop(){
  let name='';
  const cells=new Map<number,Cell>(),machines=new Map<number,MachinePlacement>();
  const occupied=(x:number,y:number,z:number)=>cells.has(full(x,y,z))||machines.has(full(x,y,z));
  const paths:{name:string;points:Vec[]}[]=[],rooms:Build[]=[];
  function title(text:string){name=text;}
  function set(x:number,y:number,z:number,state:string){
    if(machines.has(full(x,y,z)))throw Error('砌体挤占机器 '+[x,y,z]);
    cells.set(full(x,y,z),{p:[x,y,z],state:'minecraft:'+state});
  }
  function fill(a:number,b:number,c:number,d:number,e:number,f:number,state:string){
    for(let x=a;x<=d;x++)for(let y=b;y<=e;y++)for(let z=c;z<=f;z++)set(x,y,z,state);
  }
  function clear(a:number,b:number,c:number,d:number,e:number,f:number){
    for(let x=a;x<=d;x++)for(let y=b;y<=e;y++)for(let z=c;z<=f;z++)cells.delete(full(x,y,z));
  }
  function machine(x:number,y:number,z:number,kind:MachineKind,details:Fixture={}){
    if(occupied(x,y,z))throw Error('机器占用重复 '+[x,y,z]+' '+kind);
    machines.set(full(x,y,z),{kind,at:[x,y+.5,z],...details});
  }
  function inspectBuilding(min:Vec,max:Vec,entry:Vec,inside:Vec){rooms.push({name,min,max,entry,inside});}
  function inspectPath(key:string,points:Vec[]){paths.push({name:key,points});}

  title('熔星坊');
  // 底面深色石砖、墙柱深橡木、铜色木地板、焦黑炉体和透蓝采光井。贯穿的中脊下留净空。
  fill(-10,-1,-9,10,-1,7,'stone_bricks');
  fill(-8,-1,-7,8,-1,6,'spruce_planks');
  fill(-7,-1,-8,-1,-1,0,'polished_andesite');
  fill(-1,-1,-1,1,-1,1,'nether_bricks');
  set(0,-1,0,'chiseled_stone_bricks');
  for(const side of [-1,1]){
    for(const x of [1,7])fill(side*x,-1,-8,side*x,-1,6,axis('dark_oak_log','z'));
    for(const z of [-8,-3,2,6]){
      for(const x of [7,9]){
        const col=side*x;
        set(col,0,z,'chiseled_stone_bricks');
        fill(col,1,z,col,7,z,axis('dark_oak_log','y'));
        set(col,4,z,'nether_bricks');
      }
      set(side*6,5,z,stair('dark_oak',side>0?'east':'west',true));
      set(side*5,6,z,stair('dark_oak',side>0?'east':'west',true));
      fill(-7,7,z,7,7,z,axis('dark_oak_log','x'));
    }
    fill(side*9,7,-8,side*9,7,6,axis('dark_oak_log','z'));
    fill(side*10,0,-9,side*10,6,7,'stone_bricks');
    fill(side*10,7,-9,side*10,7,7,stair('stone_brick',side>0?'west':'east',true));
    // 三段窄高窗。在两侧保留木柱和完整勒脚，避免窗看起来悬在空中。
    for(const z of [-6,-1,4]){
      fill(side*10,2,z-1,side*10,5,z+1,'light_blue_stained_glass');
      fill(side*9,1,z-1,side*9,1,z+1,slab('stone_brick',true));
      fill(side*9,6,z-1,side*9,6,z+1,stair('dark_oak',side>0?'east':'west',true));
    }
  }
  for(const z of [-9,7]){
    fill(-9,0,z,9,6,z,'nether_bricks');
    for(const x of [-8,-1,2,8])fill(x,0,z,x,7,z,axis('dark_oak_log','y'));
    for(let y=7;y<=12;y++){
      const u=10-(y-7)*2;
      fill(-u,y,z,u,y,z,'dark_oak_planks');
    }
  }
  clear(-2,0,7,2,3,7);
  clear(-1,4,7,1,4,7);
  for(const x of [-2,2])set(x,3,7,stair('stone_brick',x>0?'east':'west',true));
  fill(-1,1,-9,1,6,-9,'light_blue_stained_glass');
  fill(0,7,-9,0,9,-9,'light_blue_stained_glass');
  fill(0,0,-8,1,0,-8,slab('stone_brick'));
  fill(-10,7,-10,10,7,-10,stair('dark_oak','south',true));
  fill(-10,7,8,10,7,8,stair('dark_oak','north',true));
  for(const sign of [-1,1]){
    for(let q=0;q<10;q++){
      const x=(10-q)*sign,y=8+Math.floor(q/2);
      const block=q%2===0?slab('nether_brick'):stair('stone_brick',sign>0?'west':'east');
      fill(x,y,-10,x,y,8,block);
      if(q>0&&q%2===0)fill(x,y-1,-10,x,y-1,8,slab('dark_oak',true));
    }
  }
  fill(0,12,-10,0,12,8,axis('dark_oak_log','z'));
  fill(0,13,-10,0,13,8,slab('stone_brick'));
  // 后墙西侧是三格内径的冶炼炉，燃料在左右储罐。两面各有独立的排液口和去处。
  clear(-5,-1,-8,-1,-1,-4);
  for(let x=-5;x<=-1;x++)for(let z=-8;z<=-4;z++){
    machine(x,-1,z,'brick');
    if(x!==-5&&x!==-1&&z!==-8&&z!==-4)continue;
    for(let y=0;y<4;y++){
      if(z===-4&&(x===-2||x===-4)&&y===1)machine(x,y,z,'drain');
      else if(z===-4&&x===-3&&y===1)machine(x,y,z,'controller');
      else if(z===-4&&x===-3&&y===2)machine(x,y,z,'window',{fill:.83,fluid:'iron'});
      else if(z===-4&&(x===-5||x===-1)&&y<3)machine(x,y,z,y===1?'gauge':'tank',{fill:.91,fluid:'iron'});
      else if(x===-1&&z===-6&&y===2)machine(x,y,z,'drain',{facing:'east'});
      else machine(x,y,z,y===3?'brickFancy':y===0?'brickSquare':x===-5?'brickSmall':'brick');
    }
  }
  for(let x=-5;x<=-1;x++)set(x,4,-4,stair('stone_brick','north',true));
  fill(-5,4,-8,-1,4,-5,'nether_bricks');
  fill(-4,5,-7,-2,10,-5,'nether_bricks');
  clear(-3,4,-6,-3,10,-6);
  for(const [x,kind] of [[-4,'castingBasin'],[-2,'castingTable']] as const){
    machine(x,1,-3,'faucet',{fill:1,into:kind});
    machine(x,0,-3,kind,{fill:x===-4?.78:.74});
  }
  machine(0,2,-6,'faucet',{facing:'east',fill:1,into:'channel'});
  machine(0,1,-6,'channelStart',{fill:1});
  machine(0,1,-5,'channel',{fill:1});
  machine(0,1,-4,'channelDown',{fill:1,into:'castingBasin'});
  machine(0,0,-4,'castingBasin',{fill:.76});
  fill(0,0,-6,0,0,-5,'nether_bricks');
  // 工具墙比后窗前移三格。材料架落在横枋上，夹层沿北侧留出绕行距离。
  fill(2,0,-5,7,5,-5,'dark_oak_planks');
  for(const x of [2,7]){
    fill(x,0,-5,x,6,-5,axis('dark_oak_log','y'));
    set(x,0,-4,'chiseled_stone_bricks');
    set(x,1,-4,'anvil[facing=north]');
  }
  for(let x=3;x<=6;x++){
    machine(x,0,-4,(['partbuilder','stenciltable','partchest','patternchest'] as const)[x-3]);
    for(const y of [1,2,3])machine(x,y,-4,'rack');
    set(x,4,-4,slab('dark_oak',true));
    set(x,5,-4,(['gold_block','iron_block','lapis_block','emerald_block'] as const)[x-3]);
  }
  fill(2,6,-5,7,6,-5,axis('dark_oak_log','x'));
  for(const side of [-1,1]){
    for(const z of [-1,0,3,4]){
      set(side*8,0,z,'bookshelf');
      set(side*8,1,z,slab('dark_oak',true));
      set(side*8,2,z,z<1?'iron_block':'gold_block');
      set(side*8,3,z,slab('dark_oak'));
    }
    for(const z of [-3,2,6]){
      set(side*5,5,z,axis('chain','y'));
      set(side*5,4,z,'lantern[hanging=true]');
    }
    for(const z of [-7,-2,3])set(side*7,-1,z,'glowstone');
  }
  machine(0,0,0,'toolforge');
  // 炉膛的烟道贯穿坡顶，檐口和窗框落在原有梁上。炉背的采光井留窄缝看见外面的星河。
  clear(-4,8,-7,-2,13,-5);
  for(const x of [-4,-3,-2])for(const z of [-7,-6,-5])if(x!==-3||z!==-6){
    fill(x,8,z,x,13,z,'nether_bricks');
    set(x,14,z,'chiseled_stone_bricks');
    set(x,15,z,slab('stone_brick'));
  }
  for(const x of [0,1]){
    fill(x,2,-8,x,6,-8,'iron_bars[east=true,north=false,south=false,west=true]');
    set(x,1,-8,slab('stone_brick'));
  }
  for(const x of [-6,1,6]){
    fill(x,3,-3,x,6,-3,axis('chain','y'));
    set(x,2,-3,'lantern[hanging=true]');
  }
  for(const side of [-1,1]){
    // 把外立面划成沉入墙内的窗、实体柱和门廊，入炉侧与工具侧分别留出转身处。
    fill(side*5,2,7,side*5,4,7,'light_blue_stained_glass');
    fill(side*6,2,7,side*6,4,7,'light_blue_stained_glass');
    for(const x of [3,7]){
      fill(x*side,0,8,x*side,5,8,axis('dark_oak_log','y'));
      set(x*side,0,8,'chiseled_stone_bricks');
      set(x*side,6,8,stair('stone_brick','north',true));
      fill(x*side,0,-9,x*side,4,-9,axis('dark_oak_log','y'));
    }
    for(const x of [4,5,6]){
      set(x*side,1,8,slab('stone_brick',true));
      set(x*side,5,8,stair('dark_oak','north',true));
    }
    fill(side*4,0,-1,side*4,0,0,'bookshelf');
    set(side*4,1,-1,'redstone_ore');
    set(side*4,1,0,side===1?'diamond_ore':'gold_ore');
    fill(side*4,2,-1,side*4,2,0,slab('dark_oak'));
  }
  for(let x=-2;x<=2;x++){
    set(x,5,8,stair('dark_oak','north',true));
    set(x,4,8,'dark_oak_planks');
  }
  for(const x of [-2,2])set(x,3,8,'lantern[hanging=true]');
  fill(-3,-1,8,3,-1,8,'stone_bricks');
  // 从入口走到台前，再从台的左右两侧去浇筑与部件制作，不穿过机器。
  inspectBuilding([-10,-1,-9],[10,13,7],[0,0,7],[0,0,1]);
  inspectPath('入口至主砧',[[0,0,7],[0,0,1]]);
  inspectPath('主砧至浇筑台',[[0,0,1],[-2,0,1],[-2,0,-2]]);
  inspectPath('主砧至部件制作台',[[0,0,1],[3,0,1],[3,0,-3]]);
  return {name,cells:[...cells.values()],machines:[...machines.values()],paths,rooms,occupied};
}
