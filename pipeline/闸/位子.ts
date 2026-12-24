// 每队有哪些位子。第一个和队同名，就是旧工作树也认的那把锁；其余的只有新代码去拿，旧代码看不见也不受影响。
//   渲染：主位谁都能用；副位只给认得它的静帧，在主位出别的静帧时并着出（副位.ts）。
//   短活：解码、抽帧、提资产这类几秒到一分钟、不到 1 GB 的活，占着位子跑。
//   放行：重活（烘焙、构建、闪烁检测）只在这里排队，放行后不占位。
const extraSlots = new Map<string, readonly string[]>([['渲染', ['渲染副位']], ['短活', ['短活2', '短活3']]]);

export const queueNames = ['渲染', '短活', '放行'] as const;
export const slotsOf = (queue: string): string[] => [queue, ...(extraSlots.get(queue) ?? [])];
export const allSlots = queueNames.flatMap((queue) => slotsOf(queue).map((slot) => ({ queue, slot })));
