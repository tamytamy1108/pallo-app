/**
 * 리스닝 룸 재생기 (프로토타입 lrPlay · lrSay): 영어 듣기 → 따라 말해 보세요 3·2·1 → 뜻 듣기 → 다음 문장.
 * 소리는 기기 음성(expo-speech) — 영어는 en-US · 일본어는 ja-JP, 뜻은 한국어 음성. 실서비스는 원어민 녹음(25 `/audio/:sentenceId`) 권장.
 * 소리 끄기(15분)면 읽지 않고 같은 길이만큼 기다리며 글로 따라가요.
 */
import { useEffect, useRef, useState } from 'react';

import type { ListenItem } from '@/data/library';
import { getLearnPrefs } from '@/state/learn-prefs';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';
import { isJaText, langNameOf, voiceCodeOf } from '@/lib/study-lang';
import { afterVoices, speak, stopSpeaking } from '@/lib/tts';
import { baseVoice, castOf } from '@/components/lesson/voice';

import { listenPrefs } from './listen-prefs';

/** 다 읽으면(또는 멈추거나 오류 · 너무 오래 걸리면) 끝나요. 저절로 끊긴 줄은 한 번 더 읽어요 (lib/tts) */
/** who: 말하는 인물 (상황 장면 대화 줄 = 그 장면 직원 · Logan 은 남자 목소리) — 없으면 기본 읽기 목소리 (2026-12-03 · 전엔 모두 기기 기본 여자 목소리) */
function sayAsync(text: string, lang: 'en-US' | 'ja-JP' | 'ko-KR', rate: number, who?: string) {
  return new Promise<void>((resolve) => {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      resolve();
    };
    if (getLearnPrefs().noListen) {
      setTimeout(end, 900 + text.length * 45);
      return;
    }
    let retried = false;
    const go = () =>
      speak(text, {
        language: lang,
        rate,
        // 한국어 뜻은 기기 기본 · 영어 · 일본어는 인물 목소리 또는 기본 읽기 목소리
        ...(lang === 'ko-KR' ? null : who ? castOf(who, text) : { voice: baseVoice(text) }),
        onEnd: (why) => {
          if (why === 'stopped' && !retried) {
            retried = true;
            setTimeout(() => !done && go(), 250);
            return;
          }
          end();
        },
      });
    afterVoices(go);
    // 소식이 안 오면 넘어가요 (느린 속도 · 긴 문장은 더 기다려요)
    setTimeout(end, Math.max(12000, 3000 + (text.length * 110) / rate));
  });
}

type MeaningPart = { text: string; lang: 'ko-KR' | 'en-US' };
/**
 * 뜻 듣기에서 읽을 조각: 한국어는 한국어 목소리, 영어 문장 조각(Lv.4 '평소 표현: I'm trying …')은 영어 목소리로 읽어요 — 한국어 목소리가 영어 문장을 읽었어요 (점검 2026-12-09).
 * 일본어 문장 뜻에 영어 글자(로마자)만 있는 조각은 읽지 않아요. 한국어 문장 안의 짧은 영어(QR 코드)는 그 문장과 같이 한국어 목소리로.
 * ' · ' · ': ' 로 나눈 조각 중 같은 목소리끼리는 다시 한 줄로 이어 읽어요 (한국어 문장이 쪼개져 끊겨 들리지 않게).
 */
export function meaningParts(ko: string, en: string): MeaningPart[] {
  const ja = isJaText(en);
  // 홀수 칸은 나눈 자리 (' · ' · ': ')
  const pieces = ko.split(/(\s+·\s+|:\s+)/);
  const parts: MeaningPart[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    const t = pieces[i].trim();
    const lang = /[가-힣]/.test(t) ? 'ko-KR' : !ja && /[A-Za-z]/.test(t) ? 'en-US' : null;
    if (!lang) continue;
    const last = parts[parts.length - 1];
    if (last?.lang === lang) last.text += `${pieces[i - 1] ?? ' '}${t}`;
    else parts.push({ text: t, lang });
  }
  return parts;
}

type State = { i: number; playing: boolean; phase: string; reveal: boolean; heard: Set<string> };

/** list(): 지금 재생 목록 (필터 · 섞기 적용) — 매 문장마다 새로 읽어요 */
export function useListenPlayer(list: () => ListenItem[]) {
  // st: 재생 중 바로바로 읽고 쓰는 값 · view: 화면에 그릴 복사본 (ref 를 그리는 중에 읽지 않게)
  const [view, setView] = useState<State>(() => ({ i: 0, playing: false, phase: '', reveal: false, heard: new Set() }));
  const st = useRef<State>(view);
  const tok = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef(list);
  useEffect(() => {
    listRef.current = list;
  });

  const set = (patch: Partial<State>) => {
    Object.assign(st.current, patch);
    setView({ ...st.current, heard: new Set(st.current.heard) });
  };
  const wait = (ms: number) =>
    new Promise<void>((r) => {
      timer.current = setTimeout(r, ms);
    });

  const stop = () => {
    tok.current += 1;
    if (timer.current) clearTimeout(timer.current);
    stopSpeaking();
    set({ playing: false });
  };

  const play = async (start: number) => {
    const t = ++tok.current;
    stopSpeaking();
    set({ playing: true, i: start, reveal: false, phase: '' });
    const alive = () => st.current.playing && t === tok.current;
    while (alive()) {
      const items = listRef.current();
      if (!items.length) break;
      if (st.current.i >= items.length) st.current.i = 0;
      const it = items[st.current.i];
      const P = listenPrefs.get();
      if (P.order === 'ko-en') {
        set({ phase: '뜻 듣기' });
        for (const m of meaningParts(it.ko, it.en)) {
          await sayAsync(m.text, m.lang, m.lang === 'ko-KR' ? 1 : P.rate);
          if (!alive()) return;
        }
        set({ phase: `${langNameOf(it.en)}로 먼저 말해 보세요` });
        await wait(1800);
        if (!alive()) return;
        set({ reveal: true });
      }
      for (let r = 0; r < P.rep; r++) {
        set({ phase: P.rep > 1 ? `${langNameOf(it.en)} 듣기 ${r + 1}/${P.rep}` : `${langNameOf(it.en)} 듣기` });
        await sayAsync(it.en, voiceCodeOf(it.en), P.rate, it.who);
        if (!alive()) return;
        for (let k = P.gap; k > 0; k--) {
          set({ phase: `따라 말해 보세요 · ${k}` });
          await wait(1000);
          if (!alive()) return;
        }
      }
      if (P.order === 'en-ko') {
        set({ phase: '뜻 듣기' });
        for (const m of meaningParts(it.ko, it.en)) {
          await sayAsync(m.text, m.lang, m.lang === 'ko-KR' ? 1 : P.rate);
          if (!alive()) return;
        }
      }
      st.current.heard.add(it.en);
      await wait(450);
      if (!alive()) return;
      const n = listRef.current().length || 1;
      set({ i: (st.current.i + 1) % n, reveal: false, phase: '' });
      if (!listenPrefs.get().auto) {
        set({ playing: false });
        return;
      }
    }
    if (t === tok.current) set({ playing: false });
  };

  // 화면을 닫으면 멈춰요
  useEffect(
    () => () => {
      tok.current += 1;
      if (timer.current) clearTimeout(timer.current);
      stopSpeaking();
    },
    [],
  );
  // 화면을 떠나는 순간(닫기 · 뒤로 가기) 바로 멈춰요 — 닫히는 움직임 동안 재생이 다음 문장을 읽기 시작해 라이브러리 · 홈에서 소리가 났어요 (점검 2026-12-09)
  useCloseOnBlur(stop);

  return { state: view, play, stop, set };
}
