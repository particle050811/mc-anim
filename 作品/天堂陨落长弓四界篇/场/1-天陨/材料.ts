// 12 月 13 日按用户看过的五种弓臂恢复上半边。下半边另取五种，出处与适用版本见逐格表。
// material 保持装配器原有的短名约定，trait.id 则保留各自匠魂版本的真实登记名。
type Trait = { id:string; text:string; color:string; level:number };
type Entry = { material:string; name:string; ink:string; tint:string[]; traits:Trait[]; note?:string };
const trait=(id:string,text:string,color:string,level=1):Trait=>({id,text,color,level});
const alloy:Entry={
  material:'polychrome_alloy#shined',name:'闪耀多彩合金弓弦',ink:'#84FFE2',
  tint:['#A67BEC','#9EEAFF','#FFF8BC'],traits:[trait('tinkersinnovation:omnipotent','无所不能 I','#D95779')],
};
export const catalogue:Record<string,Entry>={
  '0':{material:'fading_matter',name:'渐消物质弓臂',ink:'#FFD4F9',tint:['#321039','#C27197','#FFFCFF'],
    traits:[],note:'本片改编'},
  '1':{material:'ten_thousand_souls',name:'万魂弓臂',ink:'#D3D0E8',tint:['#1A0D0B','#8B6145','#D3D0E8'],
    traits:[trait('miztinker:souleat','噬魂','#9400D3'),trait('miztinker:real_souleat','仍不满足','#4B0082'),trait('miztinker:real_souleat_realform','轻抚','#FFE4E1')]},
  '2':{material:'interdimensional_crystal',name:'苍星弓臂',ink:'#CD9BFE',tint:['#FFFFFF','#CD9BFE','#AF35E9'],
    traits:[trait('momotinker:fallingstars','苍穹落星','#E1C0FF'),trait('momotinker:unknownreturnee','未知归来者','#C972FF')]},
  '3':{material:'infinity_metal',name:'无尽弓臂',ink:'#FFF4CB',tint:['#160332','#9D9EFF','#FFFFFF'],
    traits:[trait('tconevo.omnipotence','全知全能','#F6D785'),trait('tconevo.infinitum','亘古永恒','#F8D39B')]},
  '4':{material:'harcadium',name:'末晶石弓臂',ink:'#54FFFF',tint:['#030C2A','#008FDF','#E3FFFF'],
    traits:[trait('miztinker:lovestone','爱石','#FF00FF'),trait('miztinker:giant_killer','巨人杀手','#9400D3')]},
  '5':{material:'chaotic_metal',name:'混沌弓臂',ink:'#666666',tint:['#666666'],
    traits:[trait('tconevo.evolved3','进化 III','#C89AF4',3),trait('tconevo.soul_rend3','魂魄出窍 III','#51297A',3)]},
  '6':{material:'terrasteel',name:'泰拉钢弓臂',ink:'#38E500',tint:['#38E500'],
    traits:[trait('tconevo.staggering','步履蹒跚','#B64605'),trait('tconevo.mortal_wounds','致命创伤','#5F5D8E'),trait('tconevo.mana_infused','蕴魔','#3DCBDE')]},
  '7':{material:'magala',name:'黑蚀弓臂',ink:'#3C234E',tint:['#352B24','#3C234E','#A3DCEC'],
    traits:[trait('cloudertinker:magalatyranny','黑蚀一体','#3C234E'),trait('cloudertinker:antivirus','无我之境','#3C234E')]},
  '8':{material:'eternium',name:'永恒弓臂',ink:'#9497FF',tint:['#000000','#696EF7','#E6FFF7'],
    traits:[trait('tinkersinnovation:eternal','永恒','#9497FF')]},
  '9':{material:'miracle',name:'奇迹弓臂',ink:'#60B587',tint:['#000000','#6B838E','#CBE7EE'],
    traits:[trait('tinkersinnovation:hostility','恶意','#FF0000'),trait('tinkersinnovation:miracle','奇迹','#60B587')]},
  a:alloy,b:alloy,c:alloy,d:alloy,e:alloy,f:alloy,g:alloy,
  C:{material:'infinity_catalyst',name:'无尽催化剂',ink:'#D3F9FF',tint:['#FFFFFF'],traits:[],note:'催化剂'},
};

// 原版七个灰阶锚点。三色 tint 供现有着色分支使用，精确插值时优先查此表，无尽仍走动态方块。
export const greyStops=[0,63,102,140,178,216,255];
export const palettes:Record<string,string[]>={
  fading_matter:['#321039','#65244B','#96426E','#C27197','#F6A9D9','#FEEBFA','#FFFCFF'],
  ten_thousand_souls:['#1A0D0B','#422A1F','#6B4932','#8B6145','#9C7A6B','#AAA5BF','#D3D0E8'],
  interdimensional_crystal:['#FFFFFF','#EBD5FC','#E1C0FF','#CD9BFE','#C972FF','#BB35FF','#AF35E9'],
  infinity_metal:['#160332','#583587','#6278D7','#9D9EFF','#B8FFFF','#FFFBD6','#FFFFFF'],
  harcadium:['#030C2A','#0E2064','#0057C2','#008FDF','#00B5ED','#54FFFF','#E3FFFF'],
  magala:['#352B24','#2E1B3C','#452044','#3C234E','#6F5798','#848EBF','#A3DCEC'],
  eternium:['#000000','#1B0A9C','#362BCD','#696EF7','#9497FF','#D5DCFD','#E6FFF7'],
  miracle:['#000000','#3A464F','#50606C','#6B838E','#8BABB3','#ACCFD5','#CBE7EE'],
};
