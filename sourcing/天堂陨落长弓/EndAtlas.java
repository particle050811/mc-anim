import java.io.*;
import net.minecraft.world.level.levelgen.DensityFunction;
import net.minecraft.world.level.levelgen.DensityFunctions;
import net.minecraft.world.level.levelgen.NoiseGeneratorSettings;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.data.registries.VanillaRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.util.KeyDispatchDataCodec;

// 只复用当前采样柱的岛势，最终密度继续交给游戏。按同一世界坐标投影石柱覆盖率。
public final class EndAtlas {
    static final class CurrentColumn implements DensityFunction.SimpleFunction {
        final DensityFunction source;
        double cached = Double.NaN;
        int x,z;
        long count=0;
        CurrentColumn(DensityFunction source){this.source=source;}
        public double m_207386_(DensityFunction.FunctionContext p) {
            if (Double.isNaN(cached) || x!=p.m_207115_() || z!=p.m_207113_()){
                x=p.m_207115_(); z=p.m_207113_();
                cached=source.m_207386_(p); count++;
            }
            return cached;
        }
        public double m_207402_(){return source.m_207402_();}
        public double m_207401_(){return source.m_207401_();}
        public KeyDispatchDataCodec<? extends DensityFunction> m_214023_(){return source.m_214023_();}
    }

    static final long SEED=12122026L;
    // 先检查中段高度，后检查上下边缘。每一层的权重相同，有一层为正即覆盖这一列。
    static final int[] Y={32,56,40,48,36,52,44,28,24,60,20,16,64,12,68};
    static final int N=Y.length;
    static final PrintStream log=System.err;
    static final long epoch=System.nanoTime();
    static double seconds(){return (System.nanoTime()-epoch)*1e-9;}

    final DensityFunction reference,fast;
    final CurrentColumn memo;
    final int[] potential=new int[N];
    long verified=0;
    EndAtlas(DensityFunction density,Class<?> islandType) {
        reference=density;
        final var list=new java.util.ArrayList<CurrentColumn>();
        fast=density.m_207456_(f->{
            if(f.getClass()!=islandType)return f;
            final var column=new CurrentColumn(f);list.add(column);return column;
        });
        if(list.size()!=1)throw new IllegalStateException("未找到唯一的岛屿噪声节点");
        memo=list.get(0);
    }

    void sample(double[] row,int left,int z,int step) {
        for (int i=0;i<row.length/N;i++) {
            int x=left+i*step;
            final boolean check=(i%317==0 && Math.floorMod(z/step,127)==0);
            for (int k=0;k<N;k++) {
                var p=new DensityFunction.SinglePointContext(x,Y[k],z);
                double d=fast.m_207386_(p);
                if(!Double.isFinite(d))throw new ArithmeticException("无效密度");
                if(check) {
                    if(d!=reference.m_207386_(p))throw new IllegalStateException("与直接接口不同");
                    verified++;
                }
                row[i*N+k]=d;
            }
        }
    }

    // 每个采样格四角的最终密度做双线性内插，各高度取并集，再按整数世界柱计数。
    int columns(double[] top,double[] bottom,int start,int step){
        int levels=0;
        for(int k=start;k<start+N;k++){
            double a=top[k],b=top[k+N],c=bottom[k],d=bottom[k+N];
            if(a>0&&b>0&&c>0&&d>0)return step*step;
            if(a>0||b>0||c>0||d>0)potential[levels++]=k;
        }
        if(levels==0)return 0;
        int count=0;
        for(int j=0;j<step;j++){
            // 双线性内插的任一横行在单个高度上都是直线，取各高度在横向覆盖的并集。
            int l=0,r=step;
            for(int t=0;t<levels;t++){
                int k=potential[t];
                double a=(step-j)*top[k]+j*bottom[k];
                double b=(step-j)*top[k+N]+j*bottom[k+N];
                if(a<=0&&b<=0)continue;
                if(a>0&&b>0){l=step;break;}
                if(a>0)l=Math.max(l,(int)Math.ceil(step*a/(a-b)));
                else r=Math.min(r,1+(int)Math.floor(step*(-a)/(b-a)));
                if(l>=r)break;
            }
            count+=step-Math.max(0,r-l);
        }
        return count;
    }

    void band(byte[] dest,int size,int pixel,int step,int left,int north,int start,int end,int id) {
        if(pixel%step!=0||pixel>32||start>=end)throw new IllegalArgumentException();
        int ratio=pixel/step, area=pixel*pixel;
        double[] row=new double[(size*ratio+1)*N], next=row.clone();
        int[] count=new int[size];
        sample(row,left,north+start*pixel,step);
        for(int j=start;j<end;j++) {
            java.util.Arrays.fill(count,0);
            for(int sub=0;sub<ratio;sub++) {
                sample(next,left,north+j*pixel+step*(sub+1),step);
                for(int i=0;i<size*ratio;i++)count[i/ratio]+=columns(row,next,i*N,step);
                double[] swap=row;row=next;next=swap;
            }
            for(int i=0;i<size;i++){
                if(count[i]<0||count[i]>area)throw new ArithmeticException("石柱数异常");
                dest[j*size+i]=(byte)((count[i]*255+area/2)/area);
            }
            if((j-start+1)%256==0||j==end-1)log.printf("%.2fs region=%d lane=%d rows=%d/%d%n",seconds(),pixel,id,j-start+1,end-start);
        }
        log.printf("lane=%d xz=%d verified=%d%n",id,memo.count,verified);
    }
    static void run(DensityFunction density,Class<?> islands,java.util.concurrent.ExecutorService pool,int threads,String file,int size,int pixel,int step,int x0,int z0)throws Exception {
        final long start=System.nanoTime();
        final var result=new byte[size*size];
        final var work=new java.util.ArrayList<java.util.concurrent.Future<?>>();
        for(int i=0;i<threads;i++){
            final int lane=i;
            final var sampler=new EndAtlas(density,islands);
            work.add(pool.submit(()->sampler.band(result,size,pixel,step,x0,z0,size*lane/threads,size*(lane+1)/threads,lane)));
        }
        for(var w:work)w.get();
        java.nio.file.Path target=java.nio.file.Path.of(file);
        java.nio.file.Path tmp=java.nio.file.Path.of(file+".partial");
        java.nio.file.Files.write(tmp,result);
        java.nio.file.Files.move(tmp,target,java.nio.file.StandardCopyOption.ATOMIC_MOVE,java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        String sum=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(result));
        log.printf("%s origin=(%d,%d) pixel=%d step=%d size=%d elapsed=%.3fs sha256=%s%n",file,x0,z0,pixel,step,size,(System.nanoTime()-start)*1e-9,sum);
    }
    public static void main(String[] args) throws Exception {
        int threads=Integer.parseInt(args[0]);
        if(threads<1||threads>2)throw new IllegalArgumentException("只支持单线程或双线程");
        net.minecraft.SharedConstants.m_142977_();
        net.minecraft.server.Bootstrap.m_135870_();
        var registries=VanillaRegistries.m_255371_().m_255325_();
        var key=NoiseGeneratorSettings.f_64435_;
        var grid=registries.m_254974_(Registries.f_256932_).m_255043_(key).m_203334_().f_64439_();
        var density=RandomState.m_255077_(registries,key,SEED).m_224578_().f_209391_();
        Class<?> islands=DensityFunctions.m_208271_(SEED).getClass();
        if(grid.m_189213_()!=8||grid.m_189212_()!=4)throw new IllegalArgumentException("末地采样间距已变");
        log.printf("seed=%d grid=%dx%d init=%.3fs levels=%s%n",SEED,grid.m_189213_(),grid.m_189212_(),seconds(),java.util.Arrays.toString(Y));
        var pool=java.util.concurrent.Executors.newFixedThreadPool(threads);
        try{
            for(int a=1;a<args.length;a++)switch(args[a]) {
                case "test" -> run(density,islands,pool,threads,"试采.u8",512,8,8,-512,-1536);
                case "inner" -> run(density,islands,pool,threads,"内圈.u8",4096,8,8,-16384,-16384);
                case "outer" -> run(density,islands,pool,threads,"外圈.u8",4096,32,16,-65536,-65536);
                default -> throw new IllegalArgumentException("test / inner / outer");
            }
        }finally{pool.shutdown();}
    }
}
