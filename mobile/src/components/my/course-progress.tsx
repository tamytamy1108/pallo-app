import { useQuery } from '@tanstack/react-query';
import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useMemo, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { ClassProgressLevel } from '@/api/class-progress';
import { bookShelfQuery } from '@/api/queries';
import { useClassProgress } from '@/api/use-class-progress';
import { LangChips } from '@/components/library/lib-head';
import { Pressable } from '@/components/ui/pressable';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { CalArrow } from '@/components/ui/cal-arrow';
import { calendar } from '@/components/ui/calendar';
import { TodayMark } from '@/components/ui/today-mark';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { isSessionKind, lessonName, levelLabel, STAGES, stepsOf, unitId, type Lesson, type StudyLevel } from '@/data/library';
import { useMe } from '@/state/me';
import { sfx } from '@/lib/feedback';
import { useDoneCount } from '@/state/progress';

/** 책장 순서 (라이브러리와 같아요: 영어 · 일본어 · 중국어 · 스페인어) */
const LANG_INDEX = { en: 0, ja: 1, zh: 2, es: 3 } as const;

/** 과 하나의 단계 수 (일본어 히라가나 · 카타카나 과처럼 과마다 다를 수 있어요) */
const stepsOfLesson = (L: StudyLevel, ls: Lesson) => STAGES.reduce((n, s) => n + stepsOf(L, ls)[s].length, 0);

/** 차례대로 놓인 과 (번호 순 · total 까지) */
const orderedLessons = (L: StudyLevel) => [...L.lessons].sort((a, b) => a.no - b.no).slice(0, L.total ?? L.lessons.length);

/** 프리토킹 레벨 (Lv.3 · 4 · 일본어 13 · 14) — 교재 진도 없이 수업해요 */
const isFreeTalk = (lv: number) => lv % 10 >= 3;

/**
 * 교재 전체 진도 시트 (지점 안내의 '전체 진도' 칸에서 열어요): 위에서 레벨(Lv.0 ~ 4)을 고르고,
 * 달력에 수업 날마다 그날 과 · 내 진도 색. 교재는 17 /library/books 에서 받은 내 언어 책장이에요 (처음엔 내 레벨).
 * 반 진도(날마다 과 · 휴무 · 주차)는 서버가 지점 진도 관리 값으로 계산해 줘요 (GET /me/week-lessons · api/use-class-progress).
 */
export function CourseProgressSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const shelf = useQuery(bookShelfQuery()).data;
  const progress = useClassProgress();
  const myLang = useMe((m) => m.lang);
  // 교재가 들어온 언어 (영어 · 일본어) — 위에서 고르고, 처음엔 내 언어
  const langs = (shelf ?? []).map((bs, i) => (bs.some((b) => b.study) ? i : -1)).filter((i) => i >= 0);
  const [lang, setLang] = useState<number>(LANG_INDEX[myLang]);
  const books = shelf?.[lang] ?? [];
  /** 고른 레벨 (책 이름) — 안 골랐으면 내 교재 레벨 (서버 반 진도) */
  const [pick, setPick] = useState<string | null>(null);
  const book = books.find((b) => (b.lab ?? b.l) === pick) ?? books.find((b) => b.study?.lv === progress.view.myLv) ?? books[0];
  const L = book?.study;
  const P = L ? progress.view.levelOf(L.lv) : null;
  /** 반 진도가 없을 때 안내 — 지점 회원 아님 · 프리토킹 · 지점이 진도를 아직 안 정함 */
  const emptyText =
    progress.view.myLv == null ? '지점 회원이 되면 반 진도가 여기에 보여요' : L && isFreeTalk(L.lv) ? '프리토킹 레벨은 교재 진도 없이 수업해요' : '지점에서 반 진도를 정하면 여기에 보여요';
  return (
    <Sheet open={open} onClose={onClose} title="전체 진도" tall label="전체 진도">
      {/* 언어 고르기: 상황 맵과 같은 언어 칩 */}
      {langs.length > 1 && <LangChips langs={langs} current={lang} onPick={setLang} />}
      <View style={styles.lvRow} accessibilityRole="tablist">
        {books.map((b) => {
          const name = b.lab ?? b.l;
          const on = b === book;
          return (
            <Pressable
              key={b.id}
              onPress={() => {
                sfx('tap');
                setPick(name);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${name} ${b.s ?? ''}`}
              style={[styles.lvBtn, on && styles.lvOn]}>
              <PText style={[styles.lvT, on && styles.lvTOn]}>{name}</PText>
            </Pressable>
          );
        })}
      </View>
      {L && progress.isPending ? (
        <LoadingState />
      ) : L && progress.isError ? (
        <ErrorState message="반 진도를 불러오지 못했어요" onRetry={() => void progress.refetch()} />
      ) : L && P?.courseRange ? (
        <CourseBody key={L.lv} onClose={onClose} L={L} lessons={orderedLessons(L)} P={P} />
      ) : book ? (
        <View style={[styles.hero, { backgroundColor: book.c }]}>
          <PText style={styles.heroK}>
            {book.lab ?? book.l}
            {L ? '' : ' · 커밍순'}
          </PText>
          <PText style={styles.heroT}>{book.s ?? book.n}</PText>
          <PText style={styles.heroS}>{L ? emptyText : '교재가 들어오면 진도가 여기에 보여요'}</PText>
        </View>
      ) : null}
    </Sheet>
  );
}

function Legend({ swatch, t }: { swatch: ViewStyle; t: string }) {
  return (
    <View style={styles.lg}>
      <View style={[styles.sw, swatch]} />
      <PText style={styles.lgT}>{t}</PText>
    </View>
  );
}

/** 수업 날 = 과 · 칸, 휴무 날 = 쉬는 까닭, 레벨 테스트 날 */
/** slot: 0 = 월화토 A과 · 1 = 수목일 B과 */
type ClassDay = { ls?: Lesson; slot?: 0 | 1; off?: string; test?: boolean };

/** 'YYYY-MM-DD' (기기 달력 날짜 — 서버 날짜 글자와 맞춰 찾아요) */
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 'YYYY-MM-DD' → 그날 0시 (기기 시간대) */
const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** 서버가 준 날짜별 반 진도를 달력 칸 값으로 (과 번호 → 앱 과) */
function classDays(P: ClassProgressLevel, lessons: Lesson[]) {
  const byDay = new Map<string, ClassDay>();
  for (const d of P.days) {
    if (d.kind === 'CLASS') {
      const ls = lessons.find((x) => x.no === d.lessonNo);
      if (ls) byDay.set(d.date, { ls, slot: d.slot === 'B' ? 1 : 0 });
    } else if (d.kind === 'OFF') {
      byDay.set(d.date, { off: d.reason ?? '휴무' });
    } else if (d.kind === 'LEVEL_TEST') {
      byDay.set(d.date, { off: d.reason ?? '레벨 테스트', test: true });
    }
  }
  return byDay;
}

/** 월요일부터 시작하는 달력 칸 (앞뒤 빈칸은 null) */
function monthCells(y: number, m: number) {
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return cells;
}

const WEEK_HEAD = ['월', '화', '수', '목', '금', '토', '일'];
/** 달력 칸을 한 주(7칸)씩 묶어요 */
const weeksOf = <T,>(cells: T[]): T[][] => Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7));

/** 한 레벨의 전체 진도: 달력에 수업 날마다 그날 나가는 과 · 내 진도 색 (날마다 과 · 휴무 · 주차는 서버 반 진도) */
function CourseBody({ onClose, L, lessons, P }: { onClose: () => void; L: StudyLevel; lessons: Lesson[]; P: ClassProgressLevel }) {
  const range = P.courseRange!;
  const first = parseDay(range.start);
  const last = parseDay(range.end);
  const byDay = useMemo(() => classDays(P, lessons), [P, lessons]);
  const today = new Date();
  const [month, setMonth] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const canPrev = new Date(month.y, month.m, 1) > first;
  const canNext = new Date(month.y, month.m + 1, 0) < last;
  const move = (n: number) => {
    sfx('tap');
    setMonth(({ y, m }) => ({ y: new Date(y, m + n, 1).getFullYear(), m: new Date(y, m + n, 1).getMonth() }));
  };
  const openUnit = (no: number) => {
    sfx('tap');
    onClose();
    runAfterSheetClose(() => router.push(`/unit/${unitId(L.lv, no)}` as Href));
  };
  return (
    <>
      <View style={[styles.hero, { backgroundColor: L.c }]}>
        <PText style={styles.heroK}>
          {levelLabel(L)} · {P.course?.lessonCount ?? lessons.length}{isSessionKind(L.kind) ? '회' : '과'} · {range.totalWeeks}주 과정
        </PText>
        <PText style={styles.heroT}>{L.series}</PText>
        <PText style={styles.heroS}>
          지금 {range.week}주차 · {first.getMonth() + 1}/{first.getDate()} ~ {last.getMonth() + 1}/{last.getDate()}
        </PText>
      </View>

      <View style={styles.cal}>
        <View style={styles.calHd}>
          <Pressable onPress={() => move(-1)} disabled={!canPrev} accessibilityRole="button" accessibilityLabel="이전 달" hitSlop={8} style={[styles.calNav, !canPrev && calendar.navOff]}>
            <CalArrow dir="prev" />
          </Pressable>
          <PText style={styles.calTitle}>
            {month.y}년 {month.m + 1}월
          </PText>
          <Pressable onPress={() => move(1)} disabled={!canNext} accessibilityRole="button" accessibilityLabel="다음 달" hitSlop={8} style={[styles.calNav, !canNext && calendar.navOff]}>
            <CalArrow dir="next" />
          </Pressable>
        </View>
        {/* 줄마다 7칸을 flex 로 나눠요 — 칸 폭을 %로 주면 반올림 때문에 7번째 칸(일)이 다음 줄로 밀려요 */}
        <View>
          <View style={styles.week}>
            {WEEK_HEAD.map((d, i) => (
              <PText key={d} style={[styles.dow, i >= 5 && styles.dowEnd]}>
                {d}
              </PText>
            ))}
          </View>
          {weeksOf(monthCells(month.y, month.m)).map((wk, w) => (
            <View key={`w${w}`} style={styles.week}>
              {wk.map((d, i) =>
                d ? (
                  <DayCell
                    key={dayKey(d)}
                    d={d}
                    cd={byDay.get(dayKey(d))}
                    L={L}
                    isToday={dayKey(d) === dayKey(today)}
                    onPress={() => {
                      // 날짜 아래 카드 대신: 그날 과가 있으면 바로 그 과로
                      const ls = byDay.get(dayKey(d))?.ls;
                      if (ls) openUnit(ls.no);
                    }}
                  />
                ) : (
                  <View key={`e${i}`} style={styles.cell7} />
                ),
              )}
            </View>
          ))}
        </View>
        <View style={styles.legend}>
          <Legend swatch={styles.slotA} t="월 · 화 · 토 (A과)" />
          <Legend swatch={styles.slotB} t="수 · 목 · 일 (B과)" />
          <PText style={styles.lgT}>✓ 다 끝낸 과 · • 하는 중</PText>
          <Legend swatch={styles.swOff} t="휴무 (금 · 공휴일 · 지점 휴무)" />
        </View>
      </View>

    </>
  );
}

/** 달력 칩 글자: 패턴형 · 일본어 Lv.0 ~ 2 '5과' · 토픽형 '#101' · 토론형 · 일본어 Lv.3 · 4 '101' */
const chipOf = (L: StudyLevel, ls: Lesson) => (L.kind === 'topic' ? `#${ls.no}` : isSessionKind(L.kind) || L.kind === 'basic' ? String(ls.no) : `${ls.no}과`);

/** 달력 한 칸: 날짜 + 그날 과 번호 (월화토 노랑 · 수목일 핑크 · 끝냈으면 ✓ · 하는 중이면 •) · 휴무 날은 회색 '휴무' */
function DayCell({ d, cd, L, isToday, onPress }: { d: Date; cd?: ClassDay; L: StudyLevel; isToday: boolean; onPress: () => void }) {
  const ls = cd?.ls;
  const steps = ls ? stepsOfLesson(L, ls) : 0;
  const done = useDoneCount(ls ? `${L.lv}:${ls.no}:` : 'none:');
  const state = !ls ? null : done >= steps ? 'done' : done > 0 ? 'half' : 'todo';
  const date = `${d.getMonth() + 1}월 ${d.getDate()}일${isToday ? ' · 오늘' : ''}`;
  const label = ls ? `${date} · ${lessonName(L, ls)} · ${steps}단계 중 ${done}단계` : cd?.test ? `${date} · ${cd.off}` : cd?.off ? `${date} · ${cd.off} 휴무` : date;
  return (
    <Pressable onPress={onPress} disabled={!ls} accessibilityRole="button" accessibilityLabel={label} style={[styles.cell7, styles.dayCell]}>
      <View style={styles.dateN}>
        <TodayMark show={isToday}>
          <PText style={styles.dateT}>{d.getDate()}</PText>
        </TodayMark>
      </View>
      {ls && (
        <View style={[styles.lsChip, cd?.slot === 1 ? styles.slotB : styles.slotA]}>
          <PText style={styles.lsChipT}>
            {chipOf(L, ls)}
            {state === 'done' ? ' ✓' : state === 'half' ? ' •' : ''}
          </PText>
        </View>
      )}
      {cd?.off && (
        <View style={[styles.lsChip, styles.swOff]}>
          <PText style={[styles.lsChipT, styles.offT]}>{cd.test ? '테스트' : '휴무'}</PText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 6 },
  lg: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sw: { width: 10, height: 10, borderRadius: 3 },
  lgT: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  lvRow: { flexDirection: 'row', gap: 6 },
  lvBtn: { flex: 1, height: 36, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  lvOn: { backgroundColor: Colors.ink },
  lvT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  lvTOn: { color: Colors.white },
  hero: { padding: 16, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, gap: 2 },
  heroK: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)', letterSpacing: 0.3 },
  heroT: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, color: Colors.white },
  heroS: { marginTop: 4, fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.white },
  cal: { padding: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, gap: 8 },
  calHd: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calTitle: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  calNav: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.white },
  week: { flexDirection: 'row' },
  dow: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: Font.body900, fontSize: 11.5, lineHeight: 18, color: Colors.inkSub },
  dowEnd: { color: Colors.rosePink },
  cell7: { flex: 1, minWidth: 0, height: 54 },
  dayCell: { alignItems: 'center', paddingTop: 4, gap: 3, borderRadius: 10 },
  dateN: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dateT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  lsChip: { minWidth: 34, maxWidth: '100%', paddingHorizontal: 3, height: 18, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  lsChipT: { fontFamily: Font.body900, fontSize: 10, lineHeight: 14, fontVariant: ['tabular-nums'] },
  slotA: { backgroundColor: Colors.yellow, borderWidth: 1.5, borderColor: Colors.ink },
  slotB: { backgroundColor: '#F7C9D5', borderWidth: 1.5, borderColor: Colors.ink },
  swOff: { backgroundColor: Colors.line },
  offT: { color: Colors.inkSub },
  rowT: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19 },
  rowS: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  cnt: { minWidth: 46, height: 26, paddingHorizontal: 8, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EEE2' },
  cntAll: { backgroundColor: Colors.purple },
  cntT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  cntTAll: { color: Colors.white },
});
