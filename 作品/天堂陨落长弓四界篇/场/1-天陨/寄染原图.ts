// 逃逸寄生体的寄染树、凋败木，孢子的腐朽植被和菌丝。四界的地形材质共用原图。
import infestedLeaves from 'asset:贴图/天陨/寄染植被/infested_leaves';
import infestedLeavesOpaque from 'asset:贴图/天陨/寄染植被/infested_leaves_opaque';
import deadheadLeaves from 'asset:贴图/天陨/寄染植被/deadhead_leaves';
import infestedtrunk from 'asset:贴图/天陨/寄染植被/infestedtrunk';
import infestedtrunkSide from 'asset:贴图/天陨/寄染植被/infestedtrunk_side';
import parasitetrunkDeadhead from 'asset:贴图/天陨/寄染植被/parasitetrunk_deadhead';
import parasitetrunkDeadheadSide from 'asset:贴图/天陨/寄染植被/parasitetrunk_deadhead_side';
import deadheadGrassTallBottom from 'asset:贴图/天陨/寄染植被/deadhead_grass_tall_bottom';
import deadheadGrassTallTop from 'asset:贴图/天陨/寄染植被/deadhead_grass_tall_top';
import deadheadGrassShort5 from 'asset:贴图/天陨/寄染植被/deadhead_grass_short5';
import infestedCactus from 'asset:贴图/天陨/寄染植被/infested_cactus';
import infestedCactusTop from 'asset:贴图/天陨/寄染植被/infested_cactus_top';
import infestedCactusBottom from 'asset:贴图/天陨/寄染植被/infested_cactus_bottom';
import rottenGrass from 'asset:贴图/天陨/寄染植被/rotten_grass';
import rottenFern from 'asset:贴图/天陨/寄染植被/rotten_fern';
import rottenBush from 'asset:贴图/天陨/寄染植被/rotten_bush';
import rottenWood from 'asset:贴图/天陨/寄染植被/rotten_wood';
import rottenWoodTop from 'asset:贴图/天陨/寄染植被/rotten_wood_top';
import growthMycelium2 from 'asset:贴图/天陨/寄染植被/growth_mycelium2';
import myceliumGrowthsBig from 'asset:贴图/天陨/寄染植被/mycelium_growths_big';
import rootedMycelium from 'asset:贴图/天陨/寄染植被/rooted_mycelium';

export const blightArt = {
  infested_leaves: infestedLeaves,
  infested_leaves_opaque: infestedLeavesOpaque,
  deadhead_leaves: deadheadLeaves,
  infestedtrunk: infestedtrunk,
  infestedtrunk_side: infestedtrunkSide,
  parasitetrunk_deadhead: parasitetrunkDeadhead,
  parasitetrunk_deadhead_side: parasitetrunkDeadheadSide,
  deadhead_grass_tall_bottom: deadheadGrassTallBottom,
  deadhead_grass_tall_top: deadheadGrassTallTop,
  deadhead_grass_short5: deadheadGrassShort5,
  infested_cactus: infestedCactus,
  infested_cactus_top: infestedCactusTop,
  infested_cactus_bottom: infestedCactusBottom,
  rotten_grass: rottenGrass,
  rotten_fern: rottenFern,
  rotten_bush: rottenBush,
  rotten_wood: rottenWood,
  rotten_wood_top: rottenWoodTop,
  growth_mycelium2: growthMycelium2,
  mycelium_growths_big: myceliumGrowthsBig,
  rooted_mycelium: rootedMycelium,
} as const;
export type BlightSprite = keyof typeof blightArt;
