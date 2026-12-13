// 12 月 13 日，四界篇十臂七弦试镜。单件、成品读取同一份材料表，保持只读。
// 匠魂 2.13 ToolBuilder、匠魂进化 1.2.0 StackableTrait、匠魂 3.12.1 ModifierNBT.Builder。
// 只落实本片已核实的特性。不同版本之间没有原生混用次序，按优先级、首次入列顺序稳定排列。
type Trait = Readonly<{id:string; text:string; color:string; level:number}>;
type Part = Readonly<{material:string; ink:string; traits:readonly Trait[]}>;
type Parts = Readonly<Record<string,Part>>;
export type TraitRow = {
  id:string; name:string; text:string; level:number; color:string; nativeColor:string; priority:number;
};

// 匠魂 2 取首次材料文字色。匠魂 3 原生按特性着色，按本片要求统一成材料色。
// 哈肯典姆的 mantle/colors 未设材料文字色，采用该材料渲染文件的 color。
const materialColors:Readonly<Record<string,string>> = {
  ten_thousand_souls:'#CD853F', interdimensional_crystal:'#C972FF', infinity_metal:'#4C9994',
  harcadium:'#FF00FF', chaotic_metal:'#666666', terrasteel:'#38E500', magala:'#3C234E',
  eternium:'#9497FF', miracle:'#60B587', 'polychrome_alloy#shined':'#D95779',
};
const noLevels = new Set([
  'miztinker:real_souleat','miztinker:real_souleat_realform','miztinker:lovestone',
  'cloudertinker:magalatyranny','tinkersinnovation:eternal',
]);
const romanDigits = [
  [1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],
  [40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I'],
] as const;
function roman(level:number):string {
  let value=level, label='';
  for (const [count,digit] of romanDigits) {
    label+=digit.repeat(Math.floor(value/count));
    value%=count;
  }
  return label;
}

export function mergeTraits(parts:Parts, slots:readonly string[]=Object.keys(parts)):TraitRow[] {
  const entries=new Map<string,TraitRow>();
  for (const slot of slots) {
    const part=parts[slot];
    if (!part) throw new Error(`匠魂部件表没有格位 ${slot}`);
    const color=materialColors[part.material] ?? part.ink;
    for (const trait of part.traits) {
      const {id,level}=trait;
      if (!id || !Number.isSafeInteger(level) || level<1) throw new Error(`格位 ${slot} 的词条缺少登记名或正整数等级`);
      // 只有这两种已核实的进化词条按带等级后缀的登记名合并，普通 ID 末尾数字照留。
      const tier=/^(tconevo\.(?:evolved|soul_rend))([1-3])$/.exec(id);
      if (tier && Number(tier[2])!==level) throw new Error(`格位 ${slot} 的 ${id} 与登记等级不符`);
      const key=tier?.[1] ?? id;
      const legacy=key.startsWith('tconevo.');
      let row=entries.get(key);
      if (!row) {
        const name=trait.text.replace(/§[0-9a-fklmnor]/gi,'').replace(/ [IVXLCDM]+$/,'');
        row={id:key,name,text:name,level:0,color,nativeColor:legacy ? color : trait.color,
          priority:key==='tinkersinnovation:eternal' ? 125 : 100};
        entries.set(key,row);
      }
      if (tier) row.level=Math.min(3,Math.max(row.level,level));
      else if (legacy) row.level=1;
      else row.level+=level;
      const showLevel=legacy ? row.level>1 : !noLevels.has(key);
      row.text=showLevel ? row.name+' '+roman(row.level) : row.name;
    }
  }
  return [...entries.values()].sort((a,b)=>b.priority-a.priority);
}

// 工匠创新 3.0.0 OmnipotentModifier.addVolatileData 只限制万能槽收益，显示等级沿用原值。
export function omnipotentSlots(rows:readonly TraitRow[], maxLevel=2):number {
  return 2*Math.min(maxLevel,rows.find(row=>row.id==='tinkersinnovation:omnipotent')?.level ?? 0);
}
