"""
'아쉬워요' 효과음 굽기 — Word Bank '시간 끝!' 결과 (lib/feedback sfx('aww')).
python3 scripts/sfx/aww-sfx.py → assets/sfx/aww.wav (16bit · mono · 44.1kHz · 다른 효과음과 같은 형식)

귀여운 두 음 내림 (라 880Hz → 파# 740Hz 에서 미끄러져 내려가요).
2026-12-04 '소리가 조금만 더 길게': 0.61초 → 0.9초. 둘째 음을 끝에서 살짝 떨며(비브라토) 더 길게 끌다가 사라져요.
음색(바탕음 + 2배음 0.22 + 3배음 0.06) · 크기(가장 큰 곳 -25.7dB)는 전 소리와 같아요.
"""
import math, os, struct, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx', 'aww.wav')
PEAK = 10 ** (-25.7 / 20)  # 전 소리의 가장 큰 곳
DUR = 0.9


def tone(phase):
    return math.sin(phase) + 0.22 * math.sin(2 * phase) + 0.06 * math.sin(3 * phase)


def note1(t):
    """첫 음: 880Hz · 0.16초 · 바로 올라가서 줄어들어요"""
    if t >= 0.17:
        return 0.0, 880.0
    a = min(1.0, t / 0.008)
    return a * math.exp(-t / 0.085) * min(1.0, (0.17 - t) / 0.02), 880.0


def note2_freq(u):
    """둘째 음 높이: 740 → 560Hz 로 미끄러지고 (0.38초), 그다음 545Hz 근처에서 살짝 떨어요"""
    glide = 0.38
    if u < glide:
        k = u / glide
        return 740.0 - (740.0 - 560.0) * (1 - (1 - k) ** 1.6)
    v = u - glide
    depth = min(1.0, v / 0.12) * 0.016  # 떨림은 천천히 들어와요
    return (560.0 - 15.0 * min(1.0, v / 0.3)) * (1 + depth * math.sin(2 * math.pi * 5.5 * v))


def note2_amp(u, left):
    a = min(1.0, u / 0.015)
    body = 0.55 + 0.45 * math.exp(-u / 0.12)  # 처음에 조금 크고 길게 남아요
    fade = min(1.0, left / 0.32) ** 1.5  # 끝 0.32초 동안 부드럽게 사라져요
    return a * body * fade


xs = []
ph1 = ph2 = 0.0
start2 = 0.175
for i in range(int(DUR * SR)):
    t = i / SR
    a1, f1 = note1(t)
    ph1 += 2 * math.pi * f1 / SR
    s = 0.85 * a1 * tone(ph1)
    if t >= start2:
        u = t - start2
        f2 = note2_freq(u)
        ph2 += 2 * math.pi * f2 / SR
        s += note2_amp(u, DUR - t) * tone(ph2)
    xs.append(s)

peak = max(abs(x) for x in xs)
with wave.open(OUT, 'wb') as f:
    f.setnchannels(1)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x / peak * PEAK)) * 32767)) for x in xs))
print(OUT, f'{DUR}s')
