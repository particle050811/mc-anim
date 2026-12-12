"""天陨镜头原创音景。用 Python 3、NumPy、SciPy 在指定目录生成 48 kHz 立体声 PCM。
每一轨单独指定种子。传 --check 时只在内存中重建并与既有 WAV 对比。
"""
import hashlib
import io
from pathlib import Path
import argparse

import numpy as np
from scipy import signal
from scipy.io import wavfile

RATE = 48000


def samples(seconds):
    return round(seconds * RATE)


def clock(seconds):
    return np.arange(samples(seconds)) / RATE


def curve(t, *points):
    return np.interp(t, points[::2], points[1::2])


def ramp(x):
    return .5 - .5 * np.cos(np.pi * np.clip(x, 0, 1))


def decay(t, attack, sustain):
    return ramp(t / attack) * np.exp(-t / sustain)


def unit(x):
    return x / np.sqrt(np.mean(x ** 2) + 1e-15)


def band(x, low, high):
    sos = signal.butter(2, [low, high], btype="bandpass", fs=RATE, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def angle(freq):
    return 2 * np.pi / RATE * np.cumsum(freq)


def drive(x, amount):
    return np.tanh(amount * x) / amount


class Scene:
    def __init__(self, seconds, seed):
        self.rng = np.random.default_rng(seed)
        self.bus = np.zeros((samples(seconds), 2))

    def add(self, start, wave, pan=0.):
        offset = samples(start)
        a, b = max(0, -offset), min(len(wave), len(self.bus) - offset)
        if b <= a:
            return
        theta = (np.asarray(pan) + 1) * np.pi / 4
        gains = np.stack((np.cos(theta), np.sin(theta)), axis=-1) * np.sqrt(2)
        self.bus[offset+a:offset+b] += (wave[:, None] * gains)[a:b]

    def texture(self, t, low, high):
        return unit(band(self.rng.standard_normal(t.shape), low, high))

    def breeze(self, start, length, bands, shape, pan=0., width=.42):
        t = clock(length)
        envelope = curve(t, *shape)
        for side, gain in [(0., 1.), (-1., width), (1., width)]:
            wav = sum(level * self.texture(t, lo, hi) for lo, hi, level in bands)
            gusts = .96 + .18 * np.tanh(self.texture(t, 3, 12))
            self.add(start, envelope * wav * gain * gusts, np.clip(pan + side * .87, -.98, .98))

    def passby(self, when, radius, level, freq, direction, color=1.):
        # 远近距离的变化决定包络与音高。中心加宽气流，边缘保留一点细长的风切。
        t = clock(6 * radius)
        x = t / radius - 2.6
        speed = x / np.sqrt(x ** 2 + .32)
        loud = np.maximum(0., 1 / (1 + x ** 2 * 1.8) - .058)
        loud *= ramp(t/(radius*.6)) * ramp((t[-1]-t)/radius)
        phase = angle(freq * (1.04 - .55 * speed) * (1 + .024 * self.texture(t, 7, 48)))
        flutter = .72 + .25 * np.tanh(self.texture(t, 7, 42))
        whistle = np.sin(phase) + .39 * np.sin(phase*2.013) + .19 * np.sin(phase*3.1)
        gust = self.texture(t, .42*freq, 1.42*freq) + color * .34 * self.texture(t, 3800, 9200)
        wav = .45 * whistle * flutter + gust + .52 * self.texture(t, 100, 420)
        self.add(when-2.6*radius, wav * loud * level, direction * .92 * speed)

    def shock(self, when, level, freq, sustain):
        t = clock(sustain * 6)
        phase = angle(freq * (1 + .31 * np.exp(-t/.075) + 2.7 * np.exp(-t/.011)))
        pulse = (np.sin(phase) + .49 * np.sin(phase*2.005+.37)
                 + .29 * np.sin(phase*3.023+.4) + .22 * np.sin(phase*5.07+.5))
        # 压力波前缘带一簇非谐共振，保留中频的敲击感。
        thump = .63 * self.texture(t, 85, 260) + .42 * self.texture(t, 230, 590)
        self.add(when, level * drive(pulse, .82) * decay(t, .004, sustain))
        self.add(when, level * thump * decay(t, .0016, .066))

    def chips(self, start, length, count, level, base, sustain, pan=0., spread=.9):
        # 裂片的几何尺度同时控制共振、衰减和散射时刻。
        rng = self.rng
        for _ in range(count):
            u = rng.random() ** 1.55
            size = rng.uniform(.62, 1.52)
            freq = base / size * rng.uniform(.78, 1.28)
            tau = sustain * size * rng.uniform(.6, 1.38)
            t = clock(6*tau)
            phase = angle(freq * (1 + .17*np.exp(-t/.0024) - rng.uniform(.01,.18)*t/(6*tau)))
            tone = sum(np.sin(phase * ratio + rng.uniform(-np.pi,np.pi))*weight
                       for ratio, weight in [(1., 1.), (1.459, .72), (2.46, .56), (3.17, .4)]
                       if ratio*freq < 12000)
            noise = self.texture(t, freq * .65, min(13200, freq*3.4))
            wave = .61 * tone * decay(t, .00049, tau) + 1.18 * noise * decay(t, .00025, tau*.39)
            self.add(start+u*length, wave * level * rng.uniform(.27,1.2) * (1-.66*u),
                     np.clip(pan + rng.uniform(-spread, spread), -.99, .99))

    def space(self, decay_sec, mix):
        # 混响用两条不同的合成脉冲。先是稀疏反射，继而高频先于低频消失。
        t = clock(decay_sec)
        mid = self.bus.mean(axis=1)
        for side in range(2):
            impulse = ((self.texture(t, 108, 980) * np.exp(-6*t/decay_sec)
                        + .54*self.texture(t, 1100, 4900) * np.exp(-11*t/decay_sec))
                       * ramp((t-.028)/.042))
            for sec, amp in [(.017, .36), (.044, -.21), (.082, .32), (.125, .24)]:
                impulse[samples(sec+self.rng.uniform(-.005,.005))] += amp * 42
            wet = signal.fftconvolve(mid, impulse)[:len(mid)]
            self.bus[:,side] += wet * mix * np.sqrt(np.mean(mid**2) / np.mean(wet**2))

    def finish(self, fade, strength, duck=None):
        x = self.bus
        # 留出人声和旋律的主要高音，低频收中，兼容单声道外放。
        for f, q, db in [(970, 1.08, -3.), (2180, .72, -3.8)]:
            b, a = signal.iirpeak(f, q, fs=RATE)
            x -= (1-10**(db/20))*signal.lfilter(b, a, x, axis=0)
        side = (x[:,0] - x[:,1]) * .5
        mono_bass = signal.sosfilt(signal.butter(2, 108, fs=RATE, output="sos"), side)
        x[:,0] -= mono_bass
        x[:,1] += mono_bass
        x = band(x, 26, 15800)
        t = np.arange(len(x))/RATE
        pad = ramp(t/.0008) * ramp((t[-1]-t)/fade)
        if duck is not None:
            pad *= curve(t, *duck)
        x = drive(unit(x), strength) * pad[:,None]
        x = band(x, 24, 15500)
        x *= (ramp(t/.0003) * ramp((t[-1]-t)/.008))[:,None]
        return np.rint(x * (32767 * 10**(-3.5/20) / np.max(abs(x)))).astype("<i2")


def flight():
    s = Scene(3.45, 134)
    s.shock(0., .41, 76, .088)
    s.chips(.003,.052,15,.066,954,.012)
    s.breeze(0., .61, [(64,200,.22),(187,680,.18),(1730,9000,.062)],
             [0,0,.011,.93,.073,.87,.24,.5,.59,0])
    for t, level, freq, direction in [(.064,.18,720,-1),(.178,.132,475,1),(.289,.136,394,-1),(.388,.145,632,1)]:
        s.passby(t,.043,level,freq,direction)
        s.chips(t,.068,12,.025,1430,.009,pan=direction*.58,spread=.32)
    s.breeze(.263,1.45,[(49,146,.19),(176,344,.138),(420,830,.051),(4500,9500,.022)],
             [0,0,.125,.47,.168,1.,.35,.69,.68,.22,.9,.42,1.125,.68,1.17,1.,1.28,.24,1.45,0])
    s.passby(.46,.121,.087,315,-1,.24)
    # 先从薄云中冲出，再掠过贴着箭羽的机位。两次气流在不同方向拉开。
    s.passby(.808,.078,.119,405,-1,.77)
    s.shock(.813,.275,72,.128)
    s.breeze(.715,.56,[(97,374,.118),(1260,4320,.042),(4880,10240,.021)],
             [0,0,.094,.94,.135,1.,.242,.37,.55,0],width=.86)
    s.passby(1.295,.096,.152,364,1,.52)
    s.shock(1.297,.29,66,.17)
    # 多层八度交叠，音色连续上升，配乐抽掉低音时收窄并退后。
    t = clock(2.14)
    for k in range(-2,4):
        freq = 82.4 * 2 ** (k + .38*t+.54*t**2)
        weight = np.exp(-.5*((np.log2(freq/187))/.78)**2)
        phase = angle(freq * (1 + .016*s.texture(t,3,15)))
        motor = np.sin(phase) + .39*np.sin(phase*2.05+.5) + .26*np.sin(phase*3.04)
        s.add(1.31, motor * weight * .11 * ramp(t/.31), (-1)**k * .51)
    s.breeze(1.32,2.13,[(105,220,.097),(244,486,.082),(680,2300,.028),(5410,10600,.035)],
             [0,0,.12,.98,.42,.38,1.2,.62,1.86,.91,2.13,1.12])
    for i, sec in enumerate([1.75,2.15,2.48,2.74,2.94,3.095,3.205,3.29,3.35]):
        s.passby(sec,.102*.862**i,.08+.004*i,463+55*i,(-1)**i)
    s.space(.72,.25)
    return s.finish(.114,.245,[0,1,2.53,1,2.99,.63,3.21,.57,3.36,.67,3.45,.2])


def fracture(s, start, length, level):
    # 每处断层拉开成一串越来越疏的微裂。带粗糙度的中低频负责小设备上的重量。
    for k in range(7):
        origin = start + length*s.rng.uniform(.0,.49)
        pan = s.rng.uniform(-.82,.82)
        for i in range(11):
            t = clock(.152)
            time = origin + length*(i/11)**1.4*.52
            pitch = s.rng.uniform(178,340)*(1.3-.064*i)
            phase = angle(pitch*(1+.5*np.exp(-t/.009)))
            scrape = s.texture(t, pitch*.75, pitch*2.6) * .78 + .36 * s.texture(t, 2200,6400)
            rasp = np.sin(phase)+.53*np.sin(phase*2.24)+.32*np.sin(phase*3.49)
            s.add(time, (scrape + rasp*.74) * decay(t,.00058,.021) * level*s.rng.uniform(.25,1.26),
                  pan*(.74+.023*i))


def planet():
    s = Scene(2.87, 4784)
    s.shock(0.,.505,106,.062)
    s.chips(.0002,.126,19,.195,1245,.024)
    s.chips(.004,.182,15,.154,2940,.044)
    s.chips(.011,.244,12,.148,345,.048)
    s.breeze(.056,.318,[(70,183,.099),(417,712,.059),(4540,9800,.044)],
             [0,0,.162,.32,.271,.88,.303,.98,.318,0])
    fracture(s,.148,.22,.037)
    # 高音第一击与后面的低频返回错开，给正中歌声留位置。
    s.shock(.37,.938,49,.147)
    s.chips(.37,.205,32,.145,721,.032)
    s.chips(.37,.126,22,.088,2600,.016)
    s.breeze(.37,.54,[(78,177,.2),(160,441,.17),(489,850,.107),(3400,8700,.071)],
             [0,0,.004,1.2,.043,1.,.125,.62,.24,.36,.41,.25,.54,0])
    fracture(s,.376,.283,.088)
    s.passby(.502,.059,.244,268,1,.62)
    s.passby(.621,.068,.217,381,-1,.58)
    s.chips(.698,.317,36,.115,285,.039)
    s.chips(.711,.244,12,.09,1259,.031)
    s.shock(.563,.625,83,.082)
    s.shock(.85,1.18,33,.44)
    s.shock(.874,.56,65.4,.28)
    s.breeze(.85,1.89,[(42,108,.35),(100,191,.27),(189,424,.194),(460,870,.135),(2180,7900,.086)],
             [0,0,.004,1.21,.066,1.,.193,.85,.257,.55,.365,.67,.55,.41,.82,.36,1.1,.14,1.41,.09,1.89,0])
    fracture(s,.85,.671,.126)
    s.chips(.855,.545,59,.093,2213,.028)
    # 不同音区轻微错开起音，仿低铜管和弓擦。调性取原曲 C、G、E。
    t = clock(1.88)
    for i, f in enumerate([65.41,98.,130.81,164.81,196.]):
        for drift in [-.008,.005]:
            phase = angle(f*(1+drift+.06*np.exp(-t/.055) + .006*s.texture(t,2,19)))
            weight = decay(t,.044+i*.014,.433+i*.037)
            rasp = .14*s.texture(t,85,398)
            brass = sum(np.sin(k*phase+.12*k + rasp) / k**1.12 for k in range(1,8))
            s.add(.866+.014*i, (brass + rasp) * weight * (.27-.026*i), np.sign(drift)*(.09+.12*i))
    # 两组弯折依次从中央分到两耳，低频重心继续留在正中。
    for at, freq, side in [(1.017,557,-1),(1.096,713,1),(1.192,482,-1),(1.263,655,1)]:
        s.passby(at,.037,.163,freq,side,.61)
    s.passby(1.302,.094,.398,263,1,.83)
    s.passby(1.48,.05,.255,701,-1,1.)
    s.shock(1.544,.23,51,.19)
    s.passby(1.818,.12,.153,420,1,.52)
    s.chips(1.33,.914,62,.076,621,.045)
    s.chips(1.65,.694,32,.048,1520,.038)
    s.breeze(1.8,1.07,[(83,240,.046),(407,683,.043),(4400,7900,.032)],
             [0,0,.24,.84,.48,.63,.66,.87,.836,.54,1.07,0])
    s.space(2.25,.318)
    return s.finish(.37,.31,[0,1,.22,.86,.334,.49,.37,1,.616,.89,.72,.98,.83,.48,.85,1.,1.75,1.,2.1,.8,2.87,.63])


def rain():
    s = Scene(3.6, 2218)
    s.breeze(0.,3.6,[(85,174,.062),(251,600,.041),(1320,2600,.015),(5300,9800,.028)],
             [0,0,.6,.62,1.14,.8,1.58,.51,2.17,.86,2.42,.71,3.,1.,3.6,.52],width=.77)
    # 高处成片的泛音先铺满两侧，近处各有明确的擦过方向。
    for _ in range(64):
        t = clock(s.rng.uniform(.45,1.32))
        pitch = s.rng.choice([392,494,587,659,784,988,1175,1318,1975,2636]) * s.rng.uniform(.991,1.009)
        phase = angle(pitch * (1+.002*s.texture(t,3,13)))
        shimmer = np.sin(phase) + .53*np.sin(phase*2.016) + .37*np.sin(phase*3.003)
        s.add(s.rng.uniform(-.17,3.33), (.86+.12*s.texture(t,4,11))*shimmer*np.sin(t/t[-1]*np.pi)**2*.009,
              s.rng.uniform(-.96,.96))
    for _ in range(78):
        s.passby(s.rng.uniform(.11,3.56),s.rng.uniform(.043,.15),s.rng.uniform(.007,.022),
                 s.rng.uniform(704,2272),s.rng.choice([-1,1]),1.44)
    for i, sec in enumerate([.318,.77,.98,1.166,1.682,2.08,2.335,2.801,2.945,3.19]):
        s.passby(sec,s.rng.uniform(.055,.135),s.rng.uniform(.045,.095),s.rng.uniform(271,659),(-1)**i,1.2)
        s.chips(sec,.189,7,.013,2250,.028,pan=.67*(-1)**i,spread=.29)
    s.space(1.49,.35)
    return s.finish(.38,.159,[0,0,.25,.67,.58,1.,1.22,1.,1.45,.62,1.89,.79,2.28,.94,3.6,.93])


def fallout(seed, fundamental, grit, ring, sustain):
    s = Scene(1.56, seed)
    s.shock(0.,.88,fundamental,.199)
    s.shock(.071,.36,fundamental*.76,.259)
    s.breeze(0.,1.45,[(54,180,.221),(169,493,.175),(491,876,.109),(2800,7700,grit)],
             [0,0,.004,1.17,.081,.72,.192,.46,.28,.58,.48,.29,.72,.13,1.14,.09,1.45,0])
    fracture(s,.019,.264,.074)
    s.chips(.002,.28,32,.091,ring,.031)
    s.chips(.128,.76,56,.091,ring*.48,sustain)
    s.chips(.36,.72,34,.043,ring*1.9,sustain*.54)
    s.passby(.291,.068,.117,ring*.61,-1,.54)
    s.passby(.578,.102,.081,ring*.37,1,.44)
    s.space(1.36,.37)
    return s.finish(.27,.263)


def chime(s, sec, gain, freq, pan, tail, reverse=False):
    # 薄片的弯曲振型不等距，接触时刻短，边缘的模态先消退。反放时保留声像移动。
    t = clock(tail * 5)
    tone = np.zeros_like(t)
    for ratio, level in [(1,.68),(1.42,.54),(2.63,.77),(3.82,.54),(5.13,.40),(7.89,.47),(9.08,.28)]:
        f = freq * ratio * s.rng.uniform(.97,1.03)
        if f > 12900:
            continue
        phase = angle(f * (1+.032*np.exp(-t/.004)+.003*np.exp(-t/.067)))
        wobble = s.rng.uniform(6,16) * t
        tone += np.sin(phase+s.rng.uniform(0,.7)) * np.cos(wobble) * level * decay(t,.00054,tail/ratio**.38)
    tick = s.texture(t,420,1380) + .85*s.texture(t,4200,10800)
    wave = (tone + tick * decay(t,.00028,.0043)) * gain
    if reverse:
        s.add(sec-t[-1], wave[::-1], pan*(1-.91*ramp(t/t[-1])))
    else:
        s.add(sec,wave,pan)


def clasp(s, sec, level, pitch, pan):
    # 主卡扣、小弹片二次回跳，再带出短促的玻璃振动。
    t = clock(.237)
    bite = s.texture(t,192,485)*.89+s.texture(t,1690,3700)*.46+s.texture(t,4700,9670)*.33
    body = np.sin(angle(193 + 287*np.exp(-t/.009))) * decay(t,.0009,.036)
    s.add(sec,level * (bite*decay(t,.00038,.012)+body),pan*.46)
    chime(s,sec+.003,level*.56,pitch,pan,.084)
    chime(s,sec+.022,level*.29,pitch*1.42,pan*.59,.039)
    s.chips(sec+.008,.044,7,.105*level,1920,.011,pan,.22)


def glimmer(s,start,length,level,count):
    # 细碎星屑逐渐向中央收束，疏密与亮度一起上升。
    for _ in range(count):
        age = 1 - s.rng.random()**1.34
        pan = s.rng.uniform(-1,1)*(1-.68*age)
        when = start + age*length
        chime(s,when,level*s.rng.uniform(.32,.87)*(.52+.71*age),
              s.rng.uniform(900,2600),pan,s.rng.uniform(.035,.104),s.rng.random()<.72)


def ribbon(s,start,length,level,low,high):
    # 弓擦风声分成两条错开的轨迹。不断变化的摩擦激励随风上移，渐渐显出泛音。
    t = clock(length)
    u = t/length
    for side in [-1,1]:
        pitch = low*(high/low)**(u**1.44)*(1+side*.004+s.texture(t,3,17)*.007)
        phase = angle(pitch)
        friction = .63+.36*s.texture(t,8,46)+.24*s.texture(t,57,136)
        bright = .57*np.sin(2.015*phase)+.31*np.sin(4.032*phase)+.23*np.sin(7.12*phase)
        strand = (.67*np.sin(phase) + bright*(.43+.65*u))*friction
        air = s.texture(t,3200,8600)*(.13+.18*u) + .29*s.texture(t,174,510)
        pan = side*(.84-.68*u)*np.cos(2*np.pi*u)
        s.add(start,level*(strand+air)*ramp(u/.32)*(.28+.72*u)*ramp((1-u)/.045),pan)


def forge():
    s = Scene(4.92, 5127)
    # 相对正片 0.65 秒。进料按画面排布从外向内，再换成星尘反吸。
    s.passby(.099,.038,.072,702,1,.9)
    clasp(s,.12,.184,760,-.31)
    for t,amp,pitch,pan in [(.55,.211,510,-.51),(.677,.11,780,.35),(.79,.104,604,-.32),
                            (.928,.116,861,.22),(1.09,.213,564,.44),(1.224,.095,975,-.43),
                            (1.358,.086,1104,.32),(1.57,.225,804,.02)]:
        chime(s,t-.008,.047,pitch*1.52,-pan,.055,True)
        clasp(s,t,amp,pitch,pan)
    s.shock(1.57,.14,105,.098)
    chime(s,1.576,.087,382,-.28,.34)
    s.breeze(1.856,2.999,[(125,290,.043),(440,830,.031),(3710,9240,.019)],
             [0,0,.459,.4,.69,.88,1.49,.56,1.98,.94,2.398,1.21,2.555,.28,2.793,.92,2.925,.12,2.999,0],width=.74)
    s.passby(2.488,.118,.064,289,-1,.36)
    glimmer(s,2.195,1.465,.018,38)
    for i,t in enumerate([2.69,2.93,3.14,3.4]):
        direction = (-1)**i
        s.passby(t-.044,.083,.056,457+81*i,direction,.77)
        chime(s,t,.081,543+113*i,direction*.58,.103)
    ribbon(s,2.768,1.538,.086,129,327)
    glimmer(s,3.61,.62,.022,29)
    s.shock(4.27,.203,84,.107)
    clasp(s,4.27,.165,428,.071)
    s.passby(4.436,.085,.071,701,-1,.76)
    chime(s,4.72,.128,402,.53,.129,True)
    chime(s,4.741,.12,846,-.48,.159,True)
    s.shock(4.745,.251,66,.071)
    chime(s,4.749,.139,396,-.31,.115)
    s.chips(4.749,.105,21,.044,2153,.022)
    s.space(.89,.238)
    return s.finish(.088,.147)


def spell():
    s = Scene(6.42, 1786)
    # 相对正片 8.18 秒。两股闪风旋过后在掌心收拢。
    s.passby(.118,.104,.158,480,-1,.91)
    s.passby(.488,.133,.129,343,1,.7)
    s.passby(.802,.076,.111,589,-1,.73)
    glimmer(s,.078,.798,.018,19)
    clasp(s,.93,.232,419,.18)
    s.shock(.93,.188,89,.072)
    chime(s,.981,.064,768,-.35,.137)
    chime(s,1.931,.122,605,-.74,.136,True)
    s.breeze(1.48,.691,[(195,540,.072),(3100,8500,.03)],
             [0,0,.251,.34,.437,1.,.465,.45,.691,0])
    s.shock(1.94,.191,117,.094)
    for t,pitch,pan in [(1.94,658,-.42),(1.963,1284,.58),(2.042,434,.31)]:
        chime(s,t,.119,pitch,pan,.34)
    s.chips(1.94,.23,17,.059,2730,.041)
    glimmer(s,2.042,1.995,.03,48)
    # 三道虹环沿画面依次转亮，暗中累积风压。
    for i,t in enumerate([2.97,3.57,4.17]):
        s.passby(t,.159,.082,319+41*i,(-1)**i,.72)
        chime(s,t,.079,813-114*i,.48*(-1)**i,.152)
    s.breeze(2.23,4.104,[(86,192,.051),(215,546,.062),(2300,4200,.021),(5350,10310,.027)],
             [0,0,.76,.42,1.79,.64,2.1,.4,2.88,.64,3.18,.56,3.84,.97,4.025,1.28,4.104,0],width=.46)
    clasp(s,4.16,.177,448,-.05)
    # 紧弦摩擦由短促的脉冲串转成长弧，滑行不断音，离弦前留 100 毫秒空隙。
    for i in range(22):
        u=i/22
        t=clock(.135)
        scrape=s.texture(t,300,714)+.42*s.texture(t,2900,5980)
        s.add(4.16+.557*u**1.43,scrape*.061*(1-.82*u)*decay(t,.0007,.016),.12*np.cos(i))
    ribbon(s,4.063,2.253,.136,121,513)
    glimmer(s,4.324,1.943,.019,52)
    for sec,pan in [(5.26,.75),(5.71,-.74),(5.99,.68),(6.21,-.61)]:
        chime(s,sec,.047,1701,pan,.093,True)
    s.space(1.29,.243)
    pcm = s.finish(.066,.175,[0,0,.065,1.,5.99,1.,6.228,1.,6.286,.52,6.32,0,6.42,0])
    # 带通滤波器有极轻的余振，末端再做一次 10 毫秒淡出。
    pcm[samples(6.31):] = np.rint(pcm[samples(6.31):] * ramp(1-clock(.11)/.01)[:,None])
    return pcm


def void_wake():
    # 近处破石之后才听见整片岛群的回应。衰减时失去高频，最后留一点空腔的共鸣。
    s = Scene(2.16, 9074)
    s.breeze(0., 2.15, [(58, 145, .26), (327, 773, .082), (1840, 4130, .034)],
             [0, 0, .13, .4, .42, 1, .65, .28, .91, .52, 1.34, .21, 2.15, 0], width=.63)
    for at, pitch, side in [(.041, 196., -.75), (.359, 130.81, .62), (.67, 98., -.35)]:
        t = clock(1.6)
        phase = angle(pitch * (1 + 1.11 * np.exp(-t/.103) - .143 * ramp(t/1.2)))
        envelope = decay(t, .018, .35)
        energy = (np.sin(phase) + .32*np.sin(phase*2.013) + .17*np.sin(phase*4.77))
        s.add(at, .32*energy*envelope, side)
    s.passby(.5, .091, .14, 710, -1, .86)
    s.passby(1.09, .132, .084, 464, 1, .57)
    s.space(1.43, .67)
    return s.finish(.33, .18)


def daybreak():
    # 拉高后只余新风、几粒石屑和水晶泛音。铃声在最后一格日光前自然落下。
    s = Scene(2.72, 7693)
    s.breeze(0., 2.72, [(95, 260, .096), (410, 1400, .047), (2020, 5200, .031)],
             [0, 0, .36, .76, .81, .62, 1.48, 1., 2.11, .46, 2.72, 0], width=.83)
    s.chips(.015, .74, 29, .058, 1580., .039)
    for at, frequency, side, gain in [(.55, 392., -.4, .35), (1.17, 587.33, .36, .20), (1.72, 783.99, .18, .089)]:
        t = clock(2.31)
        phase = frequency * t * 2 * np.pi
        ring = np.sin(phase) + .38*np.sin(phase*2.006) + .21*np.sin(phase*3.872)
        s.add(at, gain*ring*decay(t,.023,.37), side)
    s.space(1.16, .54)
    return s.finish(.38, .115)


def signature():
    # 物品提示框显形时，弓弦发出三个相继衰减的泛音。最后的反向擦弦接到草地镜头。
    s = Scene(2.63, 51282)
    for at, freq, pan in [(.038, 392., -.32), (.168, 587.33, .16), (.35, 783.99, .44)]:
        t = clock(1.68)
        phase = angle(freq * (1 + .037 * np.exp(-t/.046) + .002 * np.sin(26*t)))
        bell = np.sin(phase) + .36*np.sin(phase*2.001) + .26*np.sin(phase*3.008)
        s.add(at, .24*bell*decay(t, .009, .38), pan)
        chime(s, at, .066, freq*1.49, pan*.72, .143)
    s.breeze(1.46, 1.15, [(89, 217, .088), (400, 1230, .054), (2600, 6400, .026)],
             [0, 0, .23, .18, .54, .62, .84, 1., .96, .37, 1.15, 0], width=.75)
    s.passby(2.226, .081, .127, 772, -1, .8)
    s.shock(2.36, .195, 85, .031)
    s.space(.81, .33)
    return s.finish(.113, .19)


def rift():
    # 末地的入口先收走高频，两侧随后发出低八度的回响。峰值放在 0.32 秒的切镜上。
    s = Scene(1.39, 35892)
    for side in [-1, 1]:
        t = clock(1.29)
        x = np.clip((t-.32)/.264, -1, 1)
        phase = angle((83+286*np.exp(-abs(x)*3.1)) * (1+side*.005))
        rings = np.sin(phase) + .42*np.sin(phase*1.5) + .18*np.sin(phase*3.012)
        s.add(.012, .23*rings*curve(t, 0,0, .31,1, .42,.43, .73,.124, 1.29,0), side*x*.82)
    s.passby(.32, .052, .137, 513, -1)
    s.shock(.32, .38, 58, .11)
    s.breeze(.08, .77, [(196, 648, .073), (1680, 3790, .063)],
             [0,0, .14,.41, .223,1, .286,.24, .55,.052, .77,0], width=.66)
    s.space(.94, .52)
    return s.finish(.24, .156)


def falling_glass():
    # 天空岛用空心晶片与稀疏风鸣区分熔岩、末地和岩土，覆盖换界前后的短间隙。
    s = Scene(3.87, 63817)
    s.breeze(0., 1.51, [(180, 330, .056), (680, 2510, .096), (6800, 12000, .062)],
             [0,0, .18,.32, .335,1., .423,.44, 1.51,0], width=.9)
    s.passby(.289, .089, .19, 390, 1, .63)
    for at, f, side in [(.31, 659., -.5),(.36, 988., .24),(.53, 1318., .74),(.77, 784., -.37)]:
        chime(s, at, .147, f, side, .28)
    for k in range(23):
        at = 1.708 + s.rng.random()**1.65 * 1.41
        f = s.rng.choice([392., 493.88, 659., 784., 987.76]) * s.rng.uniform(.993, 1.007)
        t = clock(1.3)
        phase = angle(f*(1+.09*np.exp(-t/.048)))
        tone = np.sin(phase)+.22*np.sin(phase*3.04)+.16*np.sin(phase*5.)
        s.add(at, tone*decay(t,.0013,.18)*.069, s.rng.uniform(-1.,1.))
    s.space(1.56, .39)
    return s.finish(.41, .144)


def tracks():
    yield '离弦穿云', flight()
    yield '血月碎裂', planet()
    yield '天际金雨', rain()
    yield '熔岩迸裂', fallout(839,48,.114,567,.019)
    yield '虚空回震', fallout(763,39,.044,1024,.079)
    yield '浮岛崩散', fallout(377,63,.082,1526,.038)
    yield '晨光震地', fallout(611,52,.068,433,.033)
    yield '星尘铸成', forge()
    yield '水晶蓄势', spell()
    yield '群岛回声', void_wake()
    yield '日出微风', daybreak()
    yield '星弦回鸣', signature()
    yield '末地折跃', rift()
    yield '天岛风铃', falling_glass()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='输出 WAV 的目录')
    parser.add_argument('--check', action='store_true', help='只核对已有文件')
    options = parser.parse_args()
    if not options.check:
        options.directory.mkdir(parents=True, exist_ok=True)
    for name, pcm in tracks():
        buffer = io.BytesIO()
        wavfile.write(buffer, RATE, pcm)
        path = options.directory / (name + '.wav')
        data = buffer.getvalue()
        if options.check:
            if path.read_bytes() != data:
                raise ValueError('重建不一致 ' + name)
        else:
            path.write_bytes(data)
        print(name, len(pcm)/RATE, hashlib.sha256(data).hexdigest())
