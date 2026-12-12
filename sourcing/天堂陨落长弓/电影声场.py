"""《天堂陨落长弓》原创音效。Python 3、NumPy、SciPy 生成 48 kHz 双声道 PCM。
用法：python 电影声场.py 输出目录 [--check]。每个文件独立播种，不读原曲或其他素材。
"""
import argparse
import hashlib
import io
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 48000
TAU = 2 * np.pi


def samples(seconds):
    return round(RATE * seconds)


def timebase(seconds):
    return np.arange(samples(seconds)) / RATE


def smooth(x):
    return .5 - .5 * np.cos(np.pi * np.clip(x, 0., 1.))


def envelope(t, *knots):
    return np.interp(t, knots[::2], knots[1::2])


def strike(t, rise, tail):
    return smooth(t / rise) * np.exp(-t / tail)


def phase(hz):
    return TAU * np.cumsum(hz) / RATE


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, (lo, hi), 'bandpass', fs=RATE, output='sos'), x, axis=0)


def unit(x):
    return x / np.sqrt(np.mean(x*x) + 1e-20)


class Field:
    def __init__(self, duration, seed):
        self.rng = np.random.default_rng(seed)
        self.mix = np.zeros((samples(duration), 2))

    def texture(self, t, low, high):
        return unit(band(self.rng.standard_normal(len(t)), low, high))

    def emit(self, at, wave, pan=0., moving=False):
        # 近处飞掠有双耳时差，低音在总线上收回中央。定点的接触声保留尖锐的前沿。
        offset = samples(at)
        start, end = max(0, -offset), min(len(wave), len(self.mix)-offset)
        if end <= start:
            return
        pan = np.clip(pan, -.99, .99)
        angle = (pan+1)*np.pi/4
        index = np.arange(len(wave)) if moving else None
        for ear, gain in enumerate((np.cos(angle), np.sin(angle))):
            branch = wave
            if moving:
                lag = np.maximum(0., pan if ear == 0 else -pan)
                branch = np.interp(index-23*lag, index, wave, left=0.)
                branch -= .4*lag*band(branch, 2700., 14500.)
            self.mix[offset+start:offset+end, ear] += (gain*branch)[start:end]

    def gust(self, at, duration, shape, colors, width=.63, pan=0.):
        # 阵风分远近三道涡流，短时调制和长时包络分开。
        t = timebase(duration)
        gain = envelope(t, *shape) * smooth(t/.001) * smooth((t[-1]-t)/.014)
        for side, level in [(0., 1.), (-.93, width), (.93, width)]:
            gust = 1 + .29*np.tanh(self.texture(t, 3, 14)) + .14*self.texture(t, 20, 80)
            cloud = sum(v*self.texture(t, lo, hi) for lo, hi, v in colors)
            self.emit(at, gain*gust*cloud*level, side+pan)

    def contact(self, at, pitch, gain, pan, body, tail, grit=.35):
        # 接触时长随物体增大。振型取非整数倍，细粒的高次模态阻尼更重。
        t = timebase(5*tail)
        dry = self.texture(t, max(80, pitch*.69), min(13900, pitch*3.6))
        edge = self.texture(t, 2700, 11900)
        attack = np.clip(.24/pitch, .00013, .0015)
        hit = (dry + .63*edge) * strike(t, attack, min(.012, tail*.36)) * grit
        for ratio, amplitude in body:
            hz = pitch * ratio * self.rng.uniform(.992, 1.008)
            if hz > 14800:
                continue
            cycle = hz * (t + .00018*(1.-np.exp(-t/.003)))
            ring = np.sin(TAU*cycle + self.rng.uniform(-.54, .54))
            hit += amplitude*ring*strike(t, attack, tail/(ratio**.51))
        self.emit(at, gain*hit*smooth((t[-1]-t)/.004), pan)

    def rubble(self, at, duration, count, pitch, level, body, tail, spread=1., pan=0.):
        # 一块硬物沿弹道落下后会回弹。相邻两次撞击同音色、同方向，间隔渐短。
        rng = self.rng
        for _ in range(count):
            age = rng.random()**1.39
            size = rng.uniform(.61, 1.71)
            note = pitch/size
            point = pan + spread*rng.uniform(-.88, .88)
            when = at + duration*age
            power = level * (.31 + .69*rng.random()) * size**.4 * (1-.63*age)
            interval = rng.uniform(.037, .173)*size
            ratio = rng.uniform(.33, .68)
            for hit in range(1+rng.integers(0, 3)):
                self.contact(when, note, power, point, body, tail*size, .94)
                when += interval
                interval *= ratio
                point *= 1.09
                power *= ratio

    def pulse(self, at, pitch, level, tail, spread=.25):
        # 压力突升，负压回摆，再带动空腔和地面。中低频粗糙度给小扬声器留轮廓。
        t = timebase(5.4*tail)
        front = t * pitch * 4.2
        push = (1-front)*np.exp(-front*.92) * smooth(t/.0011)
        pressure = self.texture(t, pitch*.85, pitch*1.83)
        fracture = self.texture(t, 111, 285) + .41*self.texture(t, 296, 635)
        wave = phase(pitch * (1 + .43*np.exp(-t/.065) + .95*np.exp(-t/.012)))
        overtones = np.sin(wave) + .3*np.sin(2.04*wave+.3) + .24*np.sin(3.08*wave+.6)
        wave = (overtones + .54*pressure) * strike(t, .005, tail)
        self.emit(at, level*(push*2.1 + wave + .7*fracture*strike(t, .002, min(.073, .46*tail))))
        for side in (-1, 1):
            response = self.texture(t, 92, 198) + .7*self.texture(t, 188, 426)
            self.emit(at+self.rng.uniform(.042, .076), level*spread*response*strike(t, .011, .79*tail), .79*side)

    def rush(self, at, radius, gain, pitch, direction, start=-.92, end=.92):
        # 以掠过耳边的瞬间为中心。风切跟着距离做多普勒偏移，声像沿远近弧线越过听者。
        t = timebase(8*radius)
        x = t/radius-3.6
        speed = x / np.sqrt(.54+x*x)
        position = start + (end-start)*(.5+.5*speed)
        near = (1/(1+1.92*x*x))**.84
        amp = smooth(t/radius)*smooth((t[-1]-t)/radius)*near
        source = timebase(11*radius)
        ragged = self.texture(source, pitch*.6, pitch*1.48)
        ragged += .53*self.texture(source, 155, 382) + .43*self.texture(source, 4100, 9300)
        # 随路程缩短和增长连续改变采样率，噪声和浅啸共享一条轨迹。
        arrival = np.cumsum(1.04-.57*speed)/RATE
        cut = np.interp(arrival, source, ragged)
        air = np.sin(phase(pitch*(1.04-.57*speed)*(1+.035*self.texture(t, 19, 77))))
        crack = np.exp(-((x-.08)/.085)**2)*self.texture(t, 480, 4100)
        self.emit(at-3.6*radius, gain*amp*(cut+.27*air+.51*crack), position*direction, True)

    def room(self, length, amount, distance=.027):
        # 离散早反射给出距离。漫反射的高频先消失，远处的低频回声到两耳的时间也不同。
        t = timebase(length)
        dry = self.mix.mean(axis=1)
        for ear in range(2):
            tail = self.texture(t, 139, 1130)*np.exp(-5.4*t/length)
            tail += .59*self.texture(t, 1200, 5170)*np.exp(-10*t/length)
            tail *= smooth((t-distance)/.073)
            for delay, gain in [(1., .77), (1.61, -.54), (2.9, .43), (4.2, .34)]:
                i = samples(delay*distance*self.rng.uniform(.935, 1.065))
                tail[i] += gain*23
            wet = signal.fftconvolve(dry, tail)[:len(dry)]
            self.mix[:, ear] += amount*np.sqrt(np.mean(dry**2))*unit(wet)

    def finish(self, tail, shape=None, carve=3.):
        t = np.arange(len(self.mix))/RATE
        mix = band(self.mix, 26, 15900)
        # 为原曲 58 秒处的高音腾出 0.7–2.6 kHz，保留冲击的低频和刮擦的高频。
        for hz, quality in [(939, 1.49), (1980, .89)]:
            b, a = signal.iirpeak(hz, quality, fs=RATE)
            mix -= (1-10**(-carve/20))*signal.lfilter(b, a, mix, axis=0)
        if shape:
            mix *= envelope(t, *shape)[:, None]
        # 两声道共用压缩曲线，保留点状瞬态。压后清除极低频并把宽度留给表面材质。
        scale = np.percentile(abs(mix), 99.25)*1.45
        mix = scale*np.tanh(mix/scale)
        mid = band(mix.mean(axis=1), 25, 16600)
        side = signal.sosfiltfilt(signal.butter(3, 120, 'highpass', fs=RATE, output='sos'),
                                  (mix[:, 0]-mix[:, 1])*.5)
        mix = np.column_stack((mid+side, mid-side))
        mix *= (smooth(t/.0005) * smooth((t[-1]-t)/tail))[:, None]
        return np.rint(mix*(32767*10**(-3.5/20)/np.max(abs(mix)))).astype('<i2')


IRON = ((1, .83), (1.47, .66), (2.33, .56), (3.81, .38), (6.57, .27), (8.38, .23))
ROCK = ((1, .79), (1.65, .48), (2.87, .45), (3.47, .31))
WOOD = ((1, .81), (2.71, .54), (4.41, .22))
GLASS = ((1, .69), (1.53, .41), (2.29, .43), (3.73, .35), (4.97, .36), (6.67, .15))


def pluck(field, at, pitch, gain, side, life, rise):
    # 同一根弦在成品显形与日出时两次出现。轻微非谐、双股拍频，拨弦位置决定泛音缺口。
    t = timebase(5*life)
    for detune in (-.002, .002):
        voice = np.zeros(len(t))
        bend = t + .00053*(1-np.exp(-t/.027)) + .000024*np.sin(27*t)
        for partial in range(1, 15):
            hz = pitch * partial * (1+detune+partial**2*.000068)
            if hz > 13700:
                break
            weight = np.sin(.27*np.pi*partial) / partial**1.3
            voice += weight*np.sin(TAU*hz*bend)*strike(t, rise, life/(partial**.66))
        edge = field.texture(t, 1600, 6000) * strike(t, rise*.36, .015)
        field.emit(at, gain*(voice+.14*edge), side+detune*74)


def forge():
    field = Field(2.87, 531402)
    # 保留原有铁砧。与装配.ts 的 latch 同步，五对弧臂、七股丝线，最后是中央锁扣。
    field.contact(.12, 109, .84, -.12, WOOD, .053, .76)
    field.contact(.129, 241, .39, .16, IRON, .102, .71)
    field.contact(.76, 182, .43, .17, WOOD, .053)
    for i, pitch in enumerate((241, 209, 182, 153, 128)):
        for half in (0, 1):
            at = .90+i*.134+half*.068
            pan = .43-.21*i-.106*half
            gain = (.57-.16*half)*(1.+.105*i)
            field.contact(at, pitch*(1.+.069*half), gain, pan, WOOD, .046, .79)
            field.contact(at+.005, pitch*2.18, gain*.54, pan, IRON, .077, .71)
            field.contact(at+.027, pitch*3.42, gain*.25, pan, IRON, .039)
    for k in range(7):
        at = 1.57+k*.081
        field.contact(at, 529+88*k, .279+.019*k, .51, IRON, .051, 1.04)
        field.contact(at+.005, 203+12*k, .389-.017*k, .27, WOOD, .032, .63)
    field.pulse(2.17, 71, .71, .108)
    field.contact(2.17, 119, .84, -.17, WOOD, .057, .81)
    field.contact(2.186, 401, .36, .13, IRON, .143, .63)
    field.rush(2.721, .066, .37, 248, 1)
    field.room(.57, .23, .012)
    return field.finish(.082)


def canopy():
    field = Field(3.10, 315729)
    # 5.45 秒起先亮弦上三音，7.65 秒提示框收起前，树叶已在画外受风。
    field.pulse(0., 76, .29, .14)
    for at, freq, side, strength in [(.148, 392., -.31, .88), (.28, 587.33, .11, .67), (.469, 783.99, .47, .47)]:
        pluck(field, at, freq, strength, side, .56, .0049)
    field.rubble(.06, .81, 17, 2270, .057, GLASS, .058)
    field.gust(1.32, 1.78, [0,0, .26,.13, .63,.48, .92,.37, 1.19,1., 1.43,.58, 1.78,0],
               [(173,359,.148), (398,895,.09), (1420,2980,.061), (4780,11100,.042)], .86)
    for _ in range(62):
        at = field.rng.uniform(1.66, 3.02)
        t = timebase(field.rng.uniform(.037, .132))
        leaf = field.texture(t, 3520, 8840) + .53*field.texture(t, 1470, 3750)
        field.emit(at, .061*leaf*np.sin(np.pi*t/t[-1])**3, field.rng.uniform(-1, 1))
    field.rush(2.453, .103, .134, 352, -1)
    pluck(field, 2.518, 196., .29, -.28, .37, .031)
    field.room(1.49, .43)
    return field.finish(.21, carve=1.1)


def climb():
    field = Field(3.48, 234892)
    # 树下是短、密、近的击风。0.78 秒后掠过水汽，1.30 秒冲出之后只留低压和短促的擦身声。
    field.pulse(0., 61, .93, .151)
    field.contact(.004, 191, .38, .081, WOOD, .046, 1.34)
    field.contact(.015, 571, .26, -.24, IRON, .059)
    field.gust(0., .63, [0,0, .011,1, .097,.74, .224,.42, .31,.68, .63,0],
               [(63,156,.37), (182,474,.28), (3310,9490,.18)], .71)
    for at, speed, pitch, direction in [(.084,.046,462,1), (.206,.04,791,-1), (.313,.035,563,1), (.391,.029,844,-1)]:
        field.rush(at, speed, .287, pitch, direction)
    field.gust(.38, .671, [0,0, .127,.46, .295,.66, .39,1., .443,.72, .61,.11, .671,0],
               [(53,147,.226), (199,491,.217), (720,1890,.071), (6200,11900,.13)], .87)
    field.pulse(.78, 65, .91, .125)
    field.rush(.78, .046, .35, 390, 1)
    field.gust(1.058, .79, [0,0, .115,.24, .222,.95, .244,1, .397,.28, .79,0],
               [(65,163,.235), (251,612,.14), (1400,3510,.036), (3900,12100,.077)], .91)
    field.pulse(1.296, 53, .94, .154)
    field.rush(1.278, .062, .36, 322, -1)
    # 越过云顶后，越靠近外壳，短促边界压力到达的间隔越短。
    field.gust(1.48, 2., [0,0, .28,.38, .59,.19, 1.15,.34, 1.46,.69, 1.64,.91, 1.826,1., 2.,0],
               [(54,147,.172), (161,360,.087), (388,831,.078), (3100,9950,.031)], .44)
    for i, at in enumerate((1.907, 2.429, 2.772, 3.004, 3.161, 3.27, 3.345)):
        field.rush(at, .079*.824**i, .126+.024*i, 379+41*i, (-1)**i)
    field.room(.67, .24, .022)
    return field.finish(.114, [0,1, .52,1, .8,1.12, 1.3,1.17, 1.72,.61, 2.08,.58, 3.15,1.04, 3.38,1.14])


def fracture(field, at, duration, level, pitch, number):
    # 每条裂缝各自起裂、加速、偏转，壳层越薄，边沿的尖响越密。
    for i in range(number):
        seed = at + duration*field.rng.uniform(0, .54)
        origin = field.rng.uniform(-.74, .74)
        speed = field.rng.uniform(.32, .52)
        for j in range(11):
            u = j/11
            width = field.rng.uniform(.56, 1.47)
            when = seed + duration*speed*(1-(1-u)**1.66)
            center = pitch*width*(1.37-.71*u)
            field.contact(when, center, level*field.rng.uniform(.36, 1.1), origin*(.6+.71*u),
                          ROCK, .016*width, 1.17)


def rupture():
    field = Field(3.08, 87991)
    # 18.13 秒先穿孔，18.35–18.46 秒切断反射。18.50 秒给原曲高音留下中间声部。
    field.contact(0., 469, .75, -.06, GLASS, .042, 1.43)
    field.pulse(.002, 98, .67, .047)
    fracture(field, .008, .092, .163, 669, 4)
    field.rubble(.01, .132, 21, 1680, .128, GLASS, .023)
    field.gust(.068, .17, [0,0, .083,.36, .126,1, .17,0],
               [(81,189,.28), (275,627,.133), (5000,9500,.069)], .43)
    field.pulse(.37, 46., 1.37, .272)
    field.pulse(.441, 84., .45, .104)
    field.gust(.37, .645, [0,0, .004,1., .074,.69, .203,.26, .34,.16, .506,.29, .645,0],
               [(55,140,.36), (158,418,.24), (354,726,.13), (4860,9600,.096)])
    fracture(field, .383, .217, .161, 349, 5)
    field.rubble(.375, .246, 33, 1620, .104, ROCK, .021)
    field.rush(.541, .054, .204, 491, 1)
    field.rush(.64, .048, .173, 754, -1)
    # 原曲低音约在 18.97 秒回来。内核坠落比首裂迟半秒，以两个不同尺度的共振打穿尾音。
    field.pulse(.85, 35., 1.66, .44, .42)
    field.pulse(.953, 67., .98, .27)
    field.gust(.85, 2.21, [0,0, .011,1, .086,.87, .216,.65, .37,.76, .55,.38, .68,.49, .99,.26, 1.38,.14, 2.21,0],
               [(34,96,.52), (102,177,.34), (211,444,.31), (478,850,.147), (3640,9100,.084)], .69)
    fracture(field, .857, .74, .209, 244, 11)
    field.rubble(.877, .481, 47, 1862, .081, GLASS, .047)
    field.rubble(1.102, 1.39, 63, 511, .16, ROCK, .029)
    field.rubble(1.27, 1.1, 21, 141, .201, ROCK, .043)
    field.room(2.24, .44, .046)
    return field.finish(.41, [0,1.91, .132,1.63, .19,1.02, .22,0, .367,0, .37,1.06, .7,.84, .85,1.18,
                              1.42,.89, 1.75,.75, 2.52,.53, 3.08,.43], 6.5)


def scatter():
    field = Field(2.13, 211093)
    # 壳层不同位置先后碎开，近处前锋只有几道，后排在声场两缘展开。19.35 秒起。
    for i in range(41):
        at = .092 + field.rng.random()**.91 * 1.87
        direction = field.rng.choice([-1, 1])
        start = field.rng.uniform(-.95, .38)
        end = field.rng.uniform(max(start+.16, .37), .98)
        field.rush(at, field.rng.uniform(.022, .073), field.rng.uniform(.016, .063),
                   field.rng.uniform(397, 1740), direction, start, end)
    for at, rad, gain, pitch, direction, start, end in [
        (.102, .057, .39, 729, -1, -.77, .96), (.259, .045, .44, 410, 1, -.49, .879),
        (.491, .035, .34, 1024, -1, .13, .96), (.791, .049, .62, 289, -1, -.96, .9),
        (1.177, .037, .48, 577, 1, -.95, .95), (1.465, .029, .36, 759, -1, -.46, .84),
        (1.626, .062, .54, 218, 1, -.83, .94),
    ]:
        field.rush(at, rad, gain, pitch, direction, start, end)
        field.contact(at+.008, pitch, gain*.33, direction*.56, ROCK, .014, 1.27)
    field.room(.77, .24)
    return field.finish(.33)


def descent(field, pitch, direction):
    # 距地面始终只留一个急降声源。每轨从命中前 400 毫秒开始，急降在接触前刹住。
    field.rush(.316, .044, .49, pitch, direction, -.784, .31)
    field.gust(.012, .375, [0,0, .113,.18, .245,.56, .324,1., .375,0],
               [(67,153,.29), (179,423,.167), (630,1380,.086), (3320,9600,.068)], .33)


def basalt():
    field = Field(2.59, 493117)
    descent(field, 341, -1)
    field.pulse(.40, 47, 1.23, .232, .28)
    field.pulse(.53, 76, .71, .174, .26)
    fracture(field, .402, .274, .18, 311, 8)
    field.rubble(.403, .287, 46, 520, .183, ROCK, .019)
    field.rubble(.69, 1.34, 69, 245, .169, ROCK, .023)
    field.gust(.407, 1.87, [0,0, .02,1., .18,.58, .44,.86, .65,.399, .91,.56, 1.46,.27, 1.87,0],
               [(49,109,.38), (110,278,.315), (360,806,.177), (3110,8810,.093)], .57)
    # 岩顶先断，熔岩在下方翻涌，汽泡在近处破裂，长的泄压声接原版岩浆底声。
    for _ in range(71):
        t = timebase(.129)
        pitch = field.rng.uniform(107, 352)
        layer = np.sin(phase(pitch*(1+.69*smooth(t/.024))))*strike(t, .0017, .013)
        pop = field.texture(t, 389, 1137)*strike(t, .0013, .01)
        steam = field.texture(t, 3900, 12100)*strike(t, .005, .024)
        at = field.rng.uniform(.715, 2.22)
        field.emit(at, (layer+.57*pop+.33*steam)*field.rng.uniform(.059, .184), field.rng.uniform(-.97, .97))
    field.gust(.831, 1.754, [0,0, .114,.89, .32,.73, .454,1., .73,.31, .97,.61, 1.754,0],
               [(129,279,.092), (487,920,.08), (2110,4530,.059), (5340,10750,.075)], .77)
    field.room(1.48, .355, .024)
    return field.finish(.28)


def orbit():
    field = Field(3.25, 191607)
    # 26.10 秒起。全环的几道风在远处掠过，贴近外岛后只留镜头跟随的同一股气流。
    for at, span, gain, pitch, side in [(.263,.061,.147,612,1), (.501,.044,.226,786,-1),
                                        (.872,.038,.23,461,1), (1.063,.03,.171,736,-1)]:
        field.rush(at, span, gain, pitch, side)
    t = timebase(3.25)
    distance = envelope(t, 0,0, .371,.17, .783,.46, 1.054,1., 1.307,.47,
                        1.623,.31, 1.918,.69, 2.113,.91, 2.441,.38, 2.718,.23, 3.031,.79, 3.25,0)
    for side in (-1, 1):
        wind = .154*field.texture(t, 98, 241) + .107*field.texture(t, 290, 675)
        wind += .056*field.texture(t, 1640, 4130) + .032*field.texture(t, 5140, 10830)
        width = .83-.71*smooth((t-.81)/1.74)
        pan = side*width+.27*np.sin(t*4.7)*smooth(t/2.)
        field.emit(0., wind*distance*(.93+.23*field.texture(t, 7, 14)), pan, True)
    field.rush(2.064, .109, .211, 319, 1, -.57, .22)
    field.room(.93, .28)
    return field.finish(.121)


def hollow():
    field = Field(2.60, 890751)
    descent(field, 609, 1)
    field.pulse(.40, 38., 1.31, .29, .37)
    field.contact(.405, 168., .79, -.19, ROCK, .078, .93)
    fracture(field, .412, .261, .231, 688, 6)
    field.rubble(.427, .471, 41, 993, .144, ROCK, .035)
    field.rubble(.473, .71, 34, 218, .219, ROCK, .031)
    field.gust(.403, 1.705, [0,0, .013,1., .124,.66, .231,.31, .62,.17, .728,.35, 1.,.16, 1.705,0],
               [(34,73,.461), (85,183,.31), (223,499,.148), (510,813,.107), (3900,9110,.108)], .52)
    # 岛内空洞扩张，延迟的破裂声一组比一组低。左右两侧只响一次远场反射。
    for at, pitch, side, level in [(.633, 170, -.84, .55), (.88, 121, .78, .49), (1.131, 92, -.22, .47)]:
        field.contact(at, pitch, level, side, ROCK, .19, .47)
        field.rubble(at, .207, 12, 1.77*pitch, .19, ROCK, .028, .31, side)
    field.pulse(1.126, 49, .47, .287, .52)
    field.room(2.18, .72, .077)
    return field.finish(.31, [0,1, .68,1, .777,.79, .91,1., 1.451,.93, 2.6,.68])


def crystal():
    field = Field(2.59, 377076)
    descent(field, 467., -1)
    field.pulse(.40, 62., 1.1, .132, .47)
    field.pulse(.486, 43., .88, .233, .28)
    fracture(field, .405, .19, .147, 698, 6)
    field.rubble(.401, .426, 43, 1318, .166, GLASS, .058)
    field.rubble(.498, .76, 42, 413, .144, ROCK, .029)
    field.gust(.403, 1.244, [0,0, .009,1, .095,.69, .24,.47, .391,.31, .62,.56, 1.244,0],
               [(61,151,.31), (211,514,.21), (660,1140,.087), (2960,7080,.139), (8750,12410,.058)], .81)
    # 重块先掉，碎裂的空心晶片随后从高到低向两边落下。风从两组碎片中间穿过。
    for i in range(4):
        field.rubble(.664+i*.188, .447, 16, 2320*.779**i, .098, GLASS, .079, .46, (-1)**i*.52)
    field.gust(.77, 1.583, [0,0, .28,.41, .44,.94, .62,.72, .98,.39, 1.583,0],
               [(182,316,.116), (431,723,.097), (3410,9140,.057)], .92)
    field.room(1.73, .47, .046)
    return field.finish(.328, carve=3.9)


def earth():
    field = Field(3.27, 910539)
    descent(field, 265., 1)
    field.pulse(.40, 43, 1.39, .329, .39)
    field.pulse(.509, 76, .75, .173, .47)
    field.pulse(.897, 38, .78, .343, .52)
    field.gust(.401, 2.467, [0,0, .01,1., .114,.81, .221,.54, .443,.42, .527,.67, .77,.44,
                            .97,.31, 1.36,.28, 1.75,.17, 2.14,.057, 2.467,0],
               [(36,97,.48), (102,237,.361), (289,593,.227), (643,1231,.114), (2417,7320,.112)], .66)
    fracture(field, .404, .443, .192, 284, 9)
    field.rubble(.41, .257, 45, 332, .178, ROCK, .026)
    field.rubble(.659, 1.678, 93, 138, .29, ROCK, .039)
    # 根系折断，几块重石先后撞上山壁，土粒和石屑才倾泻到近地。
    for at, side, pitch, level in [(.479, -.54, 172, .4), (.553, .76, 279, .44), (.841, -.79, 211, .52),
                                    (1.209, .72, 133, .43), (1.526, -.47, 184, .31), (1.788, .31, 162, .26)]:
        field.contact(at, pitch, level, side, WOOD, .058, 1.13)
        field.rubble(at+.009, .127, 11, pitch*1.87, level*.41, WOOD, .031, .27, side)
    field.rubble(.871, 1.388, 88, 1171, .13, ROCK, .016)
    field.gust(.743, 2.312, [0,0, .127,.61, .33,.47, .562,.93, .893,.38, 1.052,.59, 1.514,.221, 2.312,0],
               [(122,269,.167), (330,712,.124), (1100,2390,.077), (4230,8980,.061)], .78)
    field.room(1.71, .42, .039)
    return field.finish(.52, [0,1, 1.85,1, 2.51,.8, 2.848,.39, 3.27,0])


def dawn():
    field = Field(5.10, 572591)
    # 39.40 秒从狭窄的岩底余振抬头。沿用母星断层的振型，让最后几枚壳块从近到远消失。
    field.gust(0., 1.376, [0,0, .12,.73, .33,.88, .59,.42, .78,.59, 1.376,0],
               [(49,114,.117), (174,318,.081), (427,819,.048)], .12)
    for at, side, pitch, gain in [(.186, -.33, 244, .23), (.427, .37, 349, .157),
                                  (.81, -.68, 482, .15), (1.346, .73, 691, .098), (1.686, -.71, 993, .071)]:
        field.contact(at, pitch, gain, side, ROCK, .072, .97)
        field.rubble(at+.011, .147, 9, pitch*2.17, gain*.37, GLASS, .059, .23, side)
    # 开篇的三音由低八度缓起，日面完全露出后再让左右空气包住最后的高音。
    for at, pitch, side, gain in [(.493, 196., -.17, .273), (1.043, 293.66, .139, .184),
                                   (1.663, 392., -.36, .423), (1.873, 587.33, .16, .267), (2.181, 783.99, .46, .178)]:
        pluck(field, at, pitch, gain, side, .736, .067)
    field.gust(.789, 4.31, [0,0, .578,.439, .891,.576, 1.47,.89, 1.881,.649, 2.59,.783,
                           3.259,.373, 3.62,.46, 4.31,0],
               [(123,289,.073), (390,861,.049), (1080,2278,.022), (3490,8130,.017)], .95)
    for _ in range(52):
        t = timebase(field.rng.uniform(.067, .186))
        at = field.rng.uniform(1.77, 4.61)
        leaves = field.texture(t, 3640, 8710) + .42*field.texture(t, 1750, 3580)
        field.emit(at, leaves*np.sin(np.pi*t/t[-1])**4*field.rng.uniform(.007, .022), field.rng.uniform(-1, 1))
    field.room(2.31, .65, .051)
    return field.finish(.53, carve=.59)


def tracks():
    yield '铸台合扣', forge()
    yield '弦光过林', canopy()
    yield '掠树破云', climb()
    yield '母星断层', rupture()
    yield '裂隙分流', scatter()
    yield '岩顶泄压', basalt()
    yield '外环俯冲', orbit()
    yield '空岛回震', hollow()
    yield '晶层倾泻', crystal()
    yield '山林塌陷', earth()
    yield '日照林梢', dawn()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='WAV 文件所在目录')
    parser.add_argument('--check', action='store_true', help='仅在内存重建并逐字节核对')
    args = parser.parse_args()
    if not args.check:
        args.directory.mkdir(parents=True, exist_ok=True)
    for name, pcm in tracks():
        path = args.directory / (name+'.wav')
        buffer = io.BytesIO()
        wavfile.write(buffer, RATE, pcm)
        data = buffer.getvalue()
        if args.check:
            if data != path.read_bytes():
                raise ValueError('重建结果与文件不同 ' + name)
        else:
            path.write_bytes(data)
        print(name, len(pcm)/RATE, hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
