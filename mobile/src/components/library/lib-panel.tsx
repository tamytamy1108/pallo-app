import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { sceneContentQuery } from '@/api/queries';
import { queryClient } from '@/api/query-client';
import { lockedChapter } from '@/components/common/trial-guide';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_BTN_GAP } from '@/constants/theme';
import { STAGES, STAGE_COLOR, STAGE_KO, isSessionKind, lessonName, lessonsSoon, noLabel, nowStepIndex, stepKick, stepTitle, stepsOf, stepsSoon, sceneId, sceneOpen, unitChip, unitId, type Book, type Lesson, type Scene, type SituationMap, type StudyLevel } from '@/data/library';
import { SCENE_STEPS, sceneStepKey } from '@/data/situation';
import { useQuizLevel } from '@/components/scene/scene-store';
import { sfx } from '@/lib/feedback';
import { canUse, FREE_CHAPTER, isFreeChapter, isFreeLesson } from '@/state/access';
import { useMe } from '@/state/me';
import { isDone, stepKey, useDoneCount, useLastStep } from '@/state/progress';
import { useCloseOnBlur } from '@/lib/use-close-on-blur';
import { StopPopup } from '@/components/home/stop-popup';

import { levelDoneCount, nextSceneNo, sceneDone } from './library-state';
import { openScene, openStep, preloadLesson } from './open-step';

const LOCK_LINE = '#B9B2A3';
const LOCK_INK = '#8C8597';

/** 아래 카드 틀 (프로토타입 .card.st-lib) */
export function PanelCard({ children }: { children: ReactNode }) {
  return (
    <Raised radius={22}>
      <View style={styles.card}>{children}</View>
    </Raised>
  );
}

function PanelHead({ title, about }: { title: string; about?: string }) {
  return (
    <View>
      <PText style={styles.ptitle}>{title}</PText>
      {about ? <PText style={styles.about}>{about}</PText> : null}
    </View>
  );
}

/** 커리큘럼: 고른 레벨의 과 목록 (처음부터 전부 · 접기 없음) */
/**
 * 교재 과 목록. focusNo 를 주면 그 과 줄이 놓인 자리(판 안 y)를 onFocusY 로 한 번 알려요 — 스터디 맵 '교재 보기'가 그 과까지 내려가요.
 */
export function CurrPanel({ book, focusNo, onFocusY }: { book: Book; focusNo?: number; onFocusY?: (y: number) => void }) {
  const L = book.study;
  // 비회원은 교재마다 첫 과(회)만 — 과 번호가 아니라 목록 순서 (state/access)
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  const [listY, setListY] = useState<number | null>(null);
  const [rowY, setRowY] = useState<number | null>(null);
  const focusCb = useRef(onFocusY);
  useEffect(() => {
    focusCb.current = onFocusY;
  });
  // 줄 자리를 다 재면 한 번 알려요
  useEffect(() => {
    if (focusNo == null || listY == null || rowY == null) return;
    focusCb.current?.(listY + rowY);
  }, [focusNo, listY, rowY]);
  return (
    <PanelCard>
      <PanelHead title={`${book.lab ?? book.l} · ${book.jp ? book.n : book.s}`} about={L ? undefined : '예습 · 복습 커밍순'} />
      {/* 1차 출시: Lv.0~2 과 · Lv.3 · 4 단계가 커밍순이라 '이어서' 갈 곳이 없어요 (constants/launch) */}
      {book.mine && L && !stepsSoon(L) && <ContinueCard L={L} />}
      {L ? (
        <View style={styles.lessons} onLayout={(e) => setListY(e.nativeEvent.layout.y)}>
          {L.lessons.map((ls) => (
            <View key={ls.no} onLayout={ls.no === focusNo ? (e) => setRowY(e.nativeEvent.layout.y) : undefined}>
              {!ls.data || lessonsSoon(L) ? (
                <LockRow no={noLabel(L, ls.no)} title={ls.title} sub={ls.pats ? ls.pats.join(' · ') : ls.sub} />
              ) : !allOpen && !isFreeLesson(L.lv, ls.no) ? (
                <MemberRow no={noLabel(L, ls.no)} title={ls.title} sub={ls.pats ? ls.pats.join(' · ') : ls.sub} onPress={() => lockedChapter(unitChip(L, ls.no), levelFirstDone(L))} />
              ) : (
                <LessonRow L={L} ls={ls} />
              )}
            </View>
          ))}
        </View>
      ) : (
        <EmptyBlock title="이 섬은 아직 구름에 가려 있어요" sub="교재 소개와 목차는 먼저 볼 수 있어요." button="교재 소개 보기" onPress={() => router.push(`/book/${book.id}` as Href)} />
      )}
    </PanelCard>
  );
}

/** 상황 맵: 퀘스트 목록 */
export function SitPanel({ map }: { map: SituationMap }) {
  // 비회원은 상황 맵마다 첫 퀘스트만 (state/access)
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  const dn = map.scenes.filter((s) => sceneOpen(s) && sceneDone(map, s.no)).length;
  const nx = nextSceneNo(map);
  return (
    <PanelCard>
      <PanelHead title={`${map.title} 맵 · 퀘스트 ${dn}/${map.scenes.length} 완료`} about={map.about} />
      <View style={styles.lessons}>
        {map.scenes.map((s) =>
          !sceneOpen(s) ? (
            <LockRow key={s.no} no={String(s.no).padStart(2, '0')} title={s.title} sub={s.sub} />
          ) : !allOpen && !isFreeChapter(s.no) ? (
            <MemberRow key={s.no} no={String(s.no).padStart(2, '0')} title={s.title} sub={s.sub} onPress={() => lockedChapter(`퀘스트 ${s.no}`, sceneDone(map, FREE_CHAPTER))} />
          ) : (
            <SceneRow key={s.no} map={map} s={s} next={s.no === nx} />
          ),
        )}
      </View>
      <View style={styles.more}>
        <PText style={styles.moreText}>새 퀘스트와 새 상황 맵은 계속 열려요</PText>
      </View>
    </PanelCard>
  );
}

/** 데이터가 없을 때 (프로토타입 .st-empty) */
export function EmptyBlock({ title, sub, button, onPress }: { title: string; sub: string; button?: string; onPress?: () => void }) {
  return (
    <View style={styles.empty}>
      <PText style={styles.emptyB}>{title}</PText>
      <PText style={styles.emptyS}>{sub}</PText>
      {button && (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={button} style={styles.emptyBtnAt}>
          {({ pressed }) => (
            <Raised radius={23} pressed={pressed}>
              <View style={styles.emptyBtn}>
                <PText style={styles.emptyBtnText}>{button}</PText>
              </View>
            </Raised>
          )}
        </Pressable>
      )}
    </View>
  );
}

/** '스터디 맵 이어서': 홈 스터디 맵과 같은 지금 과 · 지금 할 단계 (마지막으로 연 과 · data/library nowStepIndex) → 시작 창 */
function ContinueCard({ L }: { L: StudyLevel }) {
  const last = useLastStep();
  const allOpen = useMe((m) => canUse(m, 'allChapters'));
  // 마지막으로 연 과가 이 교재 · 열린 과면 그 과, 아니면 첫 과 (홈 맵과 같아요)
  const lastLs = last?.lv === L.lv ? L.lessons.find((x) => x.no === last.unit && x.data) : undefined;
  const ls = lastLs && (allOpen || isFreeLesson(L.lv, lastLs.no)) ? lastLs : L.lessons[0];
  const steps = STAGES.flatMap((k) => stepsOf(L, ls)[k].map((s) => ({ ...s, stage: k })));
  const count = useDoneCount(`${L.lv}:${ls.no}:`);
  const done = (id: string) => isDone(stepKey(L.lv, ls.no, id));
  const nowAt = nowStepIndex(steps.map((s) => s.id), done, last?.lv === L.lv && last.unit === ls.no ? last.step : undefined);
  const curAt = nowAt >= 0 ? nowAt : 0;
  const cur = steps[curAt];
  const [pop, setPop] = useState(false);
  useCloseOnBlur(() => setPop(false));
  return (
    <>
      <Pressable
        onPress={() => {
          sfx('tap');
          preloadLesson(L.lv);
          setPop(true);
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cont, pressed && styles.pressedLite]}>
        <View style={styles.contT}>
          <PText style={styles.contSmall}>스터디 맵 이어서</PText>
          <PText style={styles.contB} numberOfLines={1}>
            {lessonName(L, ls)} · {count}/{steps.length}
          </PText>
        </View>
        <Chevron color={Colors.ink} />
      </Pressable>
      <StopPopup
        step={pop ? { title: stepTitle(cur, ls.data), xp: cur.xp } : null}
        kicker={stepKick(cur.stage, curAt + 1)}
        stepKeyText={stepKey(L.lv, ls.no, cur.id)}
        onClose={() => setPop(false)}
        onGo={(mode) => {
          setPop(false);
          openStep(L.lv, ls.no, cur.id, mode);
        }}
      />
    </>
  );
}

/** 열린 과 한 줄: 번호 · 제목 · 패턴 · 예습/본학습/복습 진도 점 */
function LessonRow({ L, ls }: { L: StudyLevel; ls: Lesson }) {
  useDoneCount(`${L.lv}:${ls.no}:`);
  return (
    <Pressable onPress={() => router.push(`/unit/${unitId(L.lv, ls.no)}` as Href)} accessibilityRole="button" accessibilityLabel={lessonName(L, ls)}>
      {({ pressed }) => (
        <View style={[styles.row, pressed && styles.rowPressed]}>
          <View style={styles.no}>
            <PText style={styles.noText}>{noLabel(L, ls.no)}</PText>
          </View>
          <View style={styles.rt}>
            <PText style={styles.rtB}>{ls.title}</PText>
            <PText style={styles.rtS} numberOfLines={1}>
              {ls.pats ? ls.pats.join(' · ') : ls.sub}
            </PText>
            {/* Lv.3 · 4 단계가 커밍순이면 진도 점도 없어요 (과 화면 · 자료 PDF 는 열려요) */}
            {!stepsSoon(L) && <View style={styles.prog}>
              {STAGES.filter((k) => stepsOf(L, ls)[k].length).map((k) => (
                <View key={k} style={styles.progItem}>
                  <PText style={styles.progText}>{STAGE_KO[k]}</PText>
                  {stepsOf(L, ls)[k].map((s) => (
                    <View key={s.id} style={[styles.dot, isDone(stepKey(L.lv, ls.no, s.id)) && { backgroundColor: STAGE_COLOR[k] }]} />
                  ))}
                </View>
              ))}
            </View>}
          </View>
          <Chevron />
        </View>
      )}
    </Pressable>
  );
}

/** 상황 맵 퀘스트 한 줄: '단계' 점 5개 = 퀘스트 단계 (미션 · 롤플레이 · 단어 · 퀴즈 · AI 대화) */
/** 퀘스트 한 줄: 끝낸 퀘스트 '완료' · 다음에 할 퀘스트 '다음' (노랑 바탕) */
function SceneRow({ map, s, next }: { map: SituationMap; s: Scene; next: boolean }) {
  const id = sceneId(map.id, s.no);
  useDoneCount(`${map.id}:${s.no}:`);
  // 단계 점 = 이 맵 언어에서 지금 고른 난이도의 진도 (난이도마다 따로)
  const lv = useQuizLevel(map.lang);
  const done = sceneDone(map, s.no);
  const tag = done ? '완료' : next ? '다음' : '';
  return (
    <Pressable
      // 손가락이 닿을 때 그 맵 장면 콘텐츠를 불러 둬요 (맵 하나 · data/scene-content) — 퀘스트 화면이 뜨자마자 그려요
      // (스크롤하다 닿아도 불러요 — 한 맵 장면은 한 파일 묶음이라 맵마다 한 번이에요)
      onPressIn={() => {
        if (s.contentId) void queryClient.prefetchQuery(sceneContentQuery(s.contentId));
      }}
      onPress={() => openScene(id)}
      accessibilityRole="button"
      accessibilityLabel={`${s.no} ${s.title}${tag ? ` · ${tag}` : ''}`}>
      {({ pressed }) => (
        <View style={[styles.row, next && styles.rowNext, pressed && styles.rowPressed]}>
          <View style={styles.no}>
            <PText style={styles.noText}>{String(s.no).padStart(2, '0')}</PText>
          </View>
          <View style={styles.rt}>
            <PText style={styles.rtB}>{s.title}</PText>
            <PText style={styles.rtS} numberOfLines={1}>
              {s.sub}
            </PText>
            <View style={styles.prog}>
              <View style={styles.progItem}>
                <PText style={styles.progText}>진행</PText>
                {SCENE_STEPS.map((st) => (
                  <View key={st.id} style={[styles.dot, isDone(sceneStepKey(id, st.id, lv)) && { backgroundColor: Colors.rosePink }]} />
                ))}
              </View>
            </View>
          </View>
          {tag ? <PText style={[styles.tag, done && styles.tagDone]}>{tag}</PText> : null}
          <Chevron />
        </View>
      )}
    </Pressable>
  );
}

/** 데이터 없는 과 · 장면: 점선 · 자물쇠 '커밍순' (눌러도 열리지 않아요) */
export function LockRow({ no, lead, title, sub, toast = '커밍순이에요' }: { no: string; lead?: ReactNode; title: string; sub: string; toast?: string }) {
  return (
    <Pressable onPress={() => showToast(toast)} accessibilityRole="button" accessibilityLabel={`${title} 커밍순`}>
      <View style={[styles.row, styles.rowLock]}>
        <View style={[styles.no, styles.noLock]}>
          {lead ?? <PText style={[styles.noText, { color: LOCK_INK }]}>{no}</PText>}
        </View>
        <View style={styles.rt}>
          <PText style={[styles.rtB, { color: '#6F6880' }]}>{title}</PText>
          <PText style={styles.rtS} numberOfLines={1}>
            {sub}
          </PText>
        </View>
        <SoonMark />
      </View>
    </Pressable>
  );
}

/** 자물쇠 '커밍순' 표시 (LockRow 오른쪽 · 교재 소개 목차의 잠긴 과도 같아요) */
export function SoonMark() {
  return (
    <View style={styles.soon}>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={LOCK_INK} strokeWidth={2.4} strokeLinecap="round">
        <Path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" />
      </Svg>
      <PText style={styles.soonText}>커밍순</PText>
    </View>
  );
}

/** 비회원 잠김 (둘째 챕터부터): 흐린 줄 · 자물쇠 '회원 전용'. 누르면 잠김 1번 · 첫 챕터를 끝냈으면 권유 시트 */
function MemberRow({ no, title, sub, onPress }: { no: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} sound={false} accessibilityRole="button" accessibilityLabel={`${title}, 지점 회원 전용`}>
      <View style={[styles.row, styles.rowMember]}>
        <View style={[styles.no, styles.noLock]}>
          <PText style={[styles.noText, { color: LOCK_INK }]}>{no}</PText>
        </View>
        <View style={styles.rt}>
          <PText style={[styles.rtB, { color: '#6F6880' }]}>{title}</PText>
          <PText style={styles.rtS} numberOfLines={1}>
            {sub}
          </PText>
        </View>
        <View style={styles.soon}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={Colors.purple} strokeWidth={2.4} strokeLinecap="round">
            <Path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" />
          </Svg>
          <PText style={[styles.soonText, { color: Colors.purple }]}>회원 전용</PText>
        </View>
      </View>
    </Pressable>
  );
}

/** 교재 첫 과를 다 끝냈는지 (비회원 '다음 챕터' 권유) */
const levelFirstDone = (L: StudyLevel) => {
  const first = L.lessons[0];
  return !!first && STAGES.flatMap((k) => stepsOf(L, first)[k]).every((st) => isDone(stepKey(L.lv, first.no, st.id)));
};

export function Chevron({ color = Colors.inkSub, size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="m9 6 6 6-6 6" />
    </Svg>
  );
}

/** 레벨 진도 '0/20과' (3D 이름표) */
export const levelProgress = (L: StudyLevel) => `${levelDoneCount(L)}/${L.total ?? L.lessons.length}${isSessionKind(L.kind) ? '회' : '과'}`;

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, padding: 14, gap: 12 },
  ptitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 23, letterSpacing: -0.3 },
  about: { marginTop: 3, marginHorizontal: 0, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, color: Colors.inkSub },
  cont: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#F1EBDC' },
  contT: { flex: 1, minWidth: 0 },
  contSmall: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  contB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  lessons: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, paddingRight: 10, paddingLeft: 12, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  rowPressed: { transform: [{ scale: 0.98 }] },
  rowNext: { backgroundColor: Colors.nextSoft },
  tag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  tagDone: { color: Colors.inkSub },
  rowLock: { borderStyle: 'dashed', borderColor: LOCK_LINE, backgroundColor: 'transparent' },
  rowMember: { borderColor: LOCK_LINE, backgroundColor: '#F4F0E6', opacity: 0.85 },
  no: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  noLock: { backgroundColor: 'transparent', borderColor: LOCK_LINE },
  noText: { fontFamily: Font.display, fontSize: 12, lineHeight: 15 },
  rt: { flex: 1, minWidth: 0, gap: 2 },
  rtB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 19.5, letterSpacing: -0.2 },
  rtS: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  // Lv.3 · 4 는 예습 점이 4개라 한 줄에 다 들어가게 틈 · 점을 조금 좁혀요 (넘치면 복습만 다음 줄로 떨어졌어요)
  prog: { marginTop: 5, flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4 },
  progItem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  // 글자와 첫 점 사이는 점끼리보다 조금 더 (붙어 보이지 않게)
  progText: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16, marginRight: 2 },
  dot: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: Colors.white },
  soon: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  soonText: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16, color: LOCK_INK },
  more: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: '#C9C2B3' },
  moreText: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, color: Colors.inkSub, textAlign: 'center' },
  empty: { paddingTop: 18, paddingHorizontal: 8, paddingBottom: 8, alignItems: 'center', gap: 8 },
  emptyB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  emptyS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19.5, color: Colors.inkSub, textAlign: 'center' },
  // 글 ↔ 버튼 EMPTY_BTN_GAP (칸 gap 8 + 6 · 앱의 빈 상태와 같아요 · constants/theme)
  emptyBtnAt: { marginTop: EMPTY_BTN_GAP - 8 },
  emptyBtn: { height: 46, paddingHorizontal: 22, borderRadius: 23, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19 },
  pressedLite: { transform: [{ scale: 0.98 }] },
});
