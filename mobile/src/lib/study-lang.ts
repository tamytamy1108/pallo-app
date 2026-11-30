/**
 * 지금 공부하는 언어 (레슨 화면 한 곳에서 정해요). 영어가 기본이고, 일본어 레슨 화면(/lessonja)이 열려 있는 동안만 'ja'.
 * - 음성 인식 언어 (lib/speech) · 따라 말하기 카드 모드 (shadow-task) · 입력 안내 글이 이 값을 봐요.
 * - 읽어 주기(lib/tts)는 글자를 보고 스스로 정해요 — 가나 · 한자가 있으면 일본어 목소리.
 */
export type StudyLang = 'en' | 'ja';

let current: StudyLang = 'en';

export const getStudyLang = () => current;
export const setStudyLang = (lang: StudyLang) => {
  current = lang;
};

/**
 * 화면이 열려 있는 동안 일본어로 잡아 둬요 (useEffect 에서 부르고, 돌려주는 함수로 놓아요).
 * 다음 단계로 넘어가면 새 화면이 먼저 열리고 앞 화면이 늦게 닫혀요 — 앞 화면이 닫히며 영어로 되돌리면
 * 새 화면이 영어로 돌아가 버려서(카드 소리 · 음성 인식 언어), 잡고 있는 화면이 하나도 없을 때만 영어로 돌려요.
 */
let holds = 0;
export const holdStudyLang = (lang: StudyLang) => {
  holds += 1;
  current = lang;
  return () => {
    holds -= 1;
    if (holds <= 0) {
      holds = 0;
      current = 'en';
    }
  };
};

/** 음성 인식 · 읽어 주기 언어 코드 */
export const speechLocale = (lang: StudyLang = current) => (lang === 'ja' ? 'ja-JP' : 'en-US');

/** 언어 이름 (안내 글: '일본어로 적어 보세요') */
export const studyLangKo = (lang: StudyLang = current) => (lang === 'ja' ? '일본어' : '영어');

/** 가나 · 한자가 들어 있는 글인지 */
export const hasJapanese = (s: string) => /[\u3005\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/.test(s);

/* ---- 문장 글자로 알아보기 (상황 맵 일본어 버전): 화면이 언어를 따로 넘기지 않아도, 문장에 가나 · 한자가 있으면 일본어 ----
 * 일본어 상황 맵 콘텐츠는 구절(文節)마다 띄어 써요 ("窓側の 席を お願いします。") — 띄어 쓴 조각이 따라 말하기 카드가 돼요. */
export const isJaText = (s: string | null | undefined) => !!s && hasJapanese(s);

/** 읽어 주기 · 음성 인식 언어 코드 (문장 글자로) */
export const voiceCodeOf = (s: string | null | undefined) => (isJaText(s) ? 'ja-JP' : 'en-US');

/** 화면 글: '영어로 말해요' · '일본어로 말해요' — 문장이 일본어거나 일본어 레슨 중이면 일본어 */
export const langNameOf = (s: string | null | undefined) => (isJaText(s) ? '일본어' : studyLangKo());

/** 일본어는 띄어쓰기를 빼고 읽어요 (구절 사이에서 끊어 읽지 않게) */
export const forVoice = (s: string) => (isJaText(s) ? s.replace(/\s+/g, '') : s);
