import { levelWords, SCENE_CONTENT } from '@/data/situation-content';
import { autoRuby, kanaRuby } from '@/data/ja/furigana';
import { voiceReading } from '@/data/ja/voice-reading';
import { voiceTextOf } from '@/lib/tts';

/** 화면 초급(히라가나)에 보이는 읽기 — 로마자 표시 빼고 */
const shownKana = (w: string) => kanaRuby(autoRuby(w)).replace(/《[^》]*》/g, '').replace(/​/g, '');

/**
 * 테스트 앱 2026-12-10: 퀘스트 02 자리 찾기 Word Bank 에서 화면의 낱말과 다른 소리.
 * 화면은 사전 읽기(空いて → あいて)를 보여 주는데 기기 음성엔 한자를 그대로 보내서 기기가 다른 읽기(すいて)를 골랐어요.
 */
describe('일본어 읽어 주기 = 화면 읽기', () => {
  it('낱말 하나는 화면 읽기 그대로 가나로', () => {
    expect(voiceReading('空いて')).toBe('あいて');
    expect(voiceReading('暇')).toBe('ひま');
    expect(voiceReading('カウンター席')).toBe('カウンターせき');
    expect(voiceReading('暇《ひま》')).toBe('ひま');
  });

  it('문장은 한 글자 한자만 가나로 · 두 글자 낱말은 그대로', () => {
    expect(voiceReading('空いて いる 席は ありますか？')).toBe('あいて いる せきは ありますか？');
    expect(voiceReading('ただいま 満席です。')).toBe('ただいま 満席です。');
  });

  it('한자가 없는 글 · 영어는 그대로', () => {
    expect(voiceReading('Is this chair free?')).toBe('Is this chair free?');
    expect(voiceReading('コンセント')).toBe('コンセント');
  });

  it('모든 상황 맵 Word Bank 일본어 낱말: 기기 음성에 보낼 글 = 화면 초급 읽기 (사전에 없는 낱말은 화면도 한자 그대로)', () => {
    const bad: string[] = [];
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      for (const lv of [1, 2, 3]) {
        for (const row of levelWords(c, lv).bank) {
          const w = row[1];
          if (!/[㐀-鿿]/.test(w)) continue;
          const sent = voiceReading(w);
          if (sent.replace(/\s/g, '') !== shownKana(w).replace(/\s/g, '')) bad.push(`${id} L${lv} ${w} → ${sent} (화면 ${shownKana(w)})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('상황 퀴즈 빈칸 낱말 보기도 같아요', () => {
    const bad: string[] = [];
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      for (const q of c.quiz) {
        for (const w of [q[4], ...q[7]]) {
          if (!w || !/[㐀-鿿]/.test(w)) continue;
          const sent = voiceReading(w);
          if (sent.replace(/\s/g, '') !== shownKana(w).replace(/\s/g, '')) bad.push(`${id} ${w} → ${sent} (화면 ${shownKana(w)})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('기기 음성에 실제로 보내는 글(voiceTextOf)도 화면 읽기 — lib/tts 가 voiceReading 을 거쳐요', () => {
    expect(voiceTextOf('空いて')).toBe('あいて');
  });
});

describe('리뷰 고침 (2026-12-10)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { voiceTextOf } = require('@/lib/tts') as typeof import('@/lib/tts');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { JA_SAY } = require('@/data/ja/say-fix') as typeof import('@/data/ja/say-fix');
  test('손으로 정한 읽기(JA_SAY)가 화면 읽기보다 먼저 — 고침표의 모든 줄이 그 소리로 나가요', () => {
    for (const [key, want] of Object.entries(JA_SAY)) expect([key, voiceTextOf(key)]).toEqual([key, want.replace(/[’‘]/g, "'")]);
  });
  test('띄어 쓰지 않은 일본어 문장은 낱말 카드가 아니에요 (두 글자 이상 낱말은 그대로)', () => {
    expect(voiceReading('窓側の席をお願いします')).not.toBe('まどがわのせきをおねがいします');
    expect(voiceReading('窓側の席をお願いします')).toContain('窓側');
  });
});
