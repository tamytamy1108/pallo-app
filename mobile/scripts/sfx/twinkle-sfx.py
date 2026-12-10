"""
착지 반짝 소리 '차르르' (사용자 2026-12-11 · 올린 영상 3번째): 반짝이 일곱 개처럼 빠르게 오르는 글로켄 일곱 음 · 0.8초 (처음 후보보다 온음 높게 · 사용자 "조금만 더 하이톤")
python3 scripts/sfx/twinkle-sfx.py → assets/sfx/twinkle.wav (16bit · mono · 44.1kHz · 다른 효과음과 같은 형식)
"""
import math, os, struct, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx')


def write(name, xs, gain=0.6):
    peak = max(1e-9, max(abs(x) for x in xs))
    with wave.open(os.path.join(OUT, f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x / peak * gain)) * 32767)) for x in xs))


def bell(freq, dur, decay):
    """글로켄 같은 종: 배음 넷이 높을수록 빨리 사라져요"""
    n = int(dur * SR)
    out = [0.0] * n
    for ratio, amp in ((1, 1), (2.76, .35), (5.4, .15), (8.93, .06)):
        w = 2 * math.pi * freq * ratio / SR
        k = decay * (1 + ratio * .35) / SR
        for i in range(n):
            out[i] += amp * math.sin(w * i) * math.exp(-k * i)
    for i in range(min(n, 132)):
        out[i] *= i / 132
    return out


def mix(total, parts):
    out = [0.0] * int(total * SR)
    for at, xs, gain in parts:
        s = int(at * SR)
        for i, x in enumerate(xs):
            if s + i >= len(out):
                break
            out[s + i] += x * gain
    return out


note = lambda m: 440 * 2 ** ((m - 69) / 12)
write('twinkle', mix(.8, [(i * .032, bell(note(m), .7, 7), 1 - i * .06) for i, m in enumerate([86, 90, 93, 98, 102, 105, 110])]))
