package mcanim.seedgen;

import java.util.IdentityHashMap;
import java.util.Map;

import net.minecraft.core.Holder;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.ListTag;
import net.minecraft.nbt.NbtUtils;
import net.minecraft.nbt.StringTag;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.state.BlockState;

// 一块取样自己的方块状态表和群系表，和存档用同一套 Name / Properties 写法。
final class Palettes {
    private final Map<BlockState, Integer> states = new IdentityHashMap<>();
    private final Map<Holder<Biome>, Integer> biomes = new IdentityHashMap<>();
    private final ListTag stateTags = new ListTag();
    private final ListTag biomeTags = new ListTag();

    int state(BlockState state) {
        return states.computeIfAbsent(state, s -> {
            stateTags.add(NbtUtils.m_129202_(s)); // writeBlockState
            return stateTags.size() - 1;
        });
    }

    int biome(Holder<Biome> biome) {
        return biomes.computeIfAbsent(biome, b -> {
            biomeTags.add(StringTag.m_129297_(b.m_203543_().orElseThrow().m_135782_().toString())); // valueOf / unwrapKey / location
            return biomeTags.size() - 1;
        });
    }

    /** 带种子、块角、两张表的 NBT，取样数据由调用方接着写 */
    CompoundTag tag(long seed, int x0, int z0) {
        CompoundTag tag = new CompoundTag();
        tag.m_128356_("seed", seed); // putLong
        tag.m_128405_("x", x0); // putInt
        tag.m_128405_("z", z0);
        tag.m_128365_("palette", stateTags); // put
        tag.m_128365_("biomes", biomeTags);
        return tag;
    }
}
