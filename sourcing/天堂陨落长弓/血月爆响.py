"""血月破口的直达声、空腔反射和内核第二击，配合《母星断层》使用。
Python 3、NumPy、SciPy。指定输出目录，传 --check 时逐字节核对而不改文件。
"""
import argparse
import hashlib
import io
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d

RATE = 48000
TAU = 2*np.pi


def count(seconds):
    return round(RATE*seconds)


def clock(duration):
    return np.arange(count(duration))/RATE


def ramp(x):
    return .5-.5*np.cos(np.pi*np.clip(x, 0., 1.))


def band(x, lo, hi, order=2):
    taps = signal.butter(order, [lo, hi], fs=RATE, output='sos', btype='bandpass')
    return signal.sosfilt(taps, x, axis=0)


def strike(t, rise, decay):
    return ramp(t/rise)*np.exp(-t/decay)


def unit(x):
    return x/np.sqrt(1e-18+np.mean(x*x))


def burst():
    rng = np.random.default_rng(865238)
    mix = np.zeros((count(2.46), 2))

    def place(at, sound, gain, pan):
        start = count(at)
        size = min(len(sound), len(mix)-start)
        angle = (1+pan)*np.pi/4
        mix[start:start+size] += (gain*sound[:size, None])*np.array([np.cos(angle), np.sin(angle)])

    def fiber(t, lo, hi, order=2):
        return unit(band(rng.standard_normal(len(t)), lo, hi, order))

    def cleave(at, level, pan, pitch, decay, color):
        # 破口边缘从硬脆到钝厚，短压力脉冲激发角砾的非整数倍共鸣。
        t = clock(6*decay)
        scale = t*pitch*3.2
        edge = (1-1.41*scale)*np.exp(-scale)*ramp(t/.00015)
        tone = np.zeros_like(t)
        for ratio, power in ((1.,.73), (1.81,.56), (2.41,.48), (3.74,.41), (5.26,.25)):
            hz = pitch*ratio*rng.uniform(.969, 1.031)
            wave = TAU*hz*(t+.00021*(1-np.exp(-t/.0017)))
            tone += power*np.sin(wave)*strike(t, .00032, decay/ratio**.58)
        split = fiber(t, 1220, 2520, 3) + .32*fiber(t, 2620, 4290)
        body = .71*fiber(t, 260, 695) + .64*fiber(t, 96, 253)
        crack = 2.3*edge + .64*tone + color*split*strike(t, .00028, decay*.62)
        place(at, crack+body*strike(t, .00081, decay), level, pan)

    def chamber(at, level, pan, pitch, decay, edge):
        # 波前形成的短促负压回摆与三组有阻尼的壳腔共振。第一轮激发短，第二轮拖得更长。
        t = clock(5.8*decay)
        speed = pitch*(1 + .27*np.exp(-t/.081) + .88*np.exp(-t/.012))
        angle = TAU/RATE*np.cumsum(speed)
        wall = np.sin(angle) + .58*np.sin(2.094*angle+.2) + .37*np.sin(3.23*angle+.31)
        wall += .53*fiber(t, pitch*.82, pitch*1.61)
        rubble = fiber(t, 141, 302) + .91*fiber(t, 347, 708) + .27*fiber(t, 1180, 1730)
        speedup = np.minimum(1., .86+.34*fiber(t, 12, 48))
        front = t*pitch*3.4
        pull = (1-front)*np.exp(-front*.87)*ramp(t/.00048)
        boom = 2.31*pull + wall*strike(t,.0034,decay)
        boom += edge*speedup*rubble*strike(t, .0011, decay*.61)
        place(at, boom, level, pan)

    def breakfront(at, power, size):
        # 分散开裂沿厚壳向两边传播。头 70 毫秒可以在手机通带内听见，避开原曲的 990 Hz。
        chamber(at, 1.17*power, 0., 104/size, .117*size, 1.26)
        chamber(at+.031, .54*power, -.11, 145/size, .088*size, 1.17)
        cleave(at+.0007, 1.11*power, -.074, 511/size, .042*size, 1.53)
        cleave(at+.0131, .77*power, .17, 672/size, .031*size, 1.48)
        cleave(at+.0314, .92*power, -.13, 361/size, .054*size, 1.6)
        for k in range(27):
            u = (k+rng.random())/27
            direction = (-1)**k
            when = at + size*(.007+.171*u**1.35)
            pan = direction*(.19+u*.67)
            level = power*rng.uniform(.22,.61)*(1-.71*u)
            cleave(when, level, pan, rng.uniform(248, 849)/size, rng.uniform(.009,.033), 1.28)
        # 近场反射先窄后宽，前一层余响落下才有下一层，避免持续一整片风声。
        for delay, level, pan, pitch in [(.087,.51,.62,183), (.138,.45,-.76,151), (.224,.36,.82,118), (.317,.26,-.61,107)]:
            chamber(at+delay*size, power*level, pan, pitch/size, .052*size, .87)
            cleave(at+delay*size+.004, .65*power*level, pan, 361/size, .032*size, .65)

    breakfront(0., 1., 1.)
    # 0.48 秒后原曲低音回来。内核失稳的音高更低，带出两侧更远的低沉回震。
    breakfront(.48, .86, 1.34)
    for at, level, side, pitch in ((.793,.52,.44,132), (.951,.44,-.52,119),
                                   (1.128,.31,.63,102), (1.389,.17,-.78,88), (1.711,.09,.67,81)):
        chamber(at, level, side, pitch, .119, .64)
        for i in range(5):
            cleave(at+rng.uniform(.003, .057), level*.39, side, rng.uniform(219, 515), .032, .41)

    # 远处漫反射只保留低中频。延迟分开，壳腔深处的回声逐级变暗。
    direct = mix.mean(axis=1)
    for ear in range(2):
        t = clock(.837)
        response = np.zeros_like(t)
        for delay, length, gain in [(.057,.052,.59), (.174,.064,.51), (.325,.093,.33), (.578,.116,.18)]:
            age = np.maximum(0., t-delay-rng.uniform(0., .012))
            response += gain*fiber(t, 127, 823)*strike(age, .012, length)
        wet = signal.fftconvolve(direct, response)[:len(direct)]
        mix[:, ear] += .28*np.sqrt(np.mean(direct**2))*unit(wet)

    # 共同的先行包络控制尖峰，双耳电平差保留。限制过亮的高频，同时给旋律基频留位置。
    mix = band(mix, 67, 4980, 3)
    cap = np.percentile(abs(mix), 99.6)*1.25
    mix = cap*np.tanh(mix/cap)
    for center, width, db in [(980,3.3,-5.6), (1700,1.52,3.2)]:
        b, a = signal.iirpeak(center, width, fs=RATE)
        mix += (10**(db/20)-1)*signal.lfilter(b,a,mix,axis=0)
    mix = band(mix, 55, 5150)
    mid, side = mix.mean(axis=1), .5*(mix[:,0]-mix[:,1])
    side = signal.sosfiltfilt(signal.butter(3, 213, 'highpass', fs=RATE, output='sos'), side)
    mix = np.column_stack((mid+side, mid-side))
    crest = maximum_filter1d(np.max(abs(mix),axis=1), count(.027))
    control = np.minimum(1., np.percentile(crest, 76)/np.maximum(crest, 1e-15))**.68
    window = np.hanning(count(.008)+1)
    mix *= np.convolve(control, window/window.sum(), 'same')[:,None]
    t = np.arange(len(mix))/RATE
    mix *= (ramp(t/.00036)*ramp((t[-1]-t)/.29))[:,None]
    # 短时共振放在 80–220 Hz。第二次壳体响应迟 6 毫秒，音高再低一档。
    def thud(delay, pitch):
        age = np.maximum(0., t-delay)
        pressure = np.zeros(len(age))
        for ratio, bend, power, tail in [(1.,.4,1.,.063), (1.51,.17,.57,.06), (2.38,.12,.19,.043)]:
            phase = TAU*ratio*pitch*(age+bend*.017*(1-np.exp(-age/.017)))
            pressure += power*np.sin(phase)*np.exp(-age/tail)
        return pressure*ramp(age/.002)

    mix *= 10**(-3.5/20)/np.max(abs(mix))
    mix += (.214*thud(0.,105.)+.141*thud(.486,105./1.17))[:,None]
    over = np.maximum(0., abs(mix)-.535)
    mix = np.sign(mix)*(np.minimum(abs(mix),.535) + .134*np.tanh(over/.134))
    # 与低频轨同拍的最前沿略收，两者相差一两毫秒时也给叠加保留空间。
    mix *= (.875+.125*ramp((t-.013)/.011))[:,None]
    mix *= ramp((t[-1]-t)/.021)[:,None]
    return np.rint(mix*(32767*10**(-3.5/20)/np.max(abs(mix)))).astype('<i2')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--check', action='store_true')
    options = parser.parse_args()
    path = options.directory/'血月爆响.wav'
    buffer = io.BytesIO()
    pcm = burst()
    wavfile.write(buffer, RATE, pcm)
    data = buffer.getvalue()
    if options.check:
        if path.read_bytes() != data:
            raise ValueError('重建结果与文件不同 ' + path.name)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    print(path.name, len(pcm)/RATE, hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
