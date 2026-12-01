"""
회차 완료 장면 효과음 굽기 (임시 — 사운드 디자이너 음원으로 교체).
python3 scripts/sfx/scene-sfx.py → assets/sfx/{whoosh,burner,launch,sparkle,chime}.wav (16bit · mono · 44.1kHz · 다른 효과음과 같은 형식)
"""
import math, os, random, struct, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx')
random.seed(7)


def write(name, xs, gain=0.6):
    peak = max(1e-9, max(abs(x) for x in xs))
    with wave.open(os.path.join(OUT, f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x / peak * gain)) * 32767)) for x in xs))


def env(t, dur, a, r):
    """a 초 동안 올라가고, 끝 r 초 동안 사라져요"""
    if t < a:
        return t / a
    if t > dur - r:
        return max(0.0, (dur - t) / r)
    return 1.0


def noise_lp(dur, cutoff):
    """한 극 저역 필터 노이즈 · cutoff(t) 로 밝기가 바뀌어요"""
    xs, y = [], 0.0
    for i in range(int(dur * SR)):
        t = i / SR
        c = cutoff(t)
        k = 1 - math.exp(-2 * math.pi * c / SR)
        y += k * (random.uniform(-1, 1) - y)
        xs.append(y)
    return xs


def whoosh():
    # 휙: 어두운 바람이 밝아졌다 사라져요 (0.7초)
    d = 0.7
    xs = noise_lp(d, lambda t: 300 + 2600 * math.sin(math.pi * t / d) ** 2)
    return [x * math.sin(math.pi * i / SR / d) ** 1.5 for i, x in enumerate(xs)]


def burner():
    # 열기구 버너 '화르륵': 낮은 바람 + 일렁임 (0.9초)
    d = 0.9
    xs = noise_lp(d, lambda t: 700)
    return [x * env(i / SR, d, 0.05, 0.4) * (0.75 + 0.25 * math.sin(2 * math.pi * 23 * i / SR)) for i, x in enumerate(xs)]


def launch():
    # 슝 발사: 덜덜(낮은 웅웅) → 위로 솟는 바람 (1.4초)
    d = 1.4
    xs = noise_lp(d, lambda t: 200 + 3000 * (t / d) ** 2)
    out = []
    for i, x in enumerate(xs):
        t = i / SR
        rumble = 0.5 * math.sin(2 * math.pi * (55 + 40 * t) * t) * (1 if t < 0.5 else max(0, 1 - (t - 0.5) * 2))
        out.append((x + rumble) * env(t, d, 0.04, 0.5))
    return out


def tone(freqs, step, ring):
    # 종소리 여러 개를 step 간격으로 (배음 조금)
    d = step * (len(freqs) - 1) + ring
    out = [0.0] * int(d * SR)
    for j, f in enumerate(freqs):
        s = int(j * step * SR)
        for i in range(int(ring * SR)):
            t = i / SR
            a = math.exp(-t * 6) * min(1, t / 0.004)
            out[s + i] += a * (math.sin(2 * math.pi * f * t) + 0.3 * math.sin(2 * math.pi * f * 2.01 * t) + 0.12 * math.sin(2 * math.pi * f * 3.02 * t))
    return out


write('whoosh', whoosh(), 0.55)
write('burner', burner(), 0.5)
write('launch', launch(), 0.6)
# 반짝: 꾸미기 소품을 받을 때 (솔 · 시 · 레 · 솔 위로)
write('sparkle', tone([1568, 1976, 2349, 3136], 0.07, 0.5), 0.5)
# 띵: 관람차 불이 켜질 때 (부드러운 종 하나)
write('chime', tone([1046.5, 1568], 0.09, 0.8), 0.45)
