import { router } from '@/lib/router';
import { Image } from 'expo-image';
import { useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { css, cubicBezier, useReducedMotion } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { TodayCourse } from '@/api/home';
import { useTodayCourses } from '@/api/use-today-courses';
import { ATTEND_POINTS, LANGS } from '@/data/home';
import { haptic, sfx } from '@/lib/feedback';
import { deviceRewards } from '@/state/ledger';

import { courseName, courseSelectable, courseSub, firstCourse, nowDate, type SheetMode } from './attendance';
import { HomeSheet, SheetClose } from './home-sheet';
import { CHECK_PATH, QR_PATH } from './icons';
import { Hard, SumRow, WideButton } from './parts';

/**
 * 출석 시트 (프로토타입 #sheet · #sheetForm · #sheetDone · renderSheet · openSheet).
 * 사전 출석(rsvp) · 출석(checkin) 두 모드를 같은 시트로 쓰고, 출석이 끝나면 같은 자리에서 출석 완료(done)를 보여 줘요.
 * 오늘 내 수업(GET /me/courses/today)이 다 보이고, 지금 모드로 누를 수 있는 수업만 골라요. 누를 수 있는 첫 수업이 미리 골라져요
 * (사전 출석 모드는 이미 알린 수업 — 그 수업으로 확인하면 사전 출석 취소).
 */
export type AttendSheetMode = SheetMode | 'done';

/** 출석 완료 화면에 보일 것 */
export type AttendDone = {
  name: string;
  week: number;
  points: number;
  /** 리더로 출석했으면 이 회차 — 완료 화면에서 PRO'S NOTE 쓰기로 바로 가요 (리더 노트는 서버가 출석 때 만들어 둬요) */
  noteSessionId?: string | null;
};

export function AttendSheet({
  mode,
  preset,
  done,
  onClose,
  onConfirm,
}: {
  mode: AttendSheetMode | null;
  /** 미리 고를 수업 courseId (알림 '같이 갈래요?'로 열 때 · 사전 출석만) */
  preset?: string | null;
  done?: AttendDone | null;
  onClose: () => void;
  /** 사전 출석: 참석 알리기 · 취소 / 출석: QR 스캐너 열기 */
  onConfirm: (mode: SheetMode, course: TodayCourse) => void;
}) {
  const { courses } = useTodayCourses();
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState<AttendSheetMode>(mode ?? 'rsvp');
  const [seen, setSeen] = useState<AttendSheetMode | null>(null);

  // 시트가 새로 열리면(모드가 바뀌면) 처음 값으로 — 렌더 중에 바로 맞춰요 (React: 이전 값과 비교해 상태 고치기)
  if (mode !== seen) {
    setSeen(mode);
    if (mode) {
      setShown(mode);
      if (mode !== 'done') setPicked(firstCourse(courses, mode, mode === 'rsvp' ? preset : null)?.courseId ?? null);
    }
  }
  const course = courses.find((c) => c.courseId === picked) ?? null;

  return (
    <HomeSheet open={!!mode} onClose={onClose} label={shown === 'done' ? '출석 완료' : shown === 'checkin' ? '출석체크' : '사전 출석체크'}>
      {shown === 'done' ? (
        <DoneView done={done ?? null} onClose={onClose} />
      ) : (
        <FormView
          mode={shown}
          courses={courses}
          course={course}
          onPick={(c) => setPicked(c.courseId)}
          onCancelNow={(c) => onConfirm('rsvp', c)}
          onClose={onClose}
          onConfirm={() => course && courseSelectable(course, shown) && onConfirm(shown, course)}
        />
      )}
    </HomeSheet>
  );
}

/* ───────── 오늘 내 수업 고르기 ───────── */

const langOf = (c: TodayCourse) => LANGS.find((l) => l.key === c.languageCode.toLowerCase() || l.ko === c.languageLabel) ?? null;

function FormView({
  mode,
  courses,
  course,
  onPick,
  onCancelNow,
  onClose,
  onConfirm,
}: {
  mode: SheetMode;
  courses: TodayCourse[];
  course: TodayCourse | null;
  onPick: (c: TodayCourse) => void;
  /** 사전 출석: 이미 알린 수업('사전 출석 완료')을 누르면 바로 취소 */
  onCancelNow: (c: TodayCourse) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const checkin = mode === 'checkin';
  const ready = !!course && courseSelectable(course, mode);
  const none = courses.length === 0;
  const name = course ? courseName(course) : '';
  const cancel = ready && !checkin && !!course?.preChecked;
  const sum = ready ? name : '수업 선택 전';
  const sub = none ? '오늘 수업이 없어요' : checkin ? (ready && course?.preChecked ? '미리 알린 수업으로 골라뒀어요 · 맞는지 확인해요' : '오늘 출석할 수업을 골라요') : '오늘 들을 수업을 골라요';
  const btn = none ? '오늘 수업이 없어요' : !ready ? '수업을 골라주세요' : checkin ? `${name} QR 찍고 출석` : cancel ? `${name} 참석 취소` : `${name} 참석 알리기`;

  return (
    <View style={styles.form}>
      <View style={styles.head}>
        <View style={styles.headText}>
          <PText variant="title" accessibilityRole="header">
            {checkin ? '출석체크' : '사전 출석체크'}
          </PText>
          <PText style={styles.sub} color={Colors.inkSub}>
            {sub}
          </PText>
        </View>
        <SheetClose onPress={onClose} />
      </View>

      {!none && (
        <>
          <PText style={styles.label}>① 오늘 내 수업</PText>
          <View style={styles.teams} accessibilityRole="radiogroup" accessibilityLabel="오늘 내 수업">
            {courses.map((c) => {
              const l = langOf(c);
              const can = courseSelectable(c, mode);
              const on = c.courseId === course?.courseId;
              const ink = can ? Colors.ink : '#8C8597';
              const label = courseName(c);
              const status = `${c.branchName} · ${courseSub(c, mode)}`;
              return (
                <Pressable
                  key={c.courseId}
                  disabled={!can}
                  onPress={() => {
                    sfx('tap');
                    // 이미 참석을 알린 수업은 한 번 누르면 바로 취소 (아래 버튼을 또 누르지 않아도)
                    if (mode === 'rsvp' && c.preChecked) onCancelNow(c);
                    else onPick(c);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: !can }}
                  accessibilityLabel={`${label} ${status}`}>
                  <Hard x={on || !can ? 0 : 3} y={on || !can ? 0 : 3} radius={18} color={on || !can ? 'transparent' : Colors.ink}>
                    <View style={StyleSheet.flatten([styles.team, on && styles.timeOn, !can && styles.timeOff])}>
                      {!can && <Stripes />}
                      <View style={StyleSheet.flatten([styles.glyph, { backgroundColor: can ? (l?.color ?? Colors.white) : '#E4DED2' }, !can && styles.glyphOff])}>
                        <PText style={styles.glyphText} color={can ? (l?.ink ?? Colors.ink) : '#8C8597'}>
                          {l?.g ?? c.languageLabel.slice(0, 1)}
                        </PText>
                      </View>
                      <View style={styles.teamText}>
                        <PText style={styles.teamName} color={ink} numberOfLines={1}>
                          {label}
                        </PText>
                        <PText style={styles.timeSub} color={ink}>
                          {status}
                        </PText>
                      </View>
                      {on && (
                        <View style={styles.pick}>
                          <PText style={styles.pickText}>✓</PText>
                        </View>
                      )}
                    </View>
                  </Hard>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <SumRow label={checkin ? '② 테이블 QR 찍기' : '도착하면 QR만 찍으면 돼요'} value={sum} />
      <WideButton label={btn} icon={checkin ? QR_PATH : CHECK_PATH} disabled={!ready} onPress={onConfirm} style={styles.go} />
    </View>
  );
}

/**
 * 못 고르는 수업 줄의 빗금 (repeating-linear-gradient(-45deg, #EFEAE0 0 6px, #F7F3EA 6px 12px) · 줄 폭 그대로 '/' 방향).
 * 줄 크기를 재서 숫자로 그려요 — 무늬(Pattern) 회전 · 100% 크기로 그리면 안드로이드에서 줄의 일부만 칠해지고 끊겼어요 (사용자 2026-12-08).
 * 둥근 모서리도 그림 안에서 잘라요 (안쪽 반지름 = 줄 18 - 테두리 2).
 */
const OFF_BG = '#F7F3EA';
const OFF_STRIPE = '#EFEAE0';
/** 가로로 잰 한 주기 · 진한 줄 폭 (45° 줄이라 세로로 잰 폭 × √2) */
const STRIPE_STEP = 24;
const STRIPE_BAND = 12;
const OFF_RADIUS = 16;
function stripePath(w: number, h: number) {
  let d = '';
  // 줄마다 아래 왼쪽(x, h)에서 위 오른쪽(x + h, 0)으로 — 왼쪽 밖(-h)부터 시작해야 왼쪽 아래 귀퉁이까지 채워져요
  for (let x = -h; x < w; x += STRIPE_STEP) d += `M${x} ${h}L${x + STRIPE_BAND} ${h}L${x + STRIPE_BAND + h} 0L${x + h} 0Z`;
  return d;
}
function Stripes() {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const clip = `off-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { w, h } = box;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const l = e.nativeEvent.layout;
        if (Math.abs(l.width - w) > 0.5 || Math.abs(l.height - h) > 0.5) setBox({ w: l.width, h: l.height });
      }}>
      {w > 0 && h > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <ClipPath id={clip}>
              <Rect x={0} y={0} width={w} height={h} rx={OFF_RADIUS} ry={OFF_RADIUS} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clip})`}>
            <Rect x={0} y={0} width={w} height={h} fill={OFF_BG} />
            <Path d={stripePath(w, h)} fill={OFF_STRIPE} />
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

/* ───────── 출석 완료 (프로토타입 .done-view · .dn-*) ───────── */

const SPRING_CSS = cubicBezier(0.2, 0.9, 0.3, 1.3);
/** stamp .6초: 크게 들어와서 쾅 찍혀요 — 글자가 든 도장이라 기울이지 않아요 (글자는 늘 일자 · 사용자 규칙 2026-12-02) */
const stampIn = css.keyframes({
  '0%': { opacity: 0, transform: [{ scale: 2.2 }] },
  '60%': { opacity: 1, transform: [{ scale: 0.94 }] },
  '100%': { opacity: 1, transform: [{ scale: 1 }] },
});
/** jump .8초: 노랑 팔로가 아래에서 폴짝 */
const jumpIn = css.keyframes({
  '0%': { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.8 }] },
  '60%': { opacity: 1, transform: [{ translateY: -12 }, { scale: 1 }] },
  '100%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
});
// 한 번만 (--spring · 끝난 모양 그대로)
const once = css.create({
  stamp: { animationName: stampIn, animationDuration: '600ms', animationDelay: '150ms', animationTimingFunction: SPRING_CSS, animationFillMode: 'both' },
  hop: { animationName: jumpIn, animationDuration: '800ms', animationDelay: '450ms', animationTimingFunction: SPRING_CSS, animationFillMode: 'both' },
});

function DoneView({ done, onClose }: { done: AttendDone | null; onClose: () => void }) {
  const still = useReducedMotion();
  const d = nowDate();
  const date = `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`;
  useEffect(() => {
    sfx('fanfare');
    haptic('success');
  }, []);
  return (
    <View style={styles.done} accessibilityLiveRegion="polite">
      <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.stamp, still ? null : once.stamp]}>
          <View style={styles.stampRing} />
          <PText style={styles.stampSmall} color={Colors.purple}>
            PALLO
          </PText>
          <PText style={styles.stampBig} color={Colors.purple}>
            출석
          </PText>
          <PText style={styles.stampDate} color={Colors.purple}>
            {date}
          </PText>
        </Animated.View>
        <Animated.View style={[styles.hop, still ? null : once.hop]}>
          <Image source={require('@/assets/characters/c-upright-yellow-flip.png')} style={styles.hopImg} contentFit="contain" />
        </Animated.View>
      </View>
      <PText style={styles.doneTitle}>출석 완료!</PText>
      {!!done && <PText style={styles.doneInfo}>{done.name} 스터디</PText>}
      <PText style={styles.doneMsg} color={Colors.inkSub}>
        오늘도 와줘서 반가워요. 즐겁게 말하고 와요!
      </PText>
      {/* 출석 포인트 · 이번 주 몇 번째: 가짜 서버는 기기 셈, 실서버는 서버가 준 값 — 포인트가 없는 출석(프로)이면 숨겨요 */}
      {deviceRewards() || (done?.points ?? 0) > 0 ? (
      <View style={styles.reward}>
        <PText style={styles.rewardText}>
          출석 포인트{' '}
          <PText style={styles.rewardNum} color={Colors.purple}>
            +{done?.points ?? ATTEND_POINTS}P
          </PText>
        </PText>
        <View style={styles.rewardLine} />
        <PText style={styles.rewardText}>
          이번 주{' '}
          <PText style={styles.rewardNum} color={Colors.purple}>
            {done?.week ?? 1}
          </PText>
          번째 출석
        </PText>
      </View>
      ) : null}
      {done?.noteSessionId ? (
        <>
          <PText style={styles.doneMsg} color={Colors.inkSub}>
            {"프로로 출석했어요. 오늘 나온 질문이나 표현을 PRO'S NOTE 에 모아 멤버들에게 보내 주세요."}
          </PText>
          <WideButton
            label="PRO'S NOTE 쓰기"
            onPress={() => {
              onClose();
              // 노트 쓰기는 한 화면(me/notes/write)으로 — 오늘 노트를 열어요 (2026-12-01 사용자 결정)
              router.push('/me/notes/write');
            }}
            style={styles.doneBtn}
          />
        </>
      ) : (
        <WideButton label="좋아요, 다녀올게요" onPress={onClose} style={styles.doneBtn} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: {},
  head: { marginTop: 18, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  headText: { flex: 1 },
  sub: { marginTop: 4, fontFamily: Font.body700, fontSize: 13, lineHeight: 18 },
  label: { marginTop: 18, fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  teams: { marginTop: 8, gap: 10 },
  team: { minHeight: 68, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  teamText: { flex: 1 },
  teamName: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  pick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  pickText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 17 },
  timeOn: { backgroundColor: Colors.yellow, transform: [{ translateX: 3 }, { translateY: 3 }] },
  timeOff: { borderColor: '#C9C2B3', backgroundColor: OFF_BG },
  timeSub: { marginTop: 2, fontFamily: Font.body700, fontSize: 12, lineHeight: 16 },
  glyph: { width: 32, height: 32, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  glyphOff: { borderColor: '#C9C2B3' },
  glyphText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 17 },
  go: { marginTop: 12, marginRight: 4 },
  done: { alignItems: 'center', paddingBottom: 6 },
  art: { width: 250, height: 150, marginTop: 4 },
  stamp: { position: 'absolute', left: 14, top: 8, width: 132, height: 132, borderRadius: 66, borderWidth: 4, borderColor: Colors.purple, backgroundColor: 'rgba(73,48,135,0.06)', alignItems: 'center', justifyContent: 'center' },
  stampRing: { position: 'absolute', top: 7, left: 7, right: 7, bottom: 7, borderRadius: 60, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.purple, opacity: 0.7 },
  stampSmall: { fontFamily: Font.display, fontSize: 10, lineHeight: 13, letterSpacing: 2 },
  stampBig: { fontFamily: Font.body900, fontSize: 30, lineHeight: 33, letterSpacing: -1 },
  stampDate: { fontFamily: Font.display, fontSize: 11, lineHeight: 14 },
  hop: { position: 'absolute', right: 0, bottom: 4, width: 118, height: (118 * 306) / 480 },
  hopImg: { width: '100%', height: '100%' },
  doneTitle: { marginTop: 10, fontFamily: Font.body900, fontSize: 26, lineHeight: 34, letterSpacing: -0.6 },
  doneInfo: { marginTop: 6, fontFamily: Font.body800, fontSize: 15, lineHeight: 21 },
  doneMsg: { marginTop: 4, fontFamily: Font.body700, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  reward: { marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rewardText: { paddingHorizontal: 14, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19 },
  rewardNum: { fontFamily: Font.display, fontSize: 13.5, lineHeight: 19 },
  rewardLine: { width: 2, alignSelf: 'stretch', backgroundColor: Colors.line },
  doneBtn: { marginTop: 22, alignSelf: 'stretch', marginRight: 4 },
});
