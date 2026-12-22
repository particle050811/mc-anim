// 设备表：哪些方块能接 AE、电、水、气、物品，哪些非接不可。线路.ts 照它定接头，接线检查.ts 照它查漏接。
// 频道规则照 AE2 15.3.4 反编译的节点标志：接口、样板供应器、驱动器、终端、总线、无线访问点各占 1 个频道；合成 CPU、装配矩阵（ExtendedAE）、量子计算机（AdvancedAE）
// 整座占 1 个；分子装配室、能源元件不占；量子环能过 32 个。封包机、解包机、封包供应器各占 1 个，终焉封包合成器只连网不占（PackagedAvaritia）。
// 用电用水：无尽贪婪 1.4.5 的收集器和压缩机不用电、能按面主动往外吐；热力的有机灌注器要电也要水；HNN 两种机器、封包合成那几样要电。
// HNN 5.3.3 两种机器自己不进不出，背后贴接口没用，得装总线。通用机械 10.4 的激光发射器、电动泵、改装站只从背面收电，泵从正下方抽、往正上方吐，中子活化器头顶要见天（都反编译核过）。
import { type Dir, idOf, opposite, propsOf } from './搭建.ts';

export type Resource = 'power' | 'fluid' | 'gas' | 'item';
/** in 只收、out 只出（发电机、泵）、store 收了还能让别的管子抽（电池、储罐、箱子） */
export type Port = 'in' | 'out' | 'store';
export type Need = 'power' | 'water' | 'gas' | 'feed' | 'ae' | 'intake' | 'sun';
export type Device = {
  name: string;
  /** AE 节点：channel 占一个频道，cluster 整座占一个，pass 不占，bridge 能过 32 个，source 是控制器 */
  ae?: 'channel' | 'cluster' | 'pass' | 'bridge' | 'source';
  ports?: Partial<Record<Resource, Port>>;
  /** 只有一面收得了或吐得出的 */
  only?: Partial<Record<Resource, 'back' | 'top'>>;
  /** 自己不会从旁边抽、也不会往旁边吐：背后得是进出总线，被动的接口不算 */
  passive?: boolean;
  /** 要挨着一台这样的机器给它送料 */
  beside?: RegExp;
  /** 非接上不可的。feed = 有在线的接口、样板供应器、总线或解包机贴着，或者有物品管通到接口；intake = 正下方是水；sun = 头顶一路见天 */
  needs?: readonly Need[];
  /** 同名的一整座算一个（感应矩阵、动态储罐、聚变堆、量子环）：一个口有了，别的口也有 */
  body?: RegExp;
};

const machine = (name: string, needs: Device['needs'] = ['power', 'feed'], extra: Partial<Device> = {}): Device => ({ name, needs, ports: { power: 'in', item: 'in', fluid: 'in' }, ...extra });
const mek = (name: string, needs: Device['needs'] = ['power', 'feed']): Device => machine(`通用机械 ${name}`, needs, { ports: { power: 'in', item: 'in', fluid: 'in', gas: 'in' } });

const exact: Record<string, Device> = {
  'ae2:controller': { name: 'ME 控制器', ae: 'source', ports: { power: 'in' }, needs: ['power'] },
  'ae2:interface': { name: 'ME 接口', ae: 'channel', needs: ['ae'], ports: { item: 'store', fluid: 'store' } },
  'expatternprovider:ex_interface': { name: '扩展 ME 接口', ae: 'channel', needs: ['ae'], ports: { item: 'store', fluid: 'store' } },
  'ae2:pattern_provider': { name: '样板供应器', ae: 'channel', needs: ['ae'], ports: { item: 'in' } },
  'expatternprovider:ex_pattern_provider': { name: '扩展样板供应器', ae: 'channel', needs: ['ae'], ports: { item: 'in' } },
  'advanced_ae:adv_pattern_provider': { name: '高级样板供应器', ae: 'channel', needs: ['ae'], ports: { item: 'in' } },
  'ae2:molecular_assembler': { name: '分子装配室', ae: 'pass', needs: ['ae', 'feed'] },
  'expatternprovider:ex_molecular_assembler': { name: '扩展分子装配室', ae: 'pass', needs: ['ae', 'feed'] },
  'ae2:energy_acceptor': { name: '能源接收器', ae: 'pass', ports: { power: 'in' } },
  'ae2:dense_energy_cell': { name: '致密能源元件', ae: 'pass' },
  'ae2:energy_cell': { name: '能源元件', ae: 'pass' },
  'ae2:io_port': { name: 'IO 端口', ae: 'channel', needs: ['ae'] },
  'ae2:wireless_access_point': { name: 'ME 无线访问点', ae: 'channel', needs: ['ae'] },
  'jiuhu_base:quantum_ring': { name: '量子环', ae: 'bridge', needs: ['ae'], body: /^jiuhu_base:quantum_(ring|link)$/ },
  'jiuhu_base:quantum_shell': { name: '量子计算机', ae: 'cluster', needs: ['ae'] },
  'packagedauto:packager': machine('封包机', ['power', 'ae'], { ae: 'channel' }),
  'packagedauto:unpackager': machine('解包机', ['power', 'ae'], { ae: 'channel' }),
  'packagedauto:packaging_provider': machine('封包供应器', ['power', 'ae'], { ae: 'channel' }),
  'packagedavaritia:extreme_crafter': machine('终焉封包合成器', ['power', 'ae', 'feed'], { ae: 'pass' }),
  'thermal:machine_insolator': machine('有机灌注器', ['power', 'water', 'feed']),
  'hostilenetworks:sim_chamber': machine('模拟室', ['power', 'feed'], { passive: true }),
  'hostilenetworks:loot_fabricator': machine('战利品制造器', ['power', 'feed'], { passive: true }),
  'mekanism:ultimate_fluid_tank': { name: '终极流体储罐', ports: { fluid: 'store' }, needs: ['water'] },
  'mekanism:ultimate_chemical_tank': { name: '终极化学品储罐', ports: { gas: 'store' }, needs: ['gas'] },
  'mekanism:dynamic_valve': { name: '动态储罐阀', ports: { fluid: 'store' }, needs: ['water'], body: /^mekanism:(dynamic_|structural_glass)/ },
  'mekanism:electric_pump': { name: '电动泵', ports: { power: 'in', fluid: 'out' }, only: { power: 'back', fluid: 'top' }, needs: ['power', 'intake'] },
  'mekanism:laser': { name: '激光发射器', ports: { power: 'in' }, only: { power: 'back' }, needs: ['power'] },
  'mekanism:modification_station': { name: '通用机械 改装站', ports: { power: 'in' }, only: { power: 'back' }, needs: ['power'] },
  'thermal:tinker_bench': { name: '热力 工具台', ports: { power: 'in' }, needs: ['power'] },
  'mekanism:induction_port': { name: '感应矩阵端口', ports: { power: 'store' }, needs: ['power'], body: /^mekanism:(induction_|structural_glass)/ },
  'mekanism:electrolytic_separator': { name: '通用机械 电解分离器', ports: { power: 'in', fluid: 'in', gas: 'out' }, needs: ['power', 'water'] },
  'mekanism:chemical_oxidizer': { name: '通用机械 化学氧化机', ports: { power: 'in', item: 'in', gas: 'out' }, needs: ['power', 'feed'] },
  'mekanism:chemical_infuser': { name: '通用机械 化学灌注器', ports: { power: 'in', gas: 'out' }, needs: ['power'] },
  'mekanism:rotary_condensentrator': { name: '通用机械 回旋式气液转换器', ports: { power: 'in', fluid: 'in', gas: 'out' }, needs: ['power', 'water'] },
  'mekanism:solar_neutron_activator': { name: '通用机械 太阳能中子活化器', ports: { gas: 'out' }, beside: /^mekanism:chemical_oxidizer$/, needs: ['sun'] },
  'mekanismgenerators:fusion_reactor_port': { name: '聚变堆端口', ports: { power: 'out', gas: 'in' }, body: /^mekanismgenerators:(fusion_reactor_|reactor_glass|laser_focus_matrix)/ },
  'functionalstorage:storage_controller': { name: '抽屉控制器', ports: { item: 'store' }, needs: ['feed'] },
  'industrialforegoing:black_hole_controller': { name: '黑洞控制器', ports: { item: 'store' }, needs: ['feed'] },
};
const patterns: [RegExp, (id: string) => Device][] = [
  [/^jiuhu_base:drive_/, () => ({ name: 'ME 驱动器', ae: 'channel', needs: ['ae'] })],
  [/^jiuhu_base:cpu_/, () => ({ name: '合成 CPU', ae: 'cluster', needs: ['ae'] })],
  [/^jiuhu_base:energy_cube_/, () => ({ name: '能量立方', ports: { power: 'store' }, needs: ['power'] })],
  [/^expatternprovider:assembler_matrix_|^jiuhu_base:matrix_glass$/, () => ({ name: '装配矩阵', ae: 'cluster', needs: ['ae'] })],
  [/^avaritia:.*neutron_collector$/, () => ({ name: '中子态素收集器', ports: { item: 'out' }, needs: ['feed'] })],
  [/^avaritia:.*neutron_compressor$/, () => ({ name: '中子态素压缩机', ports: { item: 'in' }, needs: ['feed'] })],
  [/^thermal:machine_/, (id) => machine(`热力 ${id.split('machine_')[1]}`)],
  [/^mekanism:(chemical_dissolution_chamber|chemical_injection_chamber|purification_chamber|ultimate_injecting_factory|ultimate_purifying_factory)$/, (id) => mek(id.split(':')[1]!, ['power', 'feed', 'gas'])],
  [/^mekanism:chemical_washer$/, () => mek('chemical_washer', ['power', 'water'])],
  [/^mekanism:.*(_factory|_chamber|crusher|smelter|infuser|sawmill|combiner|compressor|crystallizer|centrifuge|nucleosynthesizer|liquifier|assemblicator)$/, (id) => mek(id.split(':')[1]!)],
  [/^enderio:.*(smelter|sag_mill|slice_and_splice|soul_binder|crafter|drain|painting_machine|spawner|soul_engine|impulse_hopper)$/, (id) => machine(`末影接口 ${id.split(':')[1]}`)],
  [/^industrialforegoing:(?!.*black_hole|.*laser|.*hydroponic)/, (id) => machine(`工业先锋 ${id.split(':')[1]}`)],
  [/^powah:(energizing_rod|energy_cell|ender_cell|player_transmitter)/, (id) => ({ name: `Powah ${id.split(':')[1]}`, ports: { power: 'store' }, needs: ['power'] })],
  [/^bigreactors:.*powertap/, () => ({ name: '极限反应堆供能口', ports: { power: 'out' } })],
];

const known = new Map<string, Device | null>();
export const deviceOf = (s: string): Device | null => {
  if (!s) return null;
  const id = idOf(s);
  if (known.has(id)) return known.get(id)!;
  const d = exact[id] ?? patterns.find(([re]) => re.test(id))?.[1](id) ?? null;
  known.set(id, d);
  return d;
};
/** 机器正面朝哪（没有朝向的返回 null） */
export const facingOf = (s: string) => {
  const p = propsOf(s);
  return (p.facing ?? p.subfacing ?? null) as Dir | null;
};
/** 这个方块的 side 面收不收（吐不吐）这种东西 */
export const portSide = (s: string, r: Resource, side: Dir): boolean => {
  const d = deviceOf(s);
  if (!d?.ports?.[r]) return false;
  const only = d.only?.[r];
  return !only || side === (only === 'top' ? 'up' : opposite[facingOf(s)!]);
};
/** 这个方块的 side 面能不能接 AE 线：驱动器正面不行，无线访问点只有背面行，量子环四角不行 */
export const aeSide = (s: string, side: Dir): boolean => {
  const d = deviceOf(s);
  if (!d?.ae) return false;
  const id = idOf(s);
  if (id.startsWith('jiuhu_base:drive_')) return facingOf(s) !== side;
  if (id === 'ae2:wireless_access_point') return opposite[facingOf(s)!] === side;
  if (id === 'jiuhu_base:quantum_ring') return propsOf(s).kind === 'edge';
  return true;
};
