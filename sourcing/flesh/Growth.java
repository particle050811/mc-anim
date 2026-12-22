package mcanim.flesh;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.locks.LockSupport;

import com.github.elenterius.biomancy.block.bloom.BloomBlock;
import com.github.elenterius.biomancy.init.ModBlocks;
import com.github.elenterius.biomancy.init.ModFluids;
import com.github.elenterius.biomancy.world.PrimordialEcosystem;
import com.github.elenterius.biomancy.world.mound.MoundGenerator;
import com.github.elenterius.biomancy.world.mound.MoundShape;
import com.github.elenterius.biomancy.world.spatial.SpatialShapeManager;
import com.github.elenterius.biomancy.world.spatial.geometry.SphereShape;
import it.unimi.dsi.fastutil.longs.LongArrayList;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.SectionPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ThreadedLevelLightEngine;
import net.minecraft.util.RandomSource;
import net.minecraft.world.entity.projectile.Projectile;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.chunk.LevelChunkSection;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * 一轮 = 近处每个带电的脉络、每朵原生花各来一次随机刻，次序打乱（照扫描次序会偏着长）。
 * 温床的能量供给在 serverconfig 里开成不限量；脉络离开肉山的形状就没有能量，只能靠传过去的电荷走一截，这是模组自己的规矩。
 */
final class Growth {
    private final ServerLevel level;
    private final NearChunks near;
    private final LevelChunk[] chunks;
    private final Job job;
    private final RandomSource random = RandomSource.m_216335_(0); // create
    private final Block veins = ModBlocks.MALIGNANT_FLESH_VEINS.get();
    private final LongArrayList active = new LongArrayList();
    private final List<MoundShape> shapes = new ArrayList<>();
    private int round, top;

    Growth(NearChunks near, Job job) {
        this.level = near.level;
        this.near = near;
        this.chunks = near.chunks();
        this.job = job;
    }

    int round() { return round; }

    String report() { return "带电脉络和花 " + active.size() + "，血肉最高 y " + top; }

    boolean flying() {
        for (var e : level.m_8583_()) if (e instanceof Projectile) return true; // getAllEntities
        return false;
    }

    void step() {
        // 模组的规则里几处直接用 level.random：每轮从种子重新起头，中间服务端自己的刻用掉多少都不影响
        long mix = (job.randomSeed() * 0x9E3779B97F4A7C15L) ^ (round * 0xD1342543DE82EF95L);
        level.f_46441_.m_188584_(mix); // random / setSeed
        random.m_188584_(~mix);
        for (Job.Cradle c : job.cradles()) if (c.startRound() == round) plant(c);
        for (Job.Spill s : job.spills()) if (s.due(round)) spill(s);
        collect();
        for (int i = active.size() - 1; i > 0; i--) {
            int j = random.m_188503_(i + 1); // nextInt
            long swap = active.getLong(i);
            active.set(i, active.getLong(j));
            active.set(j, swap);
        }
        for (int i = 0; i < active.size(); i++) {
            BlockPos pos = BlockPos.m_122022_(active.getLong(i)); // of
            BlockState state = level.m_8055_(pos); // getBlockState：这一轮里可能已经变成别的了
            if (grows(state)) state.m_222972_(level, pos, random); // randomTick
        }
        syncLight();
        round++;
    }

    private boolean grows(BlockState state) {
        return state.m_60713_(veins) ? state.m_60823_() : state.m_60734_() instanceof BloomBlock; // is / isRandomlyTicking（电荷大于 0）/ getBlock
    }

    private void collect() {
        active.clear();
        top = Integer.MIN_VALUE;
        Job.Focus f = job.focus() != null && round >= job.focus().round() ? job.focus() : null;
        for (LevelChunk chunk : chunks) {
            LevelChunkSection[] sections = chunk.m_7103_(); // getSections
            int bx = chunk.m_7697_().m_45604_(), bz = chunk.m_7697_().m_45605_(); // getPos / getMinBlockX / Z
            for (int i = 0; i < sections.length; i++) {
                LevelChunkSection section = sections[i];
                if (section.m_188008_() || !section.m_63002_(this::grows)) continue; // hasOnlyAir / maybeHas
                int by = SectionPos.m_123223_(level.m_151568_(i)); // sectionToBlockCoord / getSectionYFromSectionIndex
                if (f != null && by + 15 < f.y()) continue;
                for (int y = 0; y < 16; y++)
                    for (int z = 0; z < 16; z++)
                        for (int x = 0; x < 16; x++)
                            if (grows(section.m_62982_(x, y, z)) && (f == null || by + y >= f.y() && Math.hypot(bx + x - f.x(), bz + z - f.z()) <= f.radius())) {
                                active.add(BlockPos.m_121882_(bx + x, by + y, bz + z)); // asLong
                                top = Math.max(top, by + y);
                            }
            }
        }
    }

    private void plant(Job.Cradle c) {
        int y = c.y() != null ? c.y() : level.m_6924_(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, c.x(), c.z()); // getHeight：最高实心格上面那一格
        BlockPos pos = new BlockPos(c.x(), y + c.lift(), c.z());
        var values = new MoundShape.ProcGenValues(c.seed(), (byte) c.radius(), (byte) c.height(), (byte) c.subSpires(), c.maxBuildHeight(), c.seaLevel(), c.temperature(), c.humidity());
        // 形状先登记再摆温床：温床一放下就去查，查不到会按当地气候随机生成一座
        var shape = SpatialShapeManager.getOrCreateShape(level, pos, () -> MoundGenerator.constructShape(pos, values));
        shapes.add((MoundShape) shape);
        level.m_7731_(pos, ModBlocks.PRIMORDIAL_CRADLE.get().m_49966_(), 3); // setBlock / defaultBlockState
        level.m_7731_(pos.m_7495_(), ModBlocks.MALIGNANT_FLESH.get().m_49966_(), 2); // below
        // 同模组「献祭失败」那一下：从温床四周爬出脉络、充满电
        for (int i = 0; i < 4; i++) PrimordialEcosystem.spreadMalignantVeinsFromSource(level, pos, PrimordialEcosystem.MAX_CHARGE_SUPPLIER);
        System.out.printf("MCANIM_FLESH_CRADLE (%d, %d, %d) 种子 %d，形状外框 %s%n", pos.m_123341_(), pos.m_123342_(), pos.m_123343_(), c.seed(), shape.getAABB());
    }

    // 外圈的零星脉络：模组里原始血肉生物死在哪，哪里就留下带电的脉络（placeMalignantBlocks），这里照同一个函数落
    private void spill(Job.Spill s) {
        int placed = 0;
        for (int tries = 0; placed < s.count() && tries < s.count() * 20; tries++) {
            // 离内圈越远越稀：按面积均匀取点，再按 (1 − t)^falloff 留
            double t = Math.sqrt(random.m_188500_()), a = random.m_188500_() * Math.PI * 2; // nextDouble
            double r = Math.sqrt((double) s.inner() * s.inner() + t * t * ((double) s.outer() * s.outer() - (double) s.inner() * s.inner()));
            double far = (r - s.inner()) / (s.outer() - s.inner());
            if (random.m_188500_() > Math.pow(1 - far, s.falloff())) continue;
            int x = s.x() + (int) Math.round(Math.cos(a) * r), z = s.z() + (int) Math.round(Math.sin(a) * r);
            if (x < near.x0 || x > near.x1 || z < near.z0 || z > near.z1) continue;
            var surface = random.m_188501_() < s.canopy() ? Heightmap.Types.MOTION_BLOCKING : Heightmap.Types.MOTION_BLOCKING_NO_LEAVES; // nextFloat
            BlockPos pos = new BlockPos(x, level.m_6924_(surface, x, z), z);
            // 雪地上最高那格是雪层，脉络要落在雪层那一格里（雪层可以被顶掉）
            BlockState below = level.m_8055_(pos.m_7495_());
            if (below.m_247087_()) pos = pos.m_7495_(); // canBeReplaced
            if (PrimordialEcosystem.placeMalignantBlocks(level, pos, random, s.charge())) placed++;
        }
        if (round == s.round()) System.out.printf("MCANIM_FLESH_SPILL 第 %d 轮起，(%d, %d) 每次落 %d 处，共 %d 次%n", round, s.x(), s.z(), placed, s.times());
    }

    /** 落酸液：同模组的酸液团（AcidBlobProjectile.placeAcidFluid）——砸在脉络上，那一格就成了酸液源 */
    void pour() {
        random.m_188584_(job.randomSeed());
        Block acid = ModBlocks.ACID_FLUID_BLOCK.get();
        for (Job.Pool p : job.pools()) {
            int placed = 0;
            for (int i = 0; i < p.count(); i++) {
                double r = Math.sqrt(random.m_188500_()) * p.radius(), a = random.m_188500_() * Math.PI * 2;
                int x = p.x() + (int) Math.round(Math.cos(a) * r), z = p.z() + (int) Math.round(Math.sin(a) * r);
                BlockPos pos = new BlockPos(x, level.m_6924_(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, x, z), z);
                if (level.m_8055_(pos.m_7495_()).m_247087_()) pos = pos.m_7495_();
                if (!level.m_8055_(pos).m_60722_(ModFluids.ACID.get()) || !level.m_8055_(pos.m_7495_()).m_60783_(level, pos.m_7495_(), Direction.UP)) continue; // canBeReplaced(Fluid) / isFaceSturdy
                level.m_7731_(pos, acid.m_49966_(), 3);
                placed++;
            }
            System.out.printf("MCANIM_FLESH_POOL (%d, %d) 落酸 %d 滴%n", p.x(), p.z(), placed);
        }
    }

    // 光照在别的线程里算，内腔长不长发光块要看亮度。塞一个收尾任务等它做完，结果才不跟机器快慢走。
    private void syncLight() {
        ThreadedLevelLightEngine light = level.m_7726_().m_7827_(); // getChunkSource / getLightEngine
        var done = light.m_9353_(chunks[0], true); // lightChunk
        while (!done.isDone()) {
            light.m_9409_(); // tryScheduleUpdate
            LockSupport.parkNanos(20_000);
        }
    }

    /** 每座肉山的外形球：温床序号、球心、半径。山顶和封雪都照它算。 */
    void writeShapes(Path file) throws IOException, ReflectiveOperationException {
        var lines = new ArrayList<String>();
        var bounding = MoundShape.class.getDeclaredField("boundingShapes");
        bounding.setAccessible(true);
        for (int i = 0; i < shapes.size(); i++) {
            Object hierarchy = bounding.get(shapes.get(i));
            var sections = hierarchy.getClass().getDeclaredField("sections");
            sections.setAccessible(true);
            var spheres = new java.util.LinkedHashSet<Object>();
            for (Object set : ((java.util.Map<?, ?>) sections.get(hierarchy)).values()) spheres.addAll((java.util.Set<?>) set);
            for (Object s : spheres) {
                SphereShape sphere = (SphereShape) s;
                var c = sphere.center();
                lines.add(String.format(Locale.ROOT, "%d\t%.3f\t%.3f\t%.3f\t%.3f", i, c.f_82479_, c.f_82480_, c.f_82481_, sphere.getRadius()));
            }
        }
        java.util.Collections.sort(lines);
        Files.write(file, lines);
    }
}
