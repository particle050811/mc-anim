package mcai.mixin;

import net.minecraft.client.KeyMapping;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/**
 * press 给按键映射加一次点击（PlayerInput.press）。KeyMapping.click 按绑定的物理键找映射，没绑键、几个映射绑同一个键时找不准，
 * 所以直接改这个映射自己的私有计数。
 */
@Mixin(KeyMapping.class)
public interface KeyMappingAccessor {
    @Accessor("clickCount")
    int mcai$getClickCount();

    @Accessor("clickCount")
    void mcai$setClickCount(int count);
}
