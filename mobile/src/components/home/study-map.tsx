import { useQuery } from '@tanstack/react-query';
import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type TextStyle } from 'react-native';
import Animated, { css, cubicBezier } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import { bookShelfQuery } from '@/api/queries';
import { useClassProgress } from '@/api/use-class-progress';
import { useStudyMapUnits, type MapUnit } from '@/api/use-study-map';
import { lockedChapter } from '@/components/common/trial-guide';
import { pickIsland, setLib } from '@/components/library/library-state';
import { lessonBase, preloadLesson } from '@/components/library/open-step';
import { Pressable } from '@/components/ui/pressable';
import { XmasBackLayer, XmasGarland } from '@/components/home/christmas';
import { NewYearBackLayer, NewYearBanner } from '@/components/home/new-year';
import { CurrentFx, hopPath, NodeHop, Rider, useRiderHop, type HopPoint } from '@/components/home/map-current';
import { buildWhere, Celebrate, type CelebrateResult } from '@/components/lesson/celebrate';
import { unitCourse } from '@/components/lesson/use-step-finish';
import { Raised } from '@/components/ui/raised';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { DARK_THEME, isSpecialSeason, NEWYEAR } from '@/constants/season';
import { Colors, Spacing } from '@/constants/theme';
import { chestReward } from '@/data/home';
import { JA_LEVELS } from '@/data/ja/levels';
import { nowStepIndex, stepKick, stepsOf, stepTitle, type StudyLevel } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { STAGES } from '@/data/mock';
import { sfx } from '@/lib/feedback';
import { useStill } from '@/lib/motion';
import { chestKey, markChestOpened, useChestOpened } from '@/state/chest';
import { rewardMark, sparksSince } from '@/state/ledger';
import { clearPos, DAILY_GOAL, getTodayDone, isDone, markDone, setLastStep, stepKey, useDoneCount, useLastStep } from '@/state/progress';

import { canUse } from '@/state/access';
import { useMe } from '@/state/me';
import { onHomeFocus } from '@/state/home-map-focus';
import { onSkipPass } from '@/state/skip-test';

import { ChestCelebrate } from './chest-celebrate';
import { ARROW_PATH, CHECK_PATH, LineIcon } from './icons';
import { SeasonLayer } from './season-deco';
import { useSeason } from './use-season';
import { SkipSheet } from './skip-sheet';
import { StopPopup, type StartMode } from './stop-popup';
import { TreasureChest } from './treasure-chest';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';
import { LangChips } from '@/components/library/lib-head';
import { LAUNCH } from '@/constants/launch';

const NODE = 64;
const NODE_CUR = 78;
/** 정류장 이름 칸 최대 폭 · 카드 가장자리에서 띄울 거리 */
const LABEL_MAX = 180;
const LABEL_EDGE = 8;
/** 다 끝낸 과: 캐릭터가 상자 옆 이만큼 떨어져 서요 (rider = 카드 안쪽 방향) */
const RIDER_BESIDE_CHEST = 56;
const LOCK_PATH = 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3';
const ZIG = [-1, 0, 1, 0]; // 왼쪽 → 가운데 → 오른쪽 → 가운데 … 꼬불꼬불 (프로토타입과 같아요)
/** 내 교재 레벨을 모를 때(반 진도 없음 · 받는 중) 홈 맵 레벨 — 내 레벨은 서버 반 진도(api/use-class-progress myLv) */
const DEFAULT_LV = 1;

/** 홈 맵에서 고를 수 있는 교재: 영어 Lv.0 ~ 4 · 일본어 Lv.0 ~ 4 (레벨 코드 10 ~ 14 · data/ja/levels) */
const MAP_LEVELS: StudyLevel[] = [...STUDY_LEVELS, ...JA_LEVELS];
/** 레벨 바꾸기 시트: 언어를 먼저 고르고 그 언어의 교재 레벨을 골라요 */
const LEVEL_GROUPS = [
  // lang = 언어 번호 (LANGS: 0 영어 · 1 일본어)
  { lang: 0, levels: STUDY_LEVELS },
  { lang: 1, levels: JA_LEVELS },
];
/** 레벨 이름: 영어 'Lv.1' · 일본어 '일본어 Lv.0' */
const levelText = (L: StudyLevel) => (L.lang === 'ja' ? `일본어 ${L.lab ?? ''}` : `Lv.${L.lv}`);

/**
 * 레벨 하나(+ 과 하나)의 맵 재료. 맵 모양은 레벨이 달라도 같고, 정류장 수 · 이름만 그 과의 예습 · 본학습 · 복습 단계 (stepsOf) 그대로
 * (Lv.1 · 2 패턴형 8개 · Lv.3 토픽형 10개 · Lv.4 토론형 9개 · 일본어는 교재마다 · 히라가나 · 카타카나 과는 6개).
 * 과 목록(위 칩)은 서버 교재 · 퀴즈 세트예요 (api/use-study-map). no = 앱에 든 과 콘텐츠 번호 — 없으면(레벨 3 · 4 서버 교재) 레벨 기본 단계.
 */
function makeLevelMap(lvWanted: number, no: number | null) {
  const L = MAP_LEVELS.find((x) => x.lv === lvWanted) ?? STUDY_LEVELS.find((x) => x.lv === DEFAULT_LV) ?? STUDY_LEVELS[0];
  const lv = L.lv;
  const ls = no == null ? undefined : L.lessons.find((x) => x.no === no);
  // 일본어는 과마다 단계 이름이 교재 활동 이름이에요 (ACTIVITY 01 · 話してみよう …)
  const byStage = stepsOf(L, ls);
  // 단계 이름은 과 화면 · 완료 화면과 같은 규칙 (data/library stepTitle — 'Word Bank 퀴즈' · 교재 활동 이름 · 일본어 활동 이름)
  const steps = STAGES.flatMap((g) => byStage[g.key].map((s) => ({ id: s.id, stage: g.key, title: stepTitle(s, ls?.data), min: s.min, xp: s.xp })));
  /** 과의 단계마다 끝냈는지 (key = 과 구분 MapUnit.key). count 는 다시 읽을 때를 알리는 값이에요 (끝낸 수가 바뀌면 새로 읽어요) */
  const readDone = (key: string, count: number) => steps.map((s) => count > 0 && isDone(stepKey(lv, key, s.id)));
  const stageOf = (i: number) => STAGES.findIndex((g) => g.key === steps[i].stage);
  const stepHref = (unit: number, step: string) => `${lessonBase(lv)}/${step}?lv=${lv}&unit=${unit}`;
  return { lv, L, label: levelText(L), steps, readDone, stageOf, stepHref };
}
type LevelMap = ReturnType<typeof makeLevelMap>;
const levelMaps = new Map<string, LevelMap>();
/** 레벨 · 과의 맵 재료 (과를 안 주면 레벨 기본 단계) */
const levelMap = (lv: number, no: number | null = null) => {
  const key = `${lv}:${no ?? ''}`;
  const hit = levelMaps.get(key);
  if (hit) return hit;
  const m = makeLevelMap(lv, no);
  levelMaps.set(key, m);
  return m;
};
/** 그 레벨에서 처음 열 과: 마지막으로 연 과 (열 수 있으면) · 없으면 첫 과 · 과가 없으면 undefined */
const startUnit = (units: MapUnit[], lv: number, last: { lv: number; unit: number } | null, allOpen: boolean) => {
  const first = units[0];
  const hit = last?.lv === lv ? units.find((u) => u.key === String(last.unit)) : undefined;
  return hit && (allOpen || hit === first) ? hit : first;
};
/** 홈 맵에서 열 수 있는 레벨인지 (일본어는 출시 뒤) */
const mapOpen = (lv: number) => MAP_LEVELS.some((x) => x.lv === lv && (x.lang !== 'ja' || LAUNCH.japanese));
/** 홈 맵 레벨 = 마지막으로 연 단계의 레벨 (라이브러리 스터디 맵 · 홈 맵 · 레슨이 같은 기록 · 일본어 교재 포함) · 없으면 내 교재 레벨 (서버 반 진도) */
const homeLevel = (last: { lv: number } | null, myLv: number | null) => (last && mapOpen(last.lv) ? last.lv : myLv != null && mapOpen(myLv) ? myLv : DEFAULT_LV);
/** 레벨 시트 언어 칩: 일본어는 출시 전이라 흐리게 · 누르면 '곧 열려요' (constants/launch) */
const langSoon = (i: number) => i === 1 && !LAUNCH.japanese;

type Point = { x: number; y: number };

/** 프로토타입 renderMap 과 같은 계산: 구역 알약 · 정류장 · 보상 상자 위치 */
function layout(width: number, steps: LevelMap['steps']) {
  const amp = width / 2 - 52;
  let y = 26;
  const zones: { y: number; si: number }[] = [];
  const nodes: (Point & { i: number })[] = [];
  steps.forEach((s, i) => {
    const first = i === 0 || steps[i - 1].stage !== s.stage;
    if (first) {
      zones.push({ y: y + (i ? 6 : 0), si: STAGES.findIndex((g) => g.key === s.stage) });
      y += 106;
    }
    nodes.push({ x: Math.round(width / 2 + ZIG[i % 4] * amp), y, i });
    y += 66;
  });
  const chest = {
    x: Math.round(width / 2 + ZIG[steps.length % 4] * amp),
    y: y - 6,
  };
  return { nodes, zones, chest, height: y + 70 };
}

/** 정류장을 잇는 부드러운 곡선 */
const curve = (p: Point[]) => p.map((q, i) => (i === 0 ? `M${q.x},${q.y}` : `C${p[i - 1].x},${(p[i - 1].y + q.y) / 2} ${q.x},${(p[i - 1].y + q.y) / 2} ${q.x},${q.y}`)).join(' ');

/**
 * 홈 스터디 맵 카드: 지금 과 · 과 칩 줄 · 진도 · 꼬불꼬불 단계 길 · 단계 시작 창 · 구간 건너뛰기.
 * onTop = 다음 과로 넘어갈 때 카드 맨 위가 보이게 (홈이 스크롤을 올려요)
 */
export function StudyMap({ onTop }: { onTop?: () => void }) {
  // 마지막으로 연 단계 — 라이브러리 · 홈 맵 · 레슨이 같은 기록을 써요 (프로토타입 ST.last).
  // 맵은 그 과로 열리고, 캐릭터는 그 단계 위에 서요
  const last = useLastStep();
  // 스터디 맵 · Lv 칩으로 고른 레벨 (없으면 마지막으로 연 단계의 레벨)
  const [pickLv, setPickLv] = useState<number | null>(null);
  const [lvOpen, setLvOpen] = useState(false);
  /** 레벨 시트에서 고른 언어 (LEVEL_GROUPS 번호) — 열 때마다 지금 맵의 언어로 */
  const [lvLang, setLvLang] = useState(0);
  const group = LEVEL_GROUPS[lvLang] ?? LEVEL_GROUPS[0];
  /** 긴 이름(Lv.0/0.5)이 있는 언어는 칸을 같이 넓혀 글자 줄을 맞춰요 */
  const wide = group.levels.some((L) => (L.lab ?? '').length > 4);
  // 내 반 진도 (서버 GET /me/week-lessons) — 내 레벨 · 레벨마다 이번 주 과
  const progress = useClassProgress().view;
  const LV = levelMap(pickLv ?? homeLevel(last, progress.myLv)).lv;
  // 비회원은 레벨마다 첫 챕터만 열려요 (state/access) — 잠긴 과는 칩 · 다음 챕터 버튼에서 막아요
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  // 과(칩) 목록: 서버 교재 · 퀴즈 세트 (레벨 0 ~ 2 는 교재 한 권의 세트 · 3 · 4 는 최근 교재 10권)
  const unitsQ = useStudyMapUnits(LV);
  const units = unitsQ.units;
  /** 칩으로 고른 과 (MapUnit.key) — 없으면 마지막으로 연 과 · 첫 과 */
  const [pickKey, setPickKey] = useState<string | null>(null);
  const [seenAt, setSeenAt] = useState(last?.at);
  if (last && last.at !== seenAt) {
    // 다른 곳(라이브러리)에서 새 단계를 열었으면 맵도 그 레벨 · 과로 옮겨요
    setSeenAt(last.at);
    setPickLv(null);
    if (homeLevel(last, progress.myLv) !== LV) setPickKey(null);
    else if (allOpen || String(last.unit) === units[0]?.key) setPickKey(String(last.unit));
  }
  /** 지금 과 — 과 목록을 받기 전이거나 교재가 없으면 undefined */
  const cur = units.find((u) => u.key === pickKey) ?? startUnit(units, LV, last, allOpen);
  const lesson = cur?.key ?? '';
  // 이 과의 맵 재료 (일본어 히라가나 · 카타카나 과처럼 과마다 단계가 다를 수 있어요)
  const M = levelMap(LV, cur?.no ?? null);
  const firstUnit = units[0];
  const isFree = (key: string) => allOpen || key === firstUnit?.key;
  const unitOf = (key: string) => units.find((u) => u.key === key);
  /** 그 과의 단계 목록 (과마다 다를 수 있어요) */
  const stepsAt = (u: MapUnit) => levelMap(LV, u.no).steps;
  const [width, setWidth] = useState(0);
  const [popIdx, setPopIdx] = useState<number | null>(null);
  useCloseOnBlur(() => setPopIdx(null));
  // 단계를 누르면 캐릭터가 그 단계로 깡충깡충 뛰어간 뒤 시작 창이 열려요 (상황 맵과 같아요 · 2026-12-04)
  // 시작 창이 열려 있는 동안은 그 단계 위에 있다가, 창을 닫으면 원래 자리(진도)로
  const hop = useRiderHop();
  const closePop = () => {
    setPopIdx(null);
    hop.settle();
  };
  const [skipStage, setSkipStage] = useState<number | null>(null);
  const [cele, setCele] = useState<CelebrateResult | null>(null);
  // 11월 22일 ~ 12월 31일은 크리스마스 맵 · 나머지는 기기 날짜의 계절
  // 휴대폰 날짜로 정하고 자정 · 앱으로 돌아올 때 다시 봐요 (use-season)
  const season = useSeason();
  /** 크리스마스: 어두운 바탕 · 밝은 글자 (constants/season DARK_THEME) — 새해는 밝은 파티 바탕이라 글자는 그대로 */
  const theme = DARK_THEME[season] ?? null;
  const newYear = season === 'newyear';
  const onDark = theme ? theme.cream : Colors.ink;
  const labelDark = theme ? StyleSheet.flatten([styles.labelDark, { color: theme.cream, textShadowColor: theme.top }]) : null;

  // 진도: 라이브러리와 같은 기록 (state/progress). 끝낸 수가 바뀔 때마다 다시 읽어요
  const doneCount = useDoneCount(`${LV}:${lesson}:`);
  const done = M.readDone(lesson, doneCount);
  const all = done.every(Boolean);
  // 지금 할 단계 = 캐릭터 자리 (data/library nowStepIndex — 과 화면 '다음' · 라이브러리 '이어서'와 같은 기준). 다 끝냈으면 캐릭터는 보상 상자 옆
  const stepIds = M.steps.map((s) => s.id);
  const current = nowStepIndex(stepIds, (id) => done[stepIds.indexOf(id)], cur?.no != null && last?.lv === LV && last.unit === cur.no ? last.step : undefined);
  /** 이 과에 들어갈 레슨이 있는지 (앱 과 번호 + 과 콘텐츠) — 없으면 정류장을 눌러도 시작 창 대신 안내 */
  const playable = cur?.no != null && cur.hasData;
  const nextUnit = cur ? units[units.indexOf(cur) + 1] : undefined;
  /** '다음 과' · 회차 교재는 '다음 회' (칩 글자 끝 — data/library unitChip) */
  const nextWord = nextUnit?.chip.endsWith('회') ? '회' : '과';
  const map = width ? layout(width, M.steps) : null;
  /** 이번 주 진도 (서버 반 진도 · 지점이 정한 이번 주 A과 · B과): 이 레벨 과 목록에 있는 것만 · 칩 글자 '5과 & 6과' */
  const week = progress
    .weekOf(LV)
    .map(String)
    .filter((k) => units.some((u) => u.key === k));
  const weekText = week.map((k) => unitOf(k)?.chip ?? k).join(' & ');

  // 챕터 줄: 칩 자리 기억 → 고른 과 · 이번 주 과를 가운데로
  const chipRow = useRef<ScrollViewInstance>(null);
  const chipXs = useRef<Record<string, { x: number; w: number }>>({});
  const rowW = useRef(0);
  const [bounce, setBounce] = useState(0);
  const [chestShake, setChestShake] = useState(0);
  const [chestOpen, setChestOpen] = useState(false);
  const opened = useChestOpened(chestKey(LV, lesson));
  const still = useStill();

  /** 고른 과가 칩 줄 밖으로 잘리지 않게 가운데로 */
  const reveal = (key: string) => {
    const c = chipXs.current[key];
    if (c) chipRow.current?.scrollTo({ x: Math.max(0, c.x + c.w / 2 - rowW.current / 2), animated: !still });
  };
  /** 이번 주 진도 칩: 이번 주 과 중 아직 다 안 끝낸 과(다 했으면 첫 과)로 넘어가고, 칩이 통통 */
  const goWeek = () => {
    const k =
      week.find((key) => {
        const u = unitOf(key);
        return u && !stepsAt(u).every((st) => isDone(stepKey(LV, key, st.id)));
      }) ?? week[0];
    if (k == null) return;
    sfx('tap');
    tryLesson(k);
    setBounce((b) => b + 1);
  };
  /** 스터디 맵 레벨 바꾸기: 그 레벨에서 마지막으로 연 과(없으면 첫 과)로 */
  const pickLevel = (lv: number) => {
    sfx('tap');
    setLvOpen(false);
    if (lv === LV) return;
    setPickLv(lv);
    setPickKey(null);
    closePop();
  };

  /** 전체 보기 → 라이브러리 스터디 맵, 이 레벨 교재 섬을 골라 둔 채로 */
  const shelf = useQuery(bookShelfQuery()).data;
  const openLibrary = () => {
    sfx('tap');
    const lang = shelf?.findIndex((books) => books.some((b) => b.study?.lv === LV)) ?? -1;
    const bi = lang >= 0 && shelf ? shelf[lang].findIndex((b) => b.study?.lv === LV) : -1;
    if (lang >= 0) pickIsland(bi, { sitMode: false, lang });
    else setLib({ sitMode: false });
    router.navigate('/library' as Href);
  };

  const pickLesson = (key: string) => {
    setPickKey(key);
    reveal(key);
  };
  /** 과 칩 · 다음 과 · 상자의 '다음 과로': 비회원은 둘째 과(회)부터 잠김 (첫 과를 다 끝냈으면 '실제 대화' 권유). 넘어갔으면 true */
  const tryLesson = (key: string) => {
    if (isFree(key)) {
      pickLesson(key);
      return true;
    }
    const firstDone = !!firstUnit && stepsAt(firstUnit).every((s) => isDone(stepKey(LV, firstUnit.key, s.id)));
    lockedChapter(unitOf(key)?.chip ?? '', firstDone);
    return false;
  };

  const go = (i: number, mode: StartMode) => {
    const step = M.steps[i];
    setPopIdx(null);
    // 앱 과 번호 · 콘텐츠가 없는 과는 정류장에서 이미 막지만, 한 번 더 막아요
    const no = cur?.no ?? null;
    if (no == null || !cur?.hasData) {
      showToast(`${cur?.chip ?? '이 과'}는 커밍순이에요`);
      return false;
    }
    if (mode === 'restart') clearPos(stepKey(LV, lesson, step.id));
    setLastStep(LV, no, step.id);
    // 팝업에서 이미 이어서 / 처음부터를 골랐으면 레슨이 다시 묻지 않게 넘겨요
    const resume = mode === 'start' ? '' : `&resume=${mode}`;
    // from=home: 레슨이 끝나면 홈 맵으로 돌아와요 (components/lesson/use-step-finish)
    router.push(`${M.stepHref(no, step.id)}${resume}&from=home` as Href);
  };

  /** [테스트 보고 건너뛰기] → 레벨 테스트 화면 (모든 레벨 · 일본어 교재 포함 · 과 콘텐츠가 들어온 과만) */
  const startSkip = (si: number) => {
    setSkipStage(null);
    if (cur?.no == null || !cur.hasData) {
      showToast(`${cur?.chip ?? '이 과'} 레벨 테스트는 커밍순이에요`);
      return;
    }
    sfx('tap');
    router.push(`/skip-test?lv=${LV}&unit=${cur.no}&stage=${si}` as Href);
  };

  const pass = (si: number) => {
    if (!cur) return;
    // 건너뛰기 테스트 통과: 처음부터 그 구역까지 남은 단계를 완료로 (포인트는 없어요 — 다 끝낸 게 아니라서 · 오늘 목표에는 세요)
    const skipped = new Set<string>();
    const mark = rewardMark();
    M.steps.forEach((s, i) => {
      if (M.stageOf(i) <= si && markDone(stepKey(LV, lesson, s.id))) skipped.add(s.id);
    });
    setSkipStage(null);
    const stage = STAGES[si];
    // 회차(과) 완료 축하는 복습까지 끝냈을 때만 (사용자 결정 2026-12-01)
    const allNow = M.steps.every((s) => isDone(stepKey(LV, lesson, s.id))) && stage.key === 'post';
    const where = buildWhere(M.steps, (id) => isDone(stepKey(LV, lesson, id)), '', undefined, (id) => skipped.has(id));
    setCele({
      correct: 0,
      total: 0,
      points: 0,
      goalDone: Math.min(getTodayDone(), DAILY_GOAL),
      goalTotal: DAILY_GOAL,
      sparks: sparksSince(mark),
      unitComplete: allNow,
      lv: M.lv,
      color: M.L.c,
      tier: allNow ? 'session' : 'zone',
      zone: stage.key,
      title: allNow ? `${cur.chip} 통과!` : '테스트 통과!',
      sub: `${stage.label}까지 건너뛰었어요 · 단계 ${skipped.size}개 완료`,
      where: { ...where, label: `${stage.label}까지 건너뜀` },
      ...(allNow && cur.no != null ? unitCourse(M.lv, cur.no) : undefined),
    });
  };

  // 레벨 테스트 통과: 그 과 · 구역까지 완료 처리 + 축하 화면 (테스트 화면이 통과 알림을 남기면 받아요 · 테스트를 연 그 과일 때만)
  useEffect(() =>
    onSkipPass((p) => {
      if (p.lv === LV && cur?.no != null && p.unit === cur.no) pass(p.stage);
    }),
  );

  // 홈 맵에서 연 레슨이 과를 끝내고 [다음 과 보기]를 누르면 맵이 그 과로 넘어가요 (state/home-map-focus · use-step-finish)
  useEffect(() =>
    onHomeFocus((f) => {
      if (f.lv !== LV) {
        setPickLv(f.lv);
        setPickKey(String(f.unit));
      } else if (!tryLesson(String(f.unit))) return;
      setPopIdx(null);
      onTop?.();
    }),
  );

  const chestTap = () => {
    if (!all) {
      setChestShake((v) => v + 1);
      showToast(`${M.steps.length}단계를 모두 끝내면 열려요`);
      return;
    }
    setChestOpen(true);
  };

  const tapStep = (i: number) => {
    if (hop.flying) return;
    if (!playable) {
      showToast(`${cur?.chip ?? '이 과'}는 커밍순이에요`);
      return;
    }
    preloadLesson(LV);
    const open = () => setPopIdx(i);
    if (!map) return open();
    // 다 끝낸 과면 캐릭터는 보상 상자 옆에서 출발 (ChestNode 의 캐릭터 자리)
    let path: HopPoint[];
    if (current >= 0) path = hopPath(map.nodes, current, i);
    else {
      const W = 80;
      const H = Math.round(W * (106 / 120));
      const side = map.chest.x > width / 2 ? -1 : 1;
      path = [{ x: map.chest.x + side * RIDER_BESIDE_CHEST, y: map.chest.y + H / 2 + 5 }, ...hopPath(map.nodes, map.nodes.length - 1, i)];
    }
    hop.go(path, open, { keep: true });
  };

  const popStep = popIdx !== null ? M.steps[popIdx] : null;
  const skipLeft = skipStage !== null ? M.steps.filter((_, i) => M.stageOf(i) <= skipStage && !done[i]).length : 0;

  return (
    <Raised radius={26}>
      <View style={StyleSheet.flatten([styles.card, theme && { backgroundColor: theme.bg }, newYear && styles.cardNewYear])}>
        {season === 'xmas' ? <XmasBackLayer /> : season === 'newyear' ? <NewYearBackLayer /> : <DotPattern />}
        {!isSpecialSeason(season) && <SeasonLayer season={season} />}
        {/* 가랜드는 버튼 · 알약 뒤에 깔려요 */}
        {season === 'xmas' && <XmasGarland />}
        {/* 새해: 맨 위 'HAPPY NEW YEAR' 글자 깃발 (위 여백 안 · 버튼에 가리지 않게) */}
        {newYear && <NewYearBanner />}

        {/* 맵 내용은 늘 장식보다 앞에 */}
        <View style={styles.content}>
          <View style={styles.head}>
            <View style={styles.headLeft}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  setLvLang(Math.max(0, LEVEL_GROUPS.findIndex((g) => g.levels.some((L) => L.lv === LV))));
                  setLvOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`스터디 맵 ${M.label} · 레벨 바꾸기`}
                hitSlop={6}>
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.pillDark, pressed && styles.pillPressed])}>
                    <PText style={styles.pillDarkText} color={Colors.white}>
                      스터디 맵 · {M.label} ▾
                    </PText>
                  </View>
                )}
              </Pressable>
              {week.length > 0 && (
                <Pressable onPress={goWeek} accessibilityRole="button" accessibilityLabel={`이번 주 진도 ${weekText}로 가기`} hitSlop={6}>
                  {({ pressed }) => (
                    <View style={StyleSheet.flatten([styles.weekChip, theme && { backgroundColor: theme.cream }, pressed && styles.pillPressed])}>
                      <PText style={styles.weekText}>이번 주 진도</PText>
                    </View>
                  )}
                </Pressable>
              )}
            </View>
            <Pressable onPress={openLibrary} accessibilityRole="button" accessibilityLabel="라이브러리 스터디 맵에서 전체 보기">
              {({ pressed }) => (
                <Raised radius={16} pressed={pressed}>
                  <View style={styles.allBtn}>
                    <PText style={styles.allText}>전체 보기</PText>
                  </View>
                </Raised>
              )}
            </Pressable>
          </View>

          {/* 과 목록을 받는 중 · 못 받음 · 교재 없음이면 맵 대신 안내 */}
          {cur ? (
            <>
              <PText variant="title" numberOfLines={2} style={styles.title} color={onDark}>
                {cur.name}
              </PText>

              <ScrollView ref={chipRow} horizontal showsHorizontalScrollIndicator={false} style={styles.chapScroll} contentContainerStyle={styles.chapRow} onLayout={(e) => (rowW.current = e.nativeEvent.layout.width)}>
                {units.map((u) => (
                  <ChapChip
                    key={u.key}
                    lv={LV}
                    unit={u}
                    total={stepsAt(u).length}
                    on={u.key === lesson}
                    weekAt={week.indexOf(u.key)}
                    locked={!isFree(u.key)}
                    bounce={bounce}
                    onPress={() => tryLesson(u.key)}
                    onLayout={(x, w) => (chipXs.current[u.key] = { x, w })}
                  />
                ))}
              </ScrollView>

              <View style={styles.prog}>
                <View style={styles.track}>
                  <View style={StyleSheet.flatten([styles.fill, { width: `${(doneCount / M.steps.length) * 100}%` }])} />
                </View>
                <PText style={styles.progText} color={onDark}>
                  {doneCount}/{M.steps.length}
                </PText>
              </View>

              <View style={StyleSheet.flatten([styles.map, { height: map?.height ?? 900 }])} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                {map && (
                  <>
                    <MapPath map={map} done={done} all={all} width={width} />

                    {map.zones.map((z) => {
                      const stage = STAGES[z.si];
                      const stageDone = M.steps.every((s, i) => s.stage !== stage.key || done[i]);
                      return (
                        <View key={stage.key} style={StyleSheet.flatten([styles.zoneWrap, { top: z.y }])}>
                          <View style={StyleSheet.flatten([styles.zone, { backgroundColor: stage.color }])}>
                            <View style={styles.zoneNum}>
                              {stageDone ? <LineIcon d={CHECK_PATH} size={13} width={3.6} /> : <PText style={styles.zoneNumText}>{z.si + 1}</PText>}
                            </View>
                            <PText style={styles.zoneLabel}>{stage.label}</PText>
                            {!stageDone && (
                              <Pressable onPress={() => setSkipStage(z.si)} accessibilityRole="button" accessibilityLabel={`${stage.label}까지 건너뛰기`} style={({ pressed }) => StyleSheet.flatten([styles.skip, pressed && styles.skipPressed])}>
                                <PText style={styles.skipText}>건너뛰기</PText>
                              </Pressable>
                            )}
                          </View>
                        </View>
                      );
                    })}

                    {map.nodes.map((n) => {
                      const step = M.steps[n.i];
                      const stage = STAGES[M.stageOf(n.i)];
                      const isCur = n.i === current;
                      const isDoneStep = done[n.i];
                      const size = isCur ? NODE_CUR : NODE;
                      return (
                        <View key={step.id} style={StyleSheet.flatten([styles.nodeWrap, { left: n.x - size / 2, top: n.y - size / 2, width: size }])}>
                          {isCur && (
                            <View style={{ position: 'absolute', left: size / 2, top: size / 2 }}>
                              <CurrentFx />
                            </View>
                          )}
                          <Pressable
                            onPress={() => tapStep(n.i)}
                            accessibilityRole="button"
                            accessibilityLabel={`${stage.label} ${step.title}${isDoneStep ? ', 완료' : ''}`}>
                            {({ pressed }) => (
                              <NodeHop on={isCur && !pressed} style={{ width: size, height: size + 5 }}>
                                <View
                                  style={StyleSheet.flatten([
                                    styles.node,
                                    { width: size, height: size, borderRadius: size / 2, backgroundColor: isCur || isDoneStep ? stage.color : Colors.white },
                                    pressed && styles.nodePressed,
                                  ])}>
                                  {isDoneStep ? (
                                    <LineIcon d={CHECK_PATH} size={28} width={3.2} />
                                  ) : (
                                    <PText style={isCur ? styles.nodeNumCur : styles.nodeNum} color={isCur ? Colors.ink : '#A39C8E'}>
                                      {n.i + 1}
                                    </PText>
                                  )}
                                </View>
                              </NodeHop>
                            )}
                          </Pressable>
                          {/* 이름은 정류장 가운데 기준 · 카드 밖으로 안 나가게 폭을 줄이고 길면 두 줄 (Lv.4 'SAY IT BETTER 즉시 변환' 같은 긴 이름) */}
                          <View style={{ width: Math.min(LABEL_MAX, 2 * (Math.min(n.x, width - n.x) - LABEL_EDGE)) }}>
                            <PText numberOfLines={2} style={StyleSheet.flatten([styles.nodeLabel, labelDark])}>
                              {step.title}
                            </PText>
                          </View>
                          {isCur && !hop.flying && (
                            <View style={{ position: 'absolute', left: size / 2, top: size / 2, zIndex: 4 }}>
                              <Rider />
                            </View>
                          )}
                        </View>
                      );
                    })}

                    <ChestNode label={cur.chip} x={map.chest.x} y={map.chest.y} ready={all} opened={all && opened} labelDark={labelDark ?? (newYear && !all ? styles.chestLabelNewYear : null)} shake={chestShake} rider={current < 0 && !hop.flying ? (map.chest.x > width / 2 ? -1 : 1) : 0} onPress={chestTap} />
                    {hop.layer}
                  </>
                )}
              </View>
            </>
          ) : (
            <MapState pending={unitsQ.isPending} error={unitsQ.isError} onRetry={() => void unitsQ.refetch()} />
          )}

          {/* 다음 과(회): 맵이 다음 칩으로 넘어가고 카드 맨 위로 올라가요. 비회원이 잠긴 과를 누르면 잠김 안내 */}
          {/* 다음 과가 없으면(마지막 과) 안 보여요 */}
          {nextUnit ? (
            <Pressable
              onPress={() => {
                sfx('tap');
                if (tryLesson(nextUnit.key)) onTop?.();
              }}
              accessibilityRole="button"
              accessibilityLabel={`다음 ${nextWord} ${nextUnit.name}${!isFree(nextUnit.key) ? ', 잠김' : ''}`}
              style={styles.nextWrap}>
              {({ pressed }) => (
                <Raised radius={20} pressed={pressed}>
                  <View style={StyleSheet.flatten([styles.nextBtn, !isFree(nextUnit.key) && styles.nextLocked])}>
                    <PText style={styles.nextText} numberOfLines={1}>
                      다음 {nextWord} · {nextUnit.name}
                    </PText>
                    <LineIcon d={!isFree(nextUnit.key) ? LOCK_PATH : ARROW_PATH} size={!isFree(nextUnit.key) ? 20 : 22} width={2.4} />
                  </View>
                </Raised>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>

      <StopPopup
        step={popStep}
        kicker={popIdx !== null ? stepKick(M.steps[popIdx].stage, popIdx + 1) : ''}
        stepKeyText={popStep ? stepKey(LV, lesson, popStep.id) : ''}
        onClose={closePop}
        onGo={(mode) => (popIdx !== null ? go(popIdx, mode) : false)}
      />
      {/* 스터디 맵 · Lv 칩: 레벨 바꾸기 */}
      <Sheet open={lvOpen} onClose={() => setLvOpen(false)} title="스터디 맵 레벨" label="스터디 맵 레벨 바꾸기">
        {/* 언어 먼저 → 그 언어의 레벨 (상황 맵과 같은 언어 칩) */}
        <View style={styles.langRow}>
          <LangChips langs={LEVEL_GROUPS.map((g) => g.lang)} current={group.lang} soon={langSoon} onPick={(i) => setLvLang(Math.max(0, LEVEL_GROUPS.findIndex((g) => g.lang === i)))} />
        </View>
        <View style={styles.lvList}>
          {group.levels.map((L) => {
            const on = L.lv === LV;
            const mine = L.lv === progress.myLv;
            return (
              <Pressable key={L.lv} onPress={() => pickLevel(L.lv)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${levelText(L)} ${L.series}${mine ? ' · 내 교재' : ''}`}>
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.lvRow, on && styles.lvRowOn, pressed && styles.pillPressed])}>
                    <View style={StyleSheet.flatten([styles.lvDot, wide && styles.lvDotWide, { backgroundColor: L.c }])}>
                      {/* 일본어 Lv.0/0.5 처럼 긴 이름은 글자를 줄여요 */}
                      <PText style={StyleSheet.flatten([styles.lvDotT, (L.lab ?? '').length > 4 && styles.lvDotTSmall])} color={Colors.white}>
                        {(L.lab ?? `Lv.${L.lv}`).replace('Lv.', '')}
                      </PText>
                    </View>
                    <View style={styles.lvTx}>
                      <PText style={styles.lvName} numberOfLines={1}>
                        {L.series}
                        {mine ? <PText style={styles.lvMine}> · 내 교재</PText> : null}
                      </PText>
                      <PText style={styles.lvAbout} numberOfLines={1}>
                        {L.about}
                      </PText>
                    </View>
                    {on && <PText style={styles.lvCheck}>✓</PText>}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
      <SkipSheet stage={skipStage} left={skipLeft} onClose={() => setSkipStage(null)} onStart={startSkip} />
      {cele && (
        <Celebrate
          visible
          result={cele}
          onHome={() => setCele(null)}
          // 회차(과)를 다 끝냈으면 집 + [다음 과 보기] → 지도에서 다음 과로
          onNextUnit={
            cele.tier === 'session'
              ? () => {
                  setCele(null);
                  if (nextUnit && tryLesson(nextUnit.key)) onTop?.();
                }
              : undefined
          }
        />
      )}
      {chestOpen && cur && (
        <ChestCelebrate
          unit={cur.no ?? 0}
          unitLabel={cur.chip}
          title={cur.title}
          reward={chestReward(cur.no ?? 0)}
          opened={opened}
          onOpen={() => markChestOpened(chestKey(LV, lesson))}
          onHome={() => setChestOpen(false)}
          onNext={
            nextUnit
              ? () => {
                  setChestOpen(false);
                  if (tryLesson(nextUnit.key)) onTop?.();
                }
              : undefined
          }
        />
      )}
    </Raised>
  );
}

/* ───────── 길: 끝낸 구간은 잉크 실선 · 남은 구간은 점선 ───────── */

export function MapPath({ map, done, all, width }: { map: { nodes: Point[]; chest: Point; height: number }; done: boolean[]; all: boolean; width: number }) {
  const pts: Point[] = [...map.nodes, map.chest];
  const doneIdx = done.reduce((m, d, i) => (d ? i : m), -1);
  const split = all ? pts.length : Math.max(1, doneIdx + 2);
  const solid = pts.slice(0, split);
  const dashed = pts.slice(Math.max(0, split - 1));
  return (
    <Svg width={width} height={map.height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {dashed.length > 1 && <Path d={curve(dashed)} fill="none" stroke="#C9C2B3" strokeWidth={6} strokeLinecap="round" strokeDasharray="2 12" />}
      {solid.length > 1 && <Path d={curve(solid)} fill="none" stroke={Colors.ink} strokeWidth={6} strokeLinecap="round" />}
    </Svg>
  );
}

/* ───────── 챕터 줄: 이번 주 진도 보기 · 고른 과 보이게 ───────── */

const WK_EASE = cubicBezier(0.3, 1.6, 0.5, 1);
/** wkBounce .8초: 이번 주 과 칩이 통통 */
const wkBounce = css.keyframes({
  '0%': { transform: [{ translateY: 0 }, { scale: 1 }] },
  '30%': { transform: [{ translateY: -10 }, { scale: 1.06 }] },
  '55%': { transform: [{ translateY: 0 }, { scale: 0.97 }] },
  '75%': { transform: [{ translateY: -4 }, { scale: 1 }] },
  '100%': { transform: [{ translateY: 0 }, { scale: 1 }] },
});

const wkAnim = css.create({
  0: { animationName: wkBounce, animationDuration: '800ms', animationDelay: '280ms', animationTimingFunction: WK_EASE },
  1: { animationName: wkBounce, animationDuration: '800ms', animationDelay: '370ms', animationTimingFunction: WK_EASE },
});

/** 챕터 칩 하나. total = 그 과의 단계 수 (일본어 히라가나 · 카타카나 과처럼 과마다 다를 수 있어요) · weekAt = 이번 주 과 중 몇 번째 (아니면 -1) */
function ChapChip({ lv, unit, total, on, weekAt, locked, bounce, onPress, onLayout }: { lv: number; unit: MapUnit; total: number; on: boolean; weekAt: number; locked: boolean; bounce: number; onPress: () => void; onLayout: (x: number, w: number) => void }) {
  const still = useStill();
  const count = useDoneCount(`${lv}:${unit.key}:`);
  const full = count >= total;
  const part = count > 0 && !full;
  const week = weekAt >= 0;
  const anim = week && bounce > 0 && !still ? wkAnim[weekAt === 0 ? 0 : 1] : null;
  return (
    // 이번 주 칩은 누를 때마다 key 를 바꿔 처음부터 다시 통통
    <Animated.View key={week ? bounce : 0} style={anim} onLayout={(e) => onLayout(e.nativeEvent.layout.x, e.nativeEvent.layout.width)}>
      <Pressable
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${unit.name}${locked ? ', 지점 회원 전용' : `, ${count}/${total}`}${week ? ', 이번 주 스터디 진도' : ''}`}
        style={({ pressed }) => StyleSheet.flatten([styles.chap, week && styles.chapWeek, full && styles.chapDone, on && styles.chapOn, locked && styles.chapLocked, pressed && styles.chapPressed])}>
        {/* 비회원 잠금: 흐리게 + 자물쇠 */}
        {locked && <LineIcon d={LOCK_PATH} size={12} width={2.6} color={Colors.inkSub} />}
        <PText style={styles.chapText} color={on ? Colors.white : locked ? Colors.inkSub : Colors.ink}>
          {unit.chip}
        </PText>
        {full && <LineIcon d={CHECK_PATH} size={12} width={3.6} color={on ? Colors.yellow : Colors.ink} />}
        {part && !on && <View style={styles.chapDot} />}
      </Pressable>
    </Animated.View>
  );
}

/* ───────── 보상 상자 (.node.chest · .tchest) ───────── */

/** chestShake 2.4초: 열 수 있는 상자가 가끔 들썩 */
const chestShakeKf = css.keyframes({
  '0%, 52%, 100%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
  '58%': { transform: [{ translateY: -6 }, { rotate: '-7deg' }] },
  '64%': { transform: [{ translateY: -6 }, { rotate: '6deg' }] },
  '70%': { transform: [{ translateY: -3 }, { rotate: '-4deg' }] },
  '76%': { transform: [{ translateY: 0 }, { rotate: '2deg' }] },
  '82%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
});
/** chestLid: 뚜껑이 살짝 들썩 */
const chestLidKf = css.keyframes({
  '0%, 55%, 85%, 100%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
  '62%': { transform: [{ translateY: -5 }, { rotate: '-4deg' }] },
  '70%': { transform: [{ translateY: -3 }, { rotate: '3deg' }] },
});
/** shake .4초: 잠긴 상자를 누르면 도리도리 */
const lockedShake = css.keyframes({
  '0%, 100%': { transform: [{ translateX: 0 }] },
  '20%, 60%': { transform: [{ translateX: -6 }] },
  '40%, 80%': { transform: [{ translateX: 6 }] },
});

/**
 * 맵 끝의 보상 상자 (보석함 · treasure-chest). 잠김: 회색 · 열 수 있음: 보라 + 들썩 + 빛 · 이미 연 상자: 열린 모습 그대로.
 * 누르면 챕터 완료 보상 화면 (ChestCelebrate).
 */
export function ChestNode({ label, x, y, ready, opened, labelDark, shake, rider, onPress }: { label: string; x: number; y: number; ready: boolean; opened: boolean; labelDark: TextStyle | null | undefined; shake: number; rider: -1 | 0 | 1; onPress: () => void }) {
  const still = useStill();
  const live = ready && !opened;
  const W = ready ? 80 : 72;
  const H = Math.round(W * (106 / 120));
  const loop = (name: typeof chestShakeKf) =>
    live && !still ? { animationName: name, animationDuration: '2400ms', animationIterationCount: 'infinite' as const, animationTimingFunction: 'ease-in-out' as const } : null;
  const nudge = !ready && shake > 0 && !still ? { animationName: lockedShake, animationDuration: '400ms' } : null;
  return (
    <View style={StyleSheet.flatten([styles.chestWrap, { left: x - W / 2, top: y - H / 2 - 3, width: W }])}>
      {live && (
        <View style={{ position: 'absolute', left: W / 2, top: H / 2 }}>
          <CurrentFx chest />
        </View>
      )}
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} 보상 상자${opened ? ', 받은 보상 보기' : ready ? ', 열 수 있어요' : ', 잠김'}`}>
        {({ pressed }) => (
          <Animated.View key={shake} style={[{ width: W, height: H }, nudge, ready && pressed && styles.chestPressed]}>
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 90%' }, loop(chestShakeKf)]}>
              <TreasureChest width={W} locked={!ready} open={opened} lidLoop={loop(chestLidKf)} />
            </Animated.View>
          </Animated.View>
        )}
      </Pressable>
      <PText style={StyleSheet.flatten([styles.nodeLabel, styles.chestLabel, ready && styles.chestLabelOpen, labelDark])}>{label} 보상</PText>
      {/* 과를 다 끝냈으면 캐릭터가 상자 옆(카드 안쪽)에서 기다려요 — 정류장에서 사라지지 않게 · 위 단계 이름을 가리지 않게 */}
      {rider !== 0 && (
        <View style={{ position: 'absolute', left: W / 2 + rider * RIDER_BESIDE_CHEST, top: H + 8, zIndex: 4 }} pointerEvents="none">
          <Rider />
        </View>
      )}
    </View>
  );
}

/** 과 목록을 받는 중 · 못 받음 · 이 레벨에 열린 교재가 없음 (맵 자리에) */
function MapState({ pending, error, onRetry }: { pending: boolean; error: boolean; onRetry: () => void }) {
  if (pending) return <LoadingState />;
  if (error) return <ErrorState message="스터디 맵을 불러오지 못했어요" onRetry={onRetry} />;
  return <EmptyState title="이 레벨은 아직 열린 교재가 없어요" />;
}

/** 카드 바탕의 옅은 점 무늬 (웹에서는 크기를 직접 줘야 카드 전체에 깔려요) */
export function DotPattern() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <Pattern id="dots" width={18} height={18} patternUnits="userSpaceOnUse">
              <Circle cx={9} cy={9} r={1.2} fill="#ECE5D3" />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#dots)" />
        </Svg>
      )}
    </View>
  );
}

/** 홈 상황 맵 카드(sit-home-map)도 같은 모양을 써요 */
export const mapStyles = StyleSheet.create({
  // 새해: 맨 아래 2027 숫자 · 띠 동물 언덕 위로 보상 상자 · 이름이 올라오게
  cardNewYear: { backgroundColor: NEWYEAR.bg, paddingBottom: 72 },
  card: {
    paddingTop: 16,
    paddingHorizontal: 14,
    paddingBottom: 20,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  content: { zIndex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headLeft: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pillDark: {
    height: 26,
    paddingHorizontal: 11,
    borderRadius: 13,
    backgroundColor: Colors.ink,
    justifyContent: 'center',
  },
  pillPressed: { opacity: 0.7 },
  lvList: { gap: 8 },
  langRow: { marginBottom: 14 },
  lvRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: Colors.line, backgroundColor: Colors.white },
  lvRowOn: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  lvDot: { width: 34, height: 34, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  lvDotT: { fontFamily: Font.display, fontSize: 15, lineHeight: 19 },
  lvDotTSmall: { fontSize: 11, lineHeight: 14 },
  /** 긴 이름(Lv.0/0.5)이 있는 묶음은 칸을 같이 넓혀 글자 줄을 맞춰요 */
  lvDotWide: { width: 52 },
  lvTx: { flex: 1, minWidth: 0 },
  lvName: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  lvMine: { fontFamily: Font.body800, fontSize: 12, color: Colors.purple },
  lvAbout: { marginTop: 1, fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  lvCheck: { fontFamily: Font.body900, fontSize: 16, lineHeight: 20 },
  pillDarkText: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  weekChip: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: '#F1EBDC',
    justifyContent: 'center',
  },
  weekText: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14 },
  allBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    backgroundColor: Colors.yellow,
    justifyContent: 'center',
  },
  allText: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  title: { marginTop: 8, fontSize: 20, lineHeight: 25 },
  chapScroll: { marginHorizontal: -14, marginTop: 6 },
  chapRow: { gap: 8, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6 },
  chap: {
    minWidth: 58,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  chapWeek: { backgroundColor: '#F1EBDC' },
  chapDone: { backgroundColor: Colors.yellow },
  chapOn: { backgroundColor: Colors.ink },
  chapLocked: { opacity: 0.55, borderStyle: 'dashed' },
  chapPressed: { transform: [{ scale: 0.94 }] },
  chapText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16 },
  /** 상황 맵 칩 (한글 맵 이름) */
  chapTextKo: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 18 },
  // .chap.part::after: 진행 중인 과는 노란 점
  chapDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.yellow, borderWidth: 1.5, borderColor: Colors.ink },
  prog: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: {
    flex: 1,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: '#F6F1E4',
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Colors.yellow },
  progText: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  map: { marginTop: 8 },
  zoneWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 2,
  },
  zone: {
    height: 40,
    paddingHorizontal: 6,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 5,
  },
  zoneNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoneNumText: { fontFamily: Font.display, fontSize: 12, lineHeight: 15 },
  zoneLabel: {
    fontFamily: Font.body900,
    fontSize: 14,
    lineHeight: 18,
    marginRight: 6,
  },
  skip: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(30,26,43,0.25)',
    backgroundColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
  },
  // .z2s:active: 하얗게 · 살짝 작게
  skipPressed: { backgroundColor: Colors.white, transform: [{ scale: 0.95 }] },
  skipText: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 15 },
  nodeWrap: { position: 'absolute', alignItems: 'center', zIndex: 3 },
  // 사탕 같은 볼록 동전: 위쪽 반달 광택 · 아래로 갈수록 살짝 어둡게 · 안쪽 아래 그늘 · 잉크 바닥 그림자 (프로토타입 #qmapInner .node)
  node: {
    borderWidth: 2.5,
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage:
      'radial-gradient(ellipse 62% 36% at 50% 20%, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.35) 55%, rgba(255, 255, 255, 0) 72%), radial-gradient(ellipse 90% 60% at 50% 100%, rgba(30, 26, 43, 0.14) 0%, rgba(30, 26, 43, 0) 70%), linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 45%)',
    boxShadow: 'inset 0 -6px 0 rgba(30, 26, 43, 0.1), inset 0 2px 0 rgba(255, 255, 255, 0.7), 0 5px 0 #1E1A2B, 0 12px 14px -4px rgba(30, 26, 43, 0.22)',
  },
  nodePressed: {
    transform: [{ translateY: 4 }],
    boxShadow: 'inset 0 -6px 0 rgba(30, 26, 43, 0.1), inset 0 2px 0 rgba(255, 255, 255, 0.7), 0 1px 0 #1E1A2B',
  },
  nodeNum: { fontFamily: Font.display, fontSize: 17, lineHeight: 21 },
  nodeNumCur: { fontFamily: Font.display, fontSize: 22, lineHeight: 27 },
  nodeLabel: {
    marginTop: 5,
    fontFamily: Font.body800,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  chestWrap: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 3,
  },
  chestPressed: { transform: [{ translateY: 3 }] },
  chestLabel: { color: '#9A93A6', marginTop: 2 },
  chestLabelOpen: { color: Colors.ink },
  // 새해 핑크 바탕에선 잠긴 상자 이름 회색이 묻혀서 진한 보조 글자로
  chestLabelNewYear: { color: Colors.inkSub },
  // 크리스마스 · 새해 어두운 바탕: 밝은 글자 + 바탕색 그림자 (그림자 색은 계절마다 따로)
  labelDark: {
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  nextBtn: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  // 장식(나무 · 눈 언덕)보다 위에 · 카드 아래 끝에서 띄워요
  nextWrap: { zIndex: 5, marginBottom: Spacing.stack },
  // 비회원: 다음 챕터 잠김 (흐린 면 · 자물쇠)
  nextLocked: { backgroundColor: '#EEE8DA' },
  nextText: { flex: 1, fontFamily: Font.body900, fontSize: 15, lineHeight: 20 },
});

const styles = mapStyles;
