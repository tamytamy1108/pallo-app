"""
(예전 버전 — 지금은 soft-celebrate-sfx.py 가 celebrate.wav 를 구워요. 이걸 돌리면 요란한 소리로 돌아가요)
구역 · 회차 · 레벨 완료 축하음 굽기 (임시 — 사운드 디자이너 음원으로 교체).
python3 scripts/sfx/celebrate-sfx.py → assets/sfx/celebrate.wav (16bit · mono · 44.1kHz)
신나는 팡파르: 빠른 도-미-솔-도 오름 + 마지막 화음 길게 + 박수 · 반짝이 (약 1.9초)
"""
import math, os, random, struct, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx')
random.seed(11)
D = 1.9
N = int(D * SR)
buf = [0.0] * N


def add(start, xs):
    i0 = int(start * SR)
    for k, x in enumerate(xs):
        if 0 <= i0 + k < N:
            buf[i0 + k] += x


def brass(freq, dur, vol=1.0):
    """밝은 금관 느낌: 톱니파 배음 몇 개 + 빠른 어택 + 살짝 비브라토"""
    out = []
    for i in range(int(dur * SR)):
        t = i / SR
        a = min(1.0, t / 0.015)
        r = max(0.0, min(1.0, (dur - t) / 0.12))
        vib = 1 + 0.004 * math.sin(2 * math.pi * 5.5 * t) * min(1, t / 0.2)
        ph = 2 * math.pi * freq * vib * t
        s = sum(math.sin(ph * h) / h ** 1.1 for h in range(1, 7))
        bright = 0.6 + 0.4 * math.exp(-t * 6)
        out.append(s * a * r * vol * bright)
    return out


def clap(vol=1.0):
    out = []
    y = 0.0
    for i in range(int(0.09 * SR)):
        t = i / SR
        y += 0.55 * (random.uniform(-1, 1) - y)
        burst = sum(math.exp(-((t - d) * 900) ** 2) for d in (0, 0.012, 0.022)) + math.exp(-t * 45)
        out.append((random.uniform(-1, 1) - y) * burst * vol)
    return out


def bell(freq, dur, vol=1.0):
    out = []
    for i in range(int(dur * SR)):
        t = i / SR
        e = math.exp(-t * 7)
        out.append((math.sin(2 * math.pi * freq * t) + 0.4 * math.sin(2 * math.pi * freq * 2.76 * t)) * e * vol)
    return out


C5, E5, G5, C6, E6, G6 = 523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0
# 빠른 오름 (따-따-따-)
for k, f in enumerate([C5, E5, G5]):
    add(0.0 + k * 0.11, brass(f, 0.13, 0.8))
# 마지막 화음 '따안~' (도 · 미 · 솔 · 높은 도)
for f, v in ((C5, 0.55), (E5, 0.5), (G5, 0.5), (C6, 0.7)):
    add(0.36, brass(f, 1.2, v))
# 박수 (리듬 있게)
for k in range(10):
    add(0.38 + k * 0.1 + random.uniform(-0.02, 0.02), clap(0.55 + random.uniform(-0.1, 0.1)))
# 반짝이 (위로 올라가는 종소리)
for k, f in enumerate([C6, E6, G6, C6 * 2]):
    add(0.5 + k * 0.09, bell(f, 0.5, 0.35))

peak = max(abs(x) for x in buf)
with wave.open(os.path.join(OUT, 'celebrate.wav'), 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(b''.join(struct.pack('<h', int(x / peak * 0.62 * 32767)) for x in buf))
print('celebrate.wav', len(buf) / SR, 's')
