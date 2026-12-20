"""把《电影声场》《血月爆响》两组原创音效做成独立的六条近场爆声。不读配乐和其他音轨。
在工程根运行。默认从作品资产锁取原轨，或用 --source 指向上述两组 WAV 所在目录。
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import os

import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import uniform_filter1d

RATE = 48000
# 命中前时长、主材质原电平、裂响倍速及电平、峰值预算、目标增厚、材质主共振、种子。
LAYERS = (
    ('血月轰裂', '母星断层', .37, -6.2, 1., -7.1, -8.58, 7.23, 117., 819316),
    ('岩海崩腾', '岩顶泄压', .40, -8.48, 1.12, -11.1, -7.2, 6.45, 168., 602146),
    ('环带闷雷', None, 0., 0., 1.27, -10.2, -10.42, 7.5, 143., 157791),
    ('空岛炸裂', '空岛回震', .40, -7.4, .91, -10.98, -6.65, 6.6, 125., 152806),
    ('晶岩破空', '晶层倾泻', .40, -8.6, 1.21, -10.1, -6.45, 6.65, 189., 518422),
    ('山林轰塌', '山林塌陷', .40, -8.35, .844, -10.5, -6.05, 6.69, 132., 711522),
)


def samples(duration):
    return round(duration*RATE)


def amp(db):
    return 10**(db/20)


def ease(x):
    return .5-.5*np.cos(np.pi*np.clip(x, 0., 1.))


def band(x, lo, hi):
    coeff = signal.butter(2, (lo,hi), fs=RATE, btype='bandpass', output='sos')
    return signal.sosfilt(coeff,x,axis=0)


def dry_tracks(directory):
    names = {'血月爆响'} | {row[1] for row in LAYERS if row[1]}
    if directory is None:
        root = Path(os.environ.get('ANIM_DATA','../mc-anim-data'))
        table = Path('作品/天堂陨落长弓/资产锁/音效.jsonl')
        assets = {item['id']:item for item in map(json.loads,table.read_text(encoding='utf-8').splitlines())}
    result = {}
    for name in names:
        if directory is None:
            entry = assets['音效/天陨/'+name]
            sha = entry['sha256']
            path = root/entry['lib']/sha[:2]/sha
            if hashlib.sha256(path.read_bytes()).hexdigest()!=sha:
                raise ValueError('原轨字节不符 '+name)
        else:
            path = directory/(name+'.wav')
        hz, pcm = wavfile.read(path)
        if hz!=RATE or pcm.dtype!=np.int16 or pcm.ndim!=2 or pcm.shape[1]!=2:
            raise ValueError('需要 48 kHz 双声道 PCM16 '+name)
        result[name] = pcm.astype('f8')/32768.
    return result


def wall(t, pitch, seed):
    # 碰撞后的一串板状共振。不同表面的迟滞与弯曲不同，前沿紧，随后回声逐渐拉开。
    rng = np.random.default_rng(seed)
    x = np.zeros((len(t),2))
    for when, scale, side, power, tail in [(0.,1.,0.,.88,.086), (.038,1.41,.06,.63,.061),
                                           (.112,.86,-.35,.47,.109), (.183,1.12,.52,.44,.083),
                                           (.292,.73,-.42,.37,.086), (.379,1.03,.27,.31,.075),
                                           (.487,.79,.05,.46,.103), (.624,.88,.58,.19,.098)]:
        age = np.maximum(0.,t-when*rng.uniform(.97,1.03))
        hz = pitch*scale*rng.uniform(.965,1.04)
        phi = 2*np.pi*hz*(age+.0047*(1.-np.exp(-age/.016)))
        hit = np.sin(phi)+.53*np.sin(phi*2.14)+.42*np.sin(phi*3.47)+.24*np.sin(phi*4.63)
        bite = band(rng.standard_normal(len(t)),293.,1153.)
        bite /= np.sqrt(np.mean(bite*bite))
        hit = (hit+.74*bite)*ease(age/.0027)*np.exp(-age/tail)
        theta = np.pi/4*(1.+side)
        x += power*hit[:,None]*np.array([np.cos(theta),np.sin(theta)])
    return x


def near(x, t, pitch, strength, seed, limit):
    # 压缩器只看爆声本身。左右共用一个检波包络，短窗补密度，慢窗约束回声，不追着配乐逐拍改音量。
    active = ease((t+.001)/.004)*ease((1.12-t)/.40)
    low = band(x,72,205)
    body = band(x,240,730)
    # 低音的二三次谐波延伸到窄带扬声器。直达声不经过谐波生成器。
    shapes = np.tanh(low*5.5)
    harmonics = band(.048*shapes**2-.059*shapes**3,186,894)
    reinforced = x + active[:,None]*(harmonics+.21*body+.079*wall(t,pitch,seed))
    power = np.mean(reinforced**2,axis=1)
    short = np.sqrt(np.maximum(uniform_filter1d(power,samples(.025)),0.))
    long = np.sqrt(np.maximum(uniform_filter1d(power,samples(.143)),0.))
    contour = np.maximum(short,.47*long)
    reduction = np.clip(-.29*20*np.log10(np.maximum(contour,.0001)/.121),-1.4,2.9)
    makeup = amp((strength+reduction)*active)
    hit = reinforced*makeup[:,None]
    # 四倍过采样的软拐点约束极短峰值。无反馈、无动态释放，避免尾音抽动和谐波折返。
    up = signal.resample_poly(hit,4,1,axis=0,window=('kaiser',9.4))
    peak = amp(limit)
    z = up/(peak*.968)
    clipped = peak*.968*z/(1.+abs(z)**3.4)**(1/3.4)
    down = signal.resample_poly(clipped,1,4,axis=0,window=('kaiser',9.4))
    down *= min(1.,peak/np.max(abs(down)))
    # 冲击以外精确还原原声音量，尤其是镜头接近前的飞掠。
    return x + (down-x)*active[:,None]


def mix_tracks(inputs, parameters):
    name,original,lead,body_gain,speed,crack_gain,peak,gain,pitch,seed = parameters
    direct = signal.resample_poly(inputs['血月爆响'],1000,round(1000*speed),axis=0)
    start = samples(lead)
    size = max(start+len(direct), len(inputs[original]) if original else 0)
    t = (np.arange(size)-start)/RATE
    x = np.zeros((size,2))
    if original:
        wave = inputs[original]*amp(body_gain+3.5)
        if original=='母星断层':
            # 保留完整的穿孔和负压，主裂与第二击由这里统一处理近场的余量。
            wave *= amp(np.interp(t[:len(wave)],[-.13,0.,.071,.236,.394,.48,.593,.81],
                                  [0.,-3.1,-2.4,0.,0.,-2.1,-1.4,0.]))[:,None]
        x[:len(wave)] += wave
    x[start:start+len(direct)] += direct*amp(crack_gain+3.5)
    if not original:
        x += .095*wall(t,pitch*.89,seed+271)
    y = near(x,t,pitch,gain,seed,peak)
    y[0] = 0.
    y[-1] = 0.
    if np.max(abs(y)) >= 1.:
        raise ValueError('轨道峰值超出 PCM 量程 '+name)
    # 保留设计的绝对电平，时间线上以单位增益播放。
    return np.rint(y*32767).astype('<i2')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path,help='独立 WAV 输出目录')
    parser.add_argument('--source',type=Path,help='原轨 WAV 目录，默认读资产锁')
    parser.add_argument('--check',action='store_true',help='只重建比对')
    options=parser.parse_args()
    inputs=dry_tracks(options.source)
    if not options.check:
        options.directory.mkdir(exist_ok=True,parents=True)
    for row in LAYERS:
        pcm = mix_tracks(inputs,row)
        buf=io.BytesIO()
        wavfile.write(buf,RATE,pcm)
        path=options.directory/(row[0]+'.wav')
        data=buf.getvalue()
        if options.check:
            if data!=path.read_bytes():
                raise ValueError('重建不同 '+row[0])
        else:
            path.write_bytes(data)
        print(row[0],len(pcm)/RATE,hashlib.sha256(data).hexdigest())


if __name__=='__main__':
    main()
