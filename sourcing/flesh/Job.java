package mcanim.flesh;

import java.util.List;

/** flesh/job.json：近处真实区块的范围和要种的血肉。字段说明写在 pipeline/世界/血肉/声明.ts，这里照着读。 */
record Job(int[] near, int threads, long randomSeed, int rounds, List<Cradle> cradles, List<Spill> spills, List<Pool> pools, Focus focus) {
    /** 一座温床和它的肉山形状参数（Biomancy 的 ProcGenValues）。y 不给就落在当地地面上，再抬 lift 格。 */
    record Cradle(int x, int z, Integer y, int lift, long seed, int radius, int height, int subSpires, int maxBuildHeight, int seaLevel, float temperature, float humidity, int startRound) {}
    /** 一批零星脉络：在圆环里按离中心的远近由密到疏撒，第 round 轮起、每 every 轮一次、共 times 次；canopy 那么大的比例落在树冠上。 */
    record Spill(int x, int z, int inner, int outer, int count, float falloff, float charge, float canopy, int round, int every, int times) {
        boolean due(int now) {
            return now >= round && now < round + every * times && (now - round) % every == 0;
        }
    }
    /** 从第 round 轮起只有这根柱子里、y 以上的脉络还接随机刻（别处像区块没加载一样停住）；不给就一直全长 */
    record Focus(int x, int z, int radius, int y, int round) {}
    /** 一滩酸液：全部长完以后，在圆里落 count 滴酸，再等它自己流平。 */
    record Pool(int x, int z, int radius, int count) {}
}
