// 2D 那一镜用到的贴图：取材配方「催化剂配料」「催化剂产线」取出来的物品和方块，加上下单界面本来就有的无尽催化剂、无尽锭。键是游戏里的英文注册名，方块物品（斜着看的小方块）的键带 _cube，染过色的奇点是 singularity_<材料>。
import { png } from '@engine/model/贴图.ts';
import { hex } from './笔.ts';
import { buildAtlas, type Atlas } from './图集.ts';
import { ores } from './版式.ts';
import infinityCatalystPng from 'asset:贴图/物品/无尽/infinity_catalyst';
import infinityIngotPng from 'asset:贴图/物品/无尽/infinity_ingot';
import amethystEssencePng from 'asset:贴图/物品/催化剂配料/amethyst_essence';
import amethystSeedsPng from 'asset:贴图/物品/催化剂配料/amethyst_seeds';
import amethystShardPng from 'asset:贴图/物品/催化剂配料/amethyst_shard';
import applePng from 'asset:贴图/物品/催化剂配料/apple';
import bambooPng from 'asset:贴图/物品/催化剂配料/bamboo';
import beefPng from 'asset:贴图/物品/催化剂配料/beef';
import beetrootPng from 'asset:贴图/物品/催化剂配料/beetroot';
import brownMushroomPng from 'asset:贴图/物品/催化剂配料/brown_mushroom';
import carrotPng from 'asset:贴图/物品/催化剂配料/carrot';
import chickenPng from 'asset:贴图/物品/催化剂配料/chicken';
import chorusFruitPng from 'asset:贴图/物品/催化剂配料/chorus_fruit';
import cocoaBeansPng from 'asset:贴图/物品/催化剂配料/cocoa_beans';
import codPng from 'asset:贴图/物品/催化剂配料/cod';
import copperEssencePng from 'asset:贴图/物品/催化剂配料/copper_essence';
import copperIngotPng from 'asset:贴图/物品/催化剂配料/copper_ingot';
import copperSeedsPng from 'asset:贴图/物品/催化剂配料/copper_seeds';
import cosmicMeatballsPng from 'asset:贴图/物品/催化剂配料/cosmic_meatballs';
import crimsonFungusPng from 'asset:贴图/物品/催化剂配料/crimson_fungus';
import crystalMatrixIngotPng from 'asset:贴图/物品/催化剂配料/crystal_matrix_ingot';
import diamondPng from 'asset:贴图/物品/催化剂配料/diamond';
import diamondEssencePng from 'asset:贴图/物品/催化剂配料/diamond_essence';
import diamondLatticePng from 'asset:贴图/物品/催化剂配料/diamond_lattice';
import diamondSeedsPng from 'asset:贴图/物品/催化剂配料/diamond_seeds';
import eggPng from 'asset:贴图/物品/催化剂配料/egg';
import emeraldPng from 'asset:贴图/物品/催化剂配料/emerald';
import emeraldEssencePng from 'asset:贴图/物品/催化剂配料/emerald_essence';
import emeraldSeedsPng from 'asset:贴图/物品/催化剂配料/emerald_seeds';
import enderPearlPng from 'asset:贴图/物品/催化剂配料/ender_pearl';
import endestPearlPng from 'asset:贴图/物品/催化剂配料/endest_pearl';
import eternalSingularityPng from 'asset:贴图/物品/催化剂配料/eternal_singularity';
import eternalSingularity2Png from 'asset:贴图/物品/催化剂配料/eternal_singularity2';
import glisteringMelonSlicePng from 'asset:贴图/物品/催化剂配料/glistering_melon_slice';
import goldEssencePng from 'asset:贴图/物品/催化剂配料/gold_essence';
import goldIngotPng from 'asset:贴图/物品/催化剂配料/gold_ingot';
import goldSeedsPng from 'asset:贴图/物品/催化剂配料/gold_seeds';
import goldenApplePng from 'asset:贴图/物品/催化剂配料/golden_apple';
import goldenCarrotPng from 'asset:贴图/物品/催化剂配料/golden_carrot';
import honeyBottlePng from 'asset:贴图/物品/催化剂配料/honey_bottle';
import ironEssencePng from 'asset:贴图/物品/催化剂配料/iron_essence';
import ironIngotPng from 'asset:贴图/物品/催化剂配料/iron_ingot';
import ironSeedsPng from 'asset:贴图/物品/催化剂配料/iron_seeds';
import kelpPng from 'asset:贴图/物品/催化剂配料/kelp';
import lapisLazuliPng from 'asset:贴图/物品/催化剂配料/lapis_lazuli';
import lapisLazuliEssencePng from 'asset:贴图/物品/催化剂配料/lapis_lazuli_essence';
import lapisLazuliSeedsPng from 'asset:贴图/物品/催化剂配料/lapis_lazuli_seeds';
import melonSlicePng from 'asset:贴图/物品/催化剂配料/melon_slice';
import musicDiscMellohiPng from 'asset:贴图/物品/催化剂配料/music_disc_mellohi';
import muttonPng from 'asset:贴图/物品/催化剂配料/mutton';
import netherStarPng from 'asset:贴图/物品/催化剂配料/nether_star';
import netherWartPng from 'asset:贴图/物品/催化剂配料/nether_wart';
import netheriteScrapPng from 'asset:贴图/物品/催化剂配料/netherite_scrap';
import neutronIngotPng from 'asset:贴图/物品/催化剂配料/neutron_ingot';
import neutronNuggetPng from 'asset:贴图/物品/催化剂配料/neutron_nugget';
import neutronPilePng from 'asset:贴图/物品/催化剂配料/neutron_pile';
import pitcherPodPng from 'asset:贴图/物品/催化剂配料/pitcher_pod';
import poisonousPotatoPng from 'asset:贴图/物品/催化剂配料/poisonous_potato';
import porkchopPng from 'asset:贴图/物品/催化剂配料/porkchop';
import potatoPng from 'asset:贴图/物品/催化剂配料/potato';
import pufferfishPng from 'asset:贴图/物品/催化剂配料/pufferfish';
import rabbitPng from 'asset:贴图/物品/催化剂配料/rabbit';
import recordFragmentPng from 'asset:贴图/物品/催化剂配料/record_fragment';
import redMushroomPng from 'asset:贴图/物品/催化剂配料/red_mushroom';
import redstonePng from 'asset:贴图/物品/催化剂配料/redstone';
import redstoneEssencePng from 'asset:贴图/物品/催化剂配料/redstone_essence';
import redstoneSeedsPng from 'asset:贴图/物品/催化剂配料/redstone_seeds';
import rottenFleshPng from 'asset:贴图/物品/催化剂配料/rotten_flesh';
import salmonPng from 'asset:贴图/物品/催化剂配料/salmon';
import seaPicklePng from 'asset:贴图/物品/催化剂配料/sea_pickle';
import singularityPng from 'asset:贴图/物品/催化剂配料/singularity';
import singularityOverlayPng from 'asset:贴图/物品/催化剂配料/singularity_overlay';
import spiderEyePng from 'asset:贴图/物品/催化剂配料/spider_eye';
import stewOverlayPng from 'asset:贴图/物品/催化剂配料/stew_overlay';
import sugarCanePng from 'asset:贴图/物品/催化剂配料/sugar_cane';
import sweetBerriesPng from 'asset:贴图/物品/催化剂配料/sweet_berries';
import tropicalFishPng from 'asset:贴图/物品/催化剂配料/tropical_fish';
import ultimateStewPng from 'asset:贴图/物品/催化剂配料/ultimate_stew';
import warpedFungusPng from 'asset:贴图/物品/催化剂配料/warped_fungus';
import wheatPng from 'asset:贴图/物品/催化剂配料/wheat';
import amethystFlowerPng from 'asset:贴图/方块/催化剂产线/amethyst_flower';
import bedrockPng from 'asset:贴图/方块/催化剂产线/bedrock';
import beetrootsStage3Png from 'asset:贴图/方块/催化剂产线/beetroots_stage3';
import cactusSidePng from 'asset:贴图/方块/催化剂产线/cactus_side';
import cactusTopPng from 'asset:贴图/方块/催化剂产线/cactus_top';
import carrotsStage3Png from 'asset:贴图/方块/催化剂产线/carrots_stage3';
import collectorFrontPng from 'asset:贴图/方块/催化剂产线/collector_front';
import copperFlowerPng from 'asset:贴图/方块/催化剂产线/copper_flower';
import crystalMatrixPng from 'asset:贴图/方块/催化剂产线/crystal_matrix';
import diamondFlowerPng from 'asset:贴图/方块/催化剂产线/diamond_flower';
import dirtPng from 'asset:贴图/方块/催化剂产线/dirt';
import emeraldFlowerPng from 'asset:贴图/方块/催化剂产线/emerald_flower';
import endStonePng from 'asset:贴图/方块/催化剂产线/end_stone';
import farmlandMoistPng from 'asset:贴图/方块/催化剂产线/farmland_moist';
import goldFlowerPng from 'asset:贴图/方块/催化剂产线/gold_flower';
import hayBlockSidePng from 'asset:贴图/方块/催化剂产线/hay_block_side';
import insolatorPng from 'asset:贴图/方块/催化剂产线/insolator';
import ironFlowerPng from 'asset:贴图/方块/催化剂产线/iron_flower';
import lapisBlockPng from 'asset:贴图/方块/催化剂产线/lapis_block';
import lapisLazuliFlowerPng from 'asset:贴图/方块/催化剂产线/lapis_lazuli_flower';
import magmaPng from 'asset:贴图/方块/催化剂产线/magma';
import mysticalResourceCrop0Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_0';
import mysticalResourceCrop1Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_1';
import mysticalResourceCrop2Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_2';
import mysticalResourceCrop3Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_3';
import mysticalResourceCrop4Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_4';
import mysticalResourceCrop5Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_5';
import mysticalResourceCrop6Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_6';
import mysticalResourceCrop7Png from 'asset:贴图/方块/催化剂产线/mystical_resource_crop_7';
import netherWartBlockPng from 'asset:贴图/方块/催化剂产线/nether_wart_block';
import noteBlockPng from 'asset:贴图/方块/催化剂产线/note_block';
import potatoesStage3Png from 'asset:贴图/方块/催化剂产线/potatoes_stage3';
import pumpkinSidePng from 'asset:贴图/方块/催化剂产线/pumpkin_side';
import pumpkinTopPng from 'asset:贴图/方块/催化剂产线/pumpkin_top';
import redstoneFlowerPng from 'asset:贴图/方块/催化剂产线/redstone_flower';
import transporterPng from 'asset:贴图/方块/催化剂产线/transporter';
import transporterVerticalPng from 'asset:贴图/方块/催化剂产线/transporter_vertical';
import wheatStage7Png from 'asset:贴图/方块/催化剂产线/wheat_stage7';

const files: Record<string, string> = {
  infinity_catalyst: infinityCatalystPng, infinity_ingot: infinityIngotPng,
  amethyst_essence: amethystEssencePng, amethyst_seeds: amethystSeedsPng, amethyst_shard: amethystShardPng, apple: applePng, bamboo: bambooPng, beef: beefPng, beetroot: beetrootPng,
  brown_mushroom: brownMushroomPng, carrot: carrotPng, chicken: chickenPng, chorus_fruit: chorusFruitPng, cocoa_beans: cocoaBeansPng, cod: codPng, copper_essence: copperEssencePng,
  copper_ingot: copperIngotPng, copper_seeds: copperSeedsPng, cosmic_meatballs: cosmicMeatballsPng, crimson_fungus: crimsonFungusPng, crystal_matrix_ingot: crystalMatrixIngotPng, diamond: diamondPng,
  diamond_essence: diamondEssencePng, diamond_lattice: diamondLatticePng, diamond_seeds: diamondSeedsPng, egg: eggPng, emerald: emeraldPng, emerald_essence: emeraldEssencePng,
  emerald_seeds: emeraldSeedsPng, ender_pearl: enderPearlPng, endest_pearl: endestPearlPng, eternal_singularity: eternalSingularityPng, eternal_singularity2: eternalSingularity2Png,
  glistering_melon_slice: glisteringMelonSlicePng, gold_essence: goldEssencePng, gold_ingot: goldIngotPng, gold_seeds: goldSeedsPng, golden_apple: goldenApplePng, golden_carrot: goldenCarrotPng,
  honey_bottle: honeyBottlePng, iron_essence: ironEssencePng, iron_ingot: ironIngotPng, iron_seeds: ironSeedsPng, kelp: kelpPng, lapis_lazuli: lapisLazuliPng,
  lapis_lazuli_essence: lapisLazuliEssencePng, lapis_lazuli_seeds: lapisLazuliSeedsPng, melon_slice: melonSlicePng, music_disc_mellohi: musicDiscMellohiPng, mutton: muttonPng,
  nether_star: netherStarPng, nether_wart: netherWartPng, netherite_scrap: netheriteScrapPng, neutron_ingot: neutronIngotPng, neutron_nugget: neutronNuggetPng, neutron_pile: neutronPilePng,
  pitcher_pod: pitcherPodPng, poisonous_potato: poisonousPotatoPng, porkchop: porkchopPng, potato: potatoPng, pufferfish: pufferfishPng, rabbit: rabbitPng, record_fragment: recordFragmentPng,
  red_mushroom: redMushroomPng, redstone: redstonePng, redstone_essence: redstoneEssencePng, redstone_seeds: redstoneSeedsPng, rotten_flesh: rottenFleshPng, salmon: salmonPng,
  sea_pickle: seaPicklePng, singularity: singularityPng, singularity_overlay: singularityOverlayPng, spider_eye: spiderEyePng, stew_overlay: stewOverlayPng, sugar_cane: sugarCanePng,
  sweet_berries: sweetBerriesPng, tropical_fish: tropicalFishPng, ultimate_stew: ultimateStewPng, warped_fungus: warpedFungusPng, wheat: wheatPng,
  amethyst_flower: amethystFlowerPng, bedrock: bedrockPng, beetroots_stage3: beetrootsStage3Png, cactus_side: cactusSidePng, cactus_top: cactusTopPng, carrots_stage3: carrotsStage3Png,
  collector_front: collectorFrontPng, copper_flower: copperFlowerPng, crystal_matrix: crystalMatrixPng, diamond_flower: diamondFlowerPng, dirt: dirtPng, emerald_flower: emeraldFlowerPng,
  end_stone: endStonePng, farmland_moist: farmlandMoistPng, gold_flower: goldFlowerPng, hay_block_side: hayBlockSidePng, insolator: insolatorPng, iron_flower: ironFlowerPng,
  lapis_block: lapisBlockPng, lapis_lazuli_flower: lapisLazuliFlowerPng, magma: magmaPng, mystical_resource_crop_0: mysticalResourceCrop0Png, mystical_resource_crop_1: mysticalResourceCrop1Png,
  mystical_resource_crop_2: mysticalResourceCrop2Png, mystical_resource_crop_3: mysticalResourceCrop3Png, mystical_resource_crop_4: mysticalResourceCrop4Png,
  mystical_resource_crop_5: mysticalResourceCrop5Png, mystical_resource_crop_6: mysticalResourceCrop6Png, mystical_resource_crop_7: mysticalResourceCrop7Png, nether_wart_block: netherWartBlockPng,
  note_block: noteBlockPng, potatoes_stage3: potatoesStage3Png, pumpkin_side: pumpkinSidePng, pumpkin_top: pumpkinTopPng, redstone_flower: redstoneFlowerPng, transporter: transporterPng,
  transporter_vertical: transporterVerticalPng, wheat_stage7: wheatStage7Png,
};
let built: Atlas | undefined;
export const flowAtlas = (): Atlas => (built ??= buildAtlas(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, png(v)])), ores, hex));
