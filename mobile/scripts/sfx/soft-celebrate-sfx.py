"""
축하음 부드럽게 다시 굽기 (사용자 요청 2026-12-01: '축하 소리가 너무 요란해' · 점수 '띡띡' 소리를 더 듣기 좋게).
python3 scripts/sfx/soft-celebrate-sfx.py → assets/sfx/ (16bit · mono · 44.1kHz)

- celebrate.wav : 구역 · 회차 · 레벨 완료. 금관 · 박수 없이 맑은 종(마림바+벨) 도-미-솔-도 오름 + 부드러운 화음 여운 (약 1.6초)
- fanfare.wav   : 단계 완료. 같은 결로 더 짧게 솔-도-미 (약 1.1초)
- count-0~4.wav : 점수 · 보상 줄이 하나씩 올라올 때 한 음씩 올라가는 마림바 (도미솔라도)
- count-end.wav : 점수가 다 찼을 때 높은 도 마림바
"""
import math, os, struct, wave

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx')


def mk(dur):
    return [0.0] * int(dur * SR)


def add(buf, start, xs):
    i0 = int(start * SR)
    for k, x in enumerate(xs):
        if 0 <= i0 + k < len(buf):
            buf[i0 + k] += x


def marimba(freq, dur, vol=1.0, decay=9.0):
    """둥근 나무 소리: 기음 + 4배음(마림바 특유) · 아주 짧은 어택 · 빨리 사라져요"""
    out = []
    for i in range(int(dur * SR)):
        t = i / SR
        a = min(1.0, t / 0.004)
        e = math.exp(-t * decay)
        e4 = math.exp(-t * decay * 3.2)
        s = math.sin(2 * math.pi * freq * t) + 0.35 * math.sin(2 * math.pi * freq * 3.99 * t) * e4
        out.append(s * a * e * vol)
    return out


def bell(freq, dur, vol=1.0, decay=4.5):
    """맑은 종: 기음 + 살짝 어긋난 배음 · 길게 울려요"""
    out = []
    for i in range(int(dur * SR)):
        t = i / SR
        a = min(1.0, t / 0.006)
        e = math.exp(-t * decay)
        s = math.sin(2 * math.pi * freq * t) + 0.28 * math.sin(2 * math.pi * freq * 2.0 * t) * math.exp(-t * decay * 1.8) + 0.12 * math.sin(2 * math.pi * freq * 3.01 * t) * math.exp(-t * decay * 3)
        out.append(s * a * e * vol)
    return out


def pad(freq, dur, vol=1.0):
    """화음 여운: 사인파 · 천천히 들어왔다 천천히 사라져요"""
    out = []
    for i in range(int(dur * SR)):
        t = i / SR
        a = min(1.0, t / 0.12)
        r = max(0.0, min(1.0, (dur - t) / 0.6))
        out.append(math.sin(2 * math.pi * freq * t) * a * r * vol)
    return out


def save(name, buf, peak_to):
    # 끝을 살짝 페이드 (딸깍 소리 없이)
    n = len(buf)
    fade = int(0.04 * SR)
    for k in range(fade):
        buf[n - 1 - k] *= k / fade
    peak = max(abs(x) for x in buf) or 1
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(x / peak * peak_to * 32767)) for x in buf))
    print(name, round(n / SR, 2), 's')


G4, C5, E5, G5, C6, E6 = 392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5

# 구역 · 회차 · 레벨 완료: 도-미-솔-도 (마림바+종) → 도 · 미 · 솔 화음 여운
b = mk(1.6)
for k, f in enumerate([C5, E5, G5, C6]):
    add(b, k * 0.1, marimba(f, 0.5, 0.75))
    add(b, k * 0.1, bell(f * 2, 0.6, 0.18))
for f, v in ((C5, 0.16), (E5, 0.12), (G5, 0.12)):
    add(b, 0.32, pad(f, 1.25, v))
add(b, 0.32, bell(C6, 1.2, 0.35, 3.2))
save('celebrate.wav', b, 0.42)

# 단계 완료: 솔-도-미 짧게
b = mk(1.1)
for k, f in enumerate([G4, C5, E5]):
    add(b, k * 0.09, marimba(f, 0.45, 0.75))
add(b, 0.2, bell(E5 * 2, 0.8, 0.22, 4))
add(b, 0.2, pad(C5, 0.85, 0.1))
save('fanfare.wav', b, 0.4)

# 점수 · 보상 줄: 줄마다 한 음씩 올라가는 마림바 (도 · 미 · 솔 · 라 · 높은 도) — 사용자 결정 2026-12-01 (후보 C)
for k, f in enumerate([C5, E5, G5, 880.0, C6]):
    b = mk(0.22)
    add(b, 0, marimba(f, 0.22, 1.0, 20))
    save(f'count-{k}.wav', b, 0.32)

# 점수 다 참: 높은 도 마림바 길게
b = mk(0.6)
add(b, 0, marimba(C6, 0.6, 1.0, 8))
save('count-end.wav', b, 0.32)
