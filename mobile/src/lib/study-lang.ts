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

/** 음성 인식 · 읽어 주기 언어 코드 */
export const speechLocale = (lang: StudyLang = current) => (lang === 'ja' ? 'ja-JP' : 'en-US');

/** 언어 이름 (안내 글: '일본어로 적어 보세요') */
export const studyLangKo = (lang: StudyLang = current) => (lang === 'ja' ? '일본어' : '영어');

/** 가나 · 한자가 들어 있는 글인지 */
export const hasJapanese = (s: string) => /[\u3040-\u30ff\u3400-\u9fff]/.test(s);
