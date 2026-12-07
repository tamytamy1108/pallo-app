/**
 * 라이브러리 상황 맵 — 모든 맵 · 모든 퀘스트 · 모든 단계 · 초급 · 중급 · 고급 시나리오 (영어 · 일본어 · 최종 점검 2026-12-07).
 * 화면을 누르는 시나리오는 scripts/qa (sitmap-*), 여기는 화면에 나올 글 · 칸이 빠짐없이 맞게 있는지 데이터로 봐요.
 * 이미 따로 보는 것: 상황 퀴즈 15문제 · 보기 (quiz-items) · 영어 보기 뜻 (en-opt-ko) · 직원 말 뜻 (quiz-line-ko) · 일본어 낱말 뜻 (ja-gloss) · 일본어 힌트 (ja-hints-*)
 */
import { ICO } from '@/components/library/world/scenes';
import { getMaps, toSituationMaps, type SituationMap } from '@/data/maps';
import { SCENE_CONTENT, levelWords, type Moment, type SceneContent } from '@/data/situation-content';
import { SCENE_STEPS, SCENE_TIERS, sceneStepKey, sceneTierSteps, tierOf, type QuizLevel } from '@/data/situation';

const NOW = new Date(2026, 11, 7);
const { maps, soon } = toSituationMaps(getMaps(), NOW);
const TIERS = SCENE_TIERS.map((t) => t.lv);
const HANGUL = /[가-힣]/;
const KANA = /[ぁ-んァ-ヶ]/;
const KANJI = /[一-龯]/;
const LATIN = /[A-Za-z]/;

type Quest = { map: SituationMap; no: number; id: string; title: string; sub: string; icon: string; c: SceneContent };
const quests: Quest[] = maps.flatMap((map) =>
  map.scenes.map((s) => ({ map, no: s.no, id: s.contentId ?? '', title: s.title, sub: s.sub, icon: s.icon, c: SCENE_CONTENT[s.contentId ?? ''] })),
);
const ja = (q: Quest) => q.map.lang === 1;
const tag = (q: Quest) => `${q.map.id} ${q.no}번 '${q.title}'`;

/** 실패하면 무엇이 · 어디서 잘못됐는지 한꺼번에 보여 줘요 */
const none = (bad: string[]) => expect(bad).toEqual([]);

/** 글 모두 (깊이 따라가며) — [경로, 글] */
function strings(v: unknown, at = ''): [string, string][] {
  if (typeof v === 'string') return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${at}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => strings(x, at ? `${at}.${k}` : k));
  return [];
}

describe('맵 목록 (칩)', () => {
  test('영어 · 일본어 맵이 넷씩 · 여행 → 비즈니스 → 카페 → 캠퍼스 순서 · 언어마다 커밍순 칩 하나', () => {
    const titles = (lang: number) => maps.filter((m) => m.lang === lang).map((m) => m.title);
    expect(titles(0)).toEqual(['여행', '비즈니스', '카페', '캠퍼스']);
    expect(titles(1)).toEqual(['여행', '비즈니스', '카페', '캠퍼스']);
    expect(soon.filter((s) => s.lang === 0)).toHaveLength(1);
    expect(soon.filter((s) => s.lang === 1)).toHaveLength(1);
  });
  test('NEW 는 캠퍼스만 · 숨긴 샘플 맵(공항)은 안 보여요', () => {
    expect(maps.filter((m) => m.isNew).map((m) => m.id)).toEqual(['campus', 'ja-campus']);
    expect(maps.some((m) => m.id === 'airport')).toBe(false);
  });
  test('맵마다 이름 · 머리 글자 · 소개 · 색이 있어요', () => {
    none(maps.filter((m) => !m.title.trim() || !m.series.trim() || !m.about.trim() || !/^#[0-9A-Fa-f]{6}$/.test(m.c)).map((m) => m.id));
  });
});

describe('퀘스트 (맵마다 8개)', () => {
  test('8개 맵 × 8개 = 퀘스트 64개를 다 봐요 (영어 32 · 일본어 32)', () => {
    expect(quests).toHaveLength(64);
    expect(quests.filter(ja)).toHaveLength(32);
  });
  test('맵마다 1~8번 · 콘텐츠가 있어요 (없으면 퀘스트를 열어도 빈 화면)', () => {
    none(maps.filter((m) => m.scenes.map((s) => s.no).join() !== '1,2,3,4,5,6,7,8').map((m) => `${m.id}: ${m.scenes.map((s) => s.no)}`));
    none(quests.filter((q) => !q.c).map((q) => `${tag(q)} 콘텐츠 ${q.id} 없음`));
  });
  test('퀘스트 이름(한국어)은 맵 안에서 겹치지 않고 · 부제는 그 맵 언어', () => {
    const bad: string[] = [];
    for (const m of maps) {
      const names = m.scenes.map((s) => s.title);
      names.forEach((n, i) => names.indexOf(n) !== i && bad.push(`${m.id} 이름 겹침 '${n}'`));
    }
    for (const q of quests) {
      if (!HANGUL.test(q.title)) bad.push(`${tag(q)} 이름이 한국어가 아님`);
      if (!q.sub.trim()) bad.push(`${tag(q)} 부제 없음`);
      else if (ja(q) ? !KANA.test(q.sub) && !KANJI.test(q.sub) : !LATIN.test(q.sub) || HANGUL.test(q.sub)) bad.push(`${tag(q)} 부제 '${q.sub}' 언어가 맞지 않음`);
    }
    none(bad);
  });
  test('지도 정류장 아이콘이 모두 그려져요 (모르는 아이콘이면 빈 정류장)', () => {
    none(quests.filter((q) => !ICO[q.icon]).map((q) => `${tag(q)} 아이콘 '${q.icon}'`));
  });
});

describe('단계 · 난이도 (64 퀘스트 × 5 단계 × 초급 · 중급 · 고급)', () => {
  const lvOk = (mo: Moment, where: string, q: Quest, bad: string[]) => {
    if (!mo.staff?.[0]?.trim() || !mo.staff?.[1]?.trim()) bad.push(`${tag(q)} ${where} 상대 말 · 뜻 없음`);
    if (!mo.ko?.trim()) bad.push(`${tag(q)} ${where} 상황 설명 없음`);
    for (const lv of [0, 1, 2, 3, 4]) {
      const t = mo.lv?.[lv]?.trim();
      if (!t) bad.push(`${tag(q)} ${where} 레벨 ${lv} 문장 없음`);
      else if (ja(q) ? HANGUL.test(t) || (!KANA.test(t) && !KANJI.test(t)) : HANGUL.test(t) || !LATIN.test(t)) bad.push(`${tag(q)} ${where} 레벨 ${lv} '${t}' 언어가 맞지 않음`);
      if (!mo.kos?.[lv]?.trim()) bad.push(`${tag(q)} ${where} 레벨 ${lv} 뜻 없음`);
    }
  };
  test('미션 익히기 · 상황 롤플레이: 도착 · 미션 3개 · 돌발 · 마무리 문장이 레벨마다 있어요', () => {
    const bad: string[] = [];
    for (const q of quests) {
      const f = q.c.flow;
      if (f.mis.length !== 3) bad.push(`${tag(q)} 미션 ${f.mis.length}개`);
      lvOk(f.arrive, '도착', q, bad);
      f.mis.forEach((m, i) => {
        lvOk(m, `미션 ${i + 1}`, q, bad);
        if (!m.t?.trim() || !m.sit?.trim() || !m.re?.trim()) bad.push(`${tag(q)} 미션 ${i + 1} 이름 · 상황 · 반응 없음`);
      });
      lvOk(f.twist, '돌발', q, bad);
      if (!f.twist.k?.trim()) bad.push(`${tag(q)} 돌발 이름 없음`);
      if (!f.end?.[0]?.trim() || !f.end?.[1]?.trim()) bad.push(`${tag(q)} 마무리 말 없음`);
      if (!f.who?.trim() || !f.role?.trim()) bad.push(`${tag(q)} 상대 이름 · 역할 없음`);
    }
    none(bad);
  });
  test('Word Bank: 난이도마다 짝 10개 이상 · 낱말 · 뜻 빠짐없고 겹치지 않아요', () => {
    const bad: string[] = [];
    for (const q of quests)
      for (const lv of TIERS) {
        const { bank } = levelWords(q.c, lv);
        const name = tierOf(lv).name;
        if (bank.length < 10) bad.push(`${tag(q)} ${name} 짝 ${bank.length}개`);
        const words = bank.map((r) => r[1].trim());
        words.forEach((w, i) => {
          if (!w || !bank[i][3]?.trim()) bad.push(`${tag(q)} ${name} ${i + 1}번 낱말 · 뜻 없음`);
          else if (words.indexOf(w) !== i) bad.push(`${tag(q)} ${name} '${w}' 두 번`);
        });
      }
    none(bad);
  });
  test('표현 카드: 난이도마다 표현 · 뜻 · 예문이 있어요', () => {
    const bad: string[] = [];
    for (const q of quests)
      for (const lv of TIERS) {
        const { expr } = levelWords(q.c, lv);
        if (expr.length < 3) bad.push(`${tag(q)} ${tierOf(lv).name} 표현 ${expr.length}개`);
        expr.forEach((e, i) => (!e[0]?.trim() || !e[1]?.trim() || !e[2]?.trim()) && bad.push(`${tag(q)} ${tierOf(lv).name} 표현 ${i + 1} 빈 칸`));
      }
    none(bad);
  });
  test('AI 미션 대화: 미션 3개 다음에 묻는 질문 6개 · 질문마다 추천 대답', () => {
    const bad: string[] = [];
    for (const q of quests) {
      if (q.c.more.length < 6) bad.push(`${tag(q)} 질문 ${q.c.more.length}개`);
      q.c.more.forEach((m, i) => (!m[0]?.trim() || !m[1]?.trim() || !m[2]?.length || m[2].some((r) => !r.trim())) && bad.push(`${tag(q)} 질문 ${i + 1} 빈 칸`));
    }
    none(bad);
  });
  test('난이도별 진도 칸이 퀘스트 · 단계 · 난이도마다 따로 (겹치면 다른 난이도 진도가 섞여요)', () => {
    const keys = new Map<string, string>();
    const bad: string[] = [];
    for (const q of quests)
      for (const s of SCENE_STEPS)
        for (const lv of TIERS) {
          const k = sceneStepKey(q.id, s.id, lv as QuizLevel);
          const who = `${q.id} ${s.id} ${tierOf(lv).name}`;
          if (keys.has(k)) bad.push(`${who} = ${keys.get(k)} (${k})`);
          keys.set(k, who);
        }
    none(bad);
    expect(keys.size).toBe(quests.length * SCENE_STEPS.length * TIERS.length);
    // 한 난이도에서 끝낸 단계는 다른 난이도에 안 보여요
    const done = new Set([sceneStepKey('travel-1', 'mis', 2)]);
    expect(sceneTierSteps('travel-1', 2, (k) => done.has(k))).toEqual([true, false, false, false, false]);
    expect(sceneTierSteps('travel-1', 1, (k) => done.has(k))).toEqual([false, false, false, false, false]);
  });
});

describe('글 점검 (모든 퀘스트 글 · 영어 · 일본어)', () => {
  const all = quests.flatMap((q) => [...strings(q.c).map(([p, s]): [Quest, string, string] => [q, p, s]), [q, 'title', q.title] as [Quest, string, string], [q, 'sub', q.sub] as [Quest, string, string]]);
  test('undefined · null · NaN · TODO · {} 같은 덜 된 글이 없어요', () => {
    none(all.filter(([, , s]) => /\bundefined\b|\bnull\b|\bNaN\b|TODO|FIXME|XXX|\{\{|\}\}|\$\{/.test(s)).map(([q, p, s]) => `${tag(q)} ${p}: '${s}'`));
  });
  test('앞뒤 빈칸 · 두 칸 띄어쓰기 · 같은 문장부호 두 번이 없어요', () => {
    none(
      all
        .filter(([, , s]) => s.length > 0 && (s !== s.trim() || / {2,}/.test(s) || /([!?,。、])\1|(?<!\.)\.\.(?!\.)/.test(s)))
        .map(([q, p, s]) => `${tag(q)} ${p}: '${s}'`),
    );
  });
  test('일본어 맵 문장에 한글이 섞이지 않고 · 영어 맵 문장에 일본어가 섞이지 않아요 (뜻 · 설명 칸은 한국어)', () => {
    const bad: string[] = [];
    for (const q of quests) {
      const f = q.c.flow;
      const lines = [f.arrive, ...f.mis, f.twist].flatMap((m) => [m.staff[0], ...m.lv]).concat(f.end[0], ...q.c.more.flatMap((m) => [m[0], ...m[2]]));
      for (const t of lines) if (ja(q) ? HANGUL.test(t) : KANA.test(t) || HANGUL.test(t)) bad.push(`${tag(q)} '${t}'`);
      const kos = [f.arrive, ...f.mis, f.twist].flatMap((m) => [m.staff[1], m.ko, ...m.kos]).concat(f.end[1], ...q.c.more.map((m) => m[1]));
      for (const t of kos) if (!HANGUL.test(t)) bad.push(`${tag(q)} 뜻 '${t}' 이 한국어가 아님`);
    }
    none(bad);
  });
});
