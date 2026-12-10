import type { Decorator } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import type { TodayCourse, TodayCourses } from '@/api/home';
import type { MeFirstStudy, MeResponse } from '@/api/me';
import { meQuery, popupsQuery, todayCoursesQuery } from '@/api/queries';
import { setClockOffset } from '@/components/home/attendance';
import { applyDevParams } from '@/components/home/dev';
import { PText } from '@/components/ui/text';
import type { Season } from '@/constants/season';
import { Colors } from '@/constants/theme';
import { STUDY_STEPS } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { STAGES } from '@/data/mock';
import { isoDayAfter } from '@/lib/dates';
import { stepKey } from '@/state/progress';

import { freshDevice } from '../_support/fresh-device';

type Cleanup = () => void;

/** 오늘 hh:mm 으로 홈 시계(attendance nowDate)를 옮긴다 — 출석 카드 · 시트 · 체험 카드가 이 시각을 본다. */
export function setHomeTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const want = new Date();
  want.setHours(h, m, 0, 0);
  setClockOffset(want.getTime() - Date.now());
}

/**
 * 홈 스토리의 beforeEach — 기기에 남는 값을 모두 처음으로 돌리고(freshDevice) 시계 · 맵 계절을 고정한 뒤 setup.
 * 끝나면 시계 · 계절을 원래대로 (다른 스토리에 남지 않게).
 * time: 기본 12:00 (오늘 두 수업 18:00 · 20:00 모두 시작 전 · QR 창 닫힘). season: 없으면 기기 날짜의 계절.
 */
export const homeDevice = ({ time = '12:00', season }: { time?: string; season?: Season } = {}, setup?: () => void | Cleanup) =>
  freshDevice(() => {
    setHomeTime(time);
    applyDevParams({ season });
    const done = setup?.();
    return () => {
      setClockOffset(0);
      applyDevParams({});
      done?.();
    };
  });

/** 시작 팝업을 끄는 쿼리 값 — 화면 스토리에서 팝업이 다른 상태를 가리지 않게 */
export const NO_POPUPS = [popupsQuery().queryKey, []] as const;

/** 레벨의 단계 id (홈 맵 정류장 순서 그대로 · 예습 → 본학습 → 복습) */
export function levelStepIds(lv: number): string[] {
  const L = STUDY_LEVELS.find((x) => x.lv === lv) ?? STUDY_LEVELS[0];
  return STAGES.flatMap((g) => STUDY_STEPS[L.kind][g.key].map((s) => s.id));
}
/** 그 레벨 · 과의 단계 키들 */
export const unitStepKeys = (lv: number, unit: number) => levelStepIds(lv).map((id) => stepKey(lv, unit, id));

/**
 * 아무것도 그리지 않는 상태(받기 전 · 실패 · 0개)를 위한 안내 — 부품 위에 점선 메모를 붙인다.
 * 부품이 null 이어도 캔버스가 비지 않게 (스모크 검사 · 보는 사람 모두).
 */
export const withNote = (note: string): Decorator => {
  const WithNote: Decorator = (Story) => (
    <View style={styles.wrap}>
      <View style={styles.note}>
        <PText variant="small" color={Colors.inkSub}>
          {note}
        </PText>
      </View>
      <Story />
    </View>
  );
  return WithNote;
};

/** 시트 · 팝업(포털로 뜨는 것) 뒤에 까는 홈 바탕 자리 */
export const behindSheet: Decorator = (Story) => (
  <View style={styles.behind}>
    <PText variant="small" color={Colors.inkSub}>
      홈 화면 자리
    </PText>
    <Story />
  </View>
);

const styles = StyleSheet.create({
  wrap: { padding: 20, gap: 12 },
  note: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.line },
  behind: { flex: 1, padding: 20 },
});

/** 오늘 스터디 응답 한 수업 (스토리용) — 기본: 20:00 영어 · 멤버 · 아직 안 열림 */
export function todayCourse(over: Partial<TodayCourse> = {}): TodayCourse {
  const id = over.courseId ?? `story-${over.time ?? '20:00'}`;
  const status = over.status ?? 'SCHEDULED';
  return {
    courseId: id,
    sessionId: status === 'SCHEDULED' ? null : `${id}-session`,
    branchCode: 'GN1',
    branchName: '강남점',
    title: '',
    languageCode: 'en',
    languageLabel: '영어',
    days: ['MONDAY', 'WEDNESDAY'],
    time: '20:00',
    endTime: '21:50',
    scheduledAt: `2026-01-05T${over.time ?? '20:00'}:00`,
    role: 'MEMBER',
    preChecked: false,
    checkedIn: false,
    ...over,
    status,
  };
}

/**
 * 홈 오늘 스터디 쿼리 값 — 서버 GET /me/courses/today 가 주는 모양. 기본은 오늘 두 수업:
 * 18:00(리더로 담당) · 20:00(멤버로 참여, `main` 으로 상태를 바꿔요).
 */
export const todayQuery = (main: Partial<TodayCourse> = {}, courses?: TodayCourse[]) =>
  [todayCoursesQuery().queryKey, { date: '2026-01-05', courses: courses ?? [todayCourse({ time: '18:00', endTime: '19:50', role: 'LEADER', title: '저녁 리딩', status: main.status === 'SCHEDULED' || !main.status ? 'SCHEDULED' : 'ENDED' }), todayCourse(main)] } satisfies TodayCourses] as const;
/** 오늘 수업 없음 */
export const TODAY_NONE = todayQuery({}, []);

/**
 * /me 의 첫 스터디 (스토리용) — 기본: n일 뒤 20:00 영어 월수 · 멤버. 첫날(0)이면 courseId 가 todayCourse() 기본 수업과 같아서
 * todayQuery({ status: 'OPEN' }) 를 같이 주면 그 회차가 열린 걸로 보여요 (QR 출석 버튼).
 */
export function firstStudy(inDays: number, over: Partial<MeFirstStudy> = {}): MeFirstStudy {
  const date = isoDayAfter(inDays);
  return {
    date,
    scheduledAt: `${date}T${over.time ?? '20:00'}:00`,
    courseId: 'story-20:00',
    title: '',
    languageLabel: '영어',
    days: ['MONDAY', 'WEDNESDAY'],
    time: '20:00',
    role: 'MEMBER',
    branchCode: 'GN1',
    branchName: '강남점',
    ...over,
  };
}

/**
 * 홈 /me 쿼리 값 — 서버 GET /me 가 주는 모양 (회원). firstStudy 가 있으면 홈 출석 카드가 첫 스터디 카드로 바뀌어요.
 * 첫 스터디 카드만 /me 캐시를 읽어요 — 다른 값(이름 · 등급)은 스토리 '보는 사람'(globals.userKind)이 정해요.
 */
export const meQueryWith = (first: MeFirstStudy | null) =>
  [
    meQuery().queryKey,
    {
      code: 'STORY01',
      host: false,
      needsOnboarding: false,
      memberAccessLevel: 'ACTIVE_MEMBER',
      pro: first?.role === 'LEADER',
      nickname: '스토리',
      bio: null,
      branches: [{ id: 'story-branch', name: '강남점' }],
      tutorials: { firstGuide: false, memberGuide: false },
      firstStudy: first,
    } satisfies MeResponse,
  ] as const;
