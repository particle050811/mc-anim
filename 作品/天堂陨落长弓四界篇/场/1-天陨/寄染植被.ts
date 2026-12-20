// 从存档生成的网格保留原树种、大小、格位与材质层。仅在寄染列内改用模组的图层和镂空轮廓。
// 采样放在原地形的基础色阶段，绕开旧草叶染色和侧面覆层，同时保留引擎光照、雾、阴影与焦痕。
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import { textureNames } from '@engine/voxel/真实方块表.ts';
import { voxelMaterial } from '@engine/voxel/材质.ts';
import { blightArt, type BlightSprite } from './寄染原图.ts';
import type { PackedRealm, Realm } from './地形包.ts';

const sprites=Object.keys(blightArt) as BlightSprite[];
const indexOf=(key:BlightSprite)=>sprites.indexOf(key);

// 按原图的名字辨别种类，避免把发光地衣、发光菌、矿脉、生物或地牢的灯当作植物。
export function decaySprite(texture:string):BlightSprite|undefined {
  const match=/^(minecraft|quark|iceandfire):block\/([^/]+)$/.exec(texture);
  if(!match)return;
  const key=match[2].replace(/^stripped_/,'');
  if(key.endsWith('_leaves'))return /birch|azalea|blossom|cherry/.test(key)?'deadhead_leaves':'infested_leaves';
  if(/^(?:acacia|birch|spruce|mangrove|jungle|oak|dark_oak|cherry|azalea|blossom)_log(?:_top)?$/.test(key)){
    const top=key.endsWith('_top');
    if(/birch|cherry|azalea|blossom/.test(key))return top?'parasitetrunk_deadhead':'parasitetrunk_deadhead_side';
    if(/spruce|dark_oak/.test(key))return top?'rotten_wood_top':'rotten_wood';
    return top?'infestedtrunk':'infestedtrunk_side';
  }
  if(/^(?:grass_block_.+|moss_block|mossy_cobblestone|crimson_nylium.*|warped_nylium.*|crimson_wart_block|nether_wart_block|warped_wart_block)$/.test(key))return 'rooted_mycelium';
  if(key==='grass'||key==='seagrass'||key==='nether_sprouts')return 'rotten_grass';
  if(/^(?:tall_(?:sea)?grass|large_fern|peony|lilac|rose_bush|sunflower)_(?:bottom|top)$/.test(key))return key.endsWith('_top')?'deadhead_grass_tall_top':'deadhead_grass_tall_bottom';
  if(/^(?:fern|vine|cut_vine|kelp(?:_plant)?|lily_pad|sugar_cane|hanging_roots|bamboo_(?:stalk|singleleaf|stage0)|(?:big|small)_dripleaf.*|(?:twisting|weeping)_vines.*)$/.test(key))return 'rotten_fern';
  if(/^(?:.+_sapling|sweet_berry_bush_stage\d|dead_bush|mangrove_propagule|(?:flowering_)?azalea_(?:top|side|plant))$/.test(key))return 'rotten_bush';
  if(/^(?:poppy|dandelion|allium|azure_bluet|blue_orchid|cornflower|oxeye_daisy|lily_of_the_valley|.+_tulip|.+_lily|pink_petals.*|sunflower_(?:back|front)|(?:red|brown)_mushroom)$/.test(key))return 'growth_mycelium2';
  if(/^(?:warped|crimson)_(?:roots|fungus)$/.test(key))return 'mycelium_growths_big';
  if(/^(?:(?:warped|crimson)_stem|(?:muddy_)?mangrove_roots)(?:_side|_top)?$/.test(key))return key.endsWith('_top')?'rotten_wood_top':'rotten_wood';
  if(key==='cactus_side')return 'infested_cactus';
  if(key==='cactus_top')return 'infested_cactus_top';
  if(key==='cactus_bottom')return 'infested_cactus_bottom';
  if(key==='chorus_plant'||key==='chorus_twist')return 'infestedtrunk_side';
  if(key==='chorus_flower')return 'infestedtrunk';
  if(/^chorus_weed\d$/.test(key))return 'deadhead_grass_short5';
}

// 16×16×N 的数组纹理尾部复用 alpha 存原图层号 → 寄染图层号，0 代表原样。
// 这样每种受影响的材质只占一个纹理单元。取表用 texelFetch，不受缩小、sRGB 或插值影响。
function makePlantAtlas(){
  const layers=sprites.length+Math.ceil(textureNames.length/256);
  const bytes=new Uint8Array(layers*1024);
  for(const [i,key] of sprites.entries()){
    const {w,h,px}=png(blightArt[key]);
    if(w!==16||h!==16)throw Error('寄染贴图尺寸变化 '+key);
    bytes.set(px,i*1024);
    for(let p=0;p<1024;p+=4)if(!px[p+3])bytes.fill(0,i*1024+p,i*1024+p+4);
  }
  for(const [id,name] of textureNames.entries()){
    const tile=decaySprite(name);
    if(tile)bytes[sprites.length*1024+id*4+3]=indexOf(tile)+1;
  }
  const result=new T.DataArrayTexture(bytes,16,16,layers);
  result.colorSpace=T.SRGBColorSpace;
  result.minFilter=T.LinearMipmapLinearFilter;
  result.magFilter=T.NearestFilter;
  result.wrapS=result.wrapT=T.RepeatWrapping;
  result.generateMipmaps=true;
  result.needsUpdate=true;
  return result;
}

const extent={
  // 中心与半径从十一处真实落点读取。菌床整列发病，树根越过断缘的余幅随地块变化。
  earth:'spread < 1.08+.19*colonyValue(bed*.028)+.095*colonyValue((bed+43.)*.083)',
  nether:'falloff>.05 && spread<1.',
  end:'landInfection(bed)>.01',
} as const;

function plantSample(realm:PackedRealm,solidLeaves:boolean,cutout:boolean){
  return /* glsl */ `
    int originalTile=int(layer+.5);
    int choice=int(255.*texelFetch(blightTiles,ivec3(originalTile&15,(originalTile>>4)&15,
      ${sprites.length}+(originalTile>>8)),0).a+.5)-1;
    if(choice>=0 && (${extent[realm]})){
      bool canopy=choice==${indexOf('infested_leaves')}||choice==${indexOf('deadhead_leaves')};
      bool ground=choice==${indexOf('rooted_mycelium')};
      ${solidLeaves?`if(choice==${indexOf('infested_leaves')})choice=${indexOf('infested_leaves_opaque')};`:''}
      vec3 coords=vec3(f,float(choice));
      vec4 samplePlant=textureLod(blightTiles,coords,min(lod,4.));
      ${cutout?`if(samplePlant.a<mix(.47,canopy?.32:.5,farK))discard;`:''}
      vec3 stem=samplePlant.rgb/max(samplePlant.a,.27);
      ${solidLeaves?`if(samplePlant.a<.2)stem=textureLod(blightTiles,coords,4.).rgb;`:''}
      // 镂空树叶与远处的实心树叶使用同一光照。较大的冠斑持有同一片暗色菌脉，远望仍有明暗层次。
      float bedTone=colonyValue((bed+17.)*.052);
      stem*=mix(vec3(.64,.44,.53),vec3(1.17,.83,.84),bedTone);
      diffuseColor.rgb*=stem;
      blightPlant=ground?0.:1.;
      specMask=.55;
    }else{`;
}

export function plantCover(realm:Realm){
  if(realm==='sky')throw Error('天境使用独立盒体图集，植被在天境方块里映射');
  const atlas=makePlantAtlas();
  const blocks=voxelMaterial('实心'),leaves=voxelMaterial('实心树叶');
  const sprigs=voxelMaterial('花草'),open=voxelMaterial('镂空');
  const attach=(sh:T.WebGLProgramParametersWithUniforms,base:T.Material)=>{
    sh.fragmentShader='float blightPlant=0.;\n'+sh.fragmentShader;
    if(base!==blocks&&base!==leaves&&base!==sprigs&&base!==open)return;
    // 区段偏移、随机模型与原生动画已在引擎着色器中展开。只接管原贴图的读取和染色。
    const start='vec2 auv = atlasUv(layer, f);',end='diffuseColor.a *= t.a;';
    const src=sh.fragmentShader;
    if(!src.includes(start)||!src.includes(end))throw Error('体素地形的材质入口变化，需核对寄染植被');
    sh.uniforms.blightTiles={value:atlas};
    sh.fragmentShader='uniform highp sampler2DArray blightTiles;\n'+src
      .replace(start,start+plantSample(realm,base===leaves,base===sprigs||base===open))
      .replace(end,end+'\n    }');
  };
  return {attach,dispose:()=>atlas.dispose()};
}
