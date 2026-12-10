import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useMyPage } from '@/api/use-my-page';
import { type NoteRowView, useNoteWait, useProsNotes, useStudyDiaries } from '@/api/use-pros-note';
import { useProsNoteDrafts } from '@/api/use-pros-note-write';
import { Pressable } from '@/components/ui/pressable';
import { AccountPage, Box, Icon, Lift } from '@/components/account/parts';
import { DiaryList } from '@/components/account/diary-list';
import { NoteRow, savedNoteItems } from '@/components/account/pro-note-parts';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/skeleton';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { PN_TAG_COLOR } from '@/data/account';
import { sfx } from '@/lib/feedback';
import { joinDots } from '@/lib/join-dots';
import { toggleExpression, useSavedExpressions } from '@/state/expressions';
import { MemberOnly } from '@/components/common/member-lock';
import { nowDate } from '@/components/home/attendance';
import { dayKey } from '@/state/today-goal';
import { ChipScroll } from '@/components/ui/chip-scroll';

/** 2026-12-08 → 12/8 */
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/**
 * PRO'S NOTE 모아 보기 (프로토타입 pnListHTML): 오늘 준비 중 · 나의 스터디 일기 · 저장한 표현 · 전체 / 팀별 / 저장한 표현 탭.
 * ?view=diary 면 나의 스터디 일기 모아 보기 (프로토타입 내 활동 › 일기 diaryHTML).
 * 값: 목록 = GET /me/pros-notes (api/use-pros-note.ts useProsNotes · 받은 노트 RECEIVED · 팀 칩 = courseId),
 * 팀 칩 = GET /me/mypage (study.teams). 일기 = GET /me/pros-notes/diaries (useStudyDiaries). 저장한 표현은 기기에만. 앱엔 프로가 없어서 보낸 노트(SENT) 칸은 그리지 않아요.
 * '오늘 n팀 노트 준비 중' = GET /me/pros-notes/preparing (같은 테이블 리더가 아직 쓰는 중인 노트).
 */
function ProNotesScreen() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  if (view === 'diary') return <DiaryList />;
  return <NotesList />;
}

/**
 * 목록 몸통: 처음 받는 중 · 실패(다시 시도) · 빈 목록 · 행 + [더 보기].
 * 머리 '2026년 11월' 은 행의 달이 바뀔 때마다 (최근 보낸 순).
 */
function NoteListBody({ q, empty, children }: { q: ReturnType<typeof useProsNotes>; empty: ReactNode; children: (rows: NoteRowView[]) => ReactNode }) {
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <>{empty}</>;
  return (
    <>
      {monthGroups(q.data).map((g, i) => (
        <View key={g.key} style={[styles.group, i > 0 && styles.groupNext]}>
          <PText style={styles.ym}>{g.label}</PText>
          {children(g.rows)}
        </View>
      ))}
      {q.isFetchingNextPage ? <SkeletonRows rows={2} /> : q.hasNextPage ? <Button label="더 보기" variant="secondary" wide onPress={() => q.fetchNextPage()} /> : null}
    </>
  );
}

/** 같은 달끼리 묶어요 (행은 이미 최근 순) — 해는 수업 날짜의 해 */
function monthGroups(rows: NoteRowView[]) {
  const out: { key: string; label: string; rows: NoteRowView[] }[] = [];
  for (const r of rows) {
    const key = `${r.y}-${r.m}`;
    const last = out[out.length - 1];
    if (last?.key === key) last.rows.push(r);
    else out.push({ key, label: `${r.y}년 ${r.m}월`, rows: [r] });
  }
  return out;
}

function NotesList() {
  const saved = savedNoteItems(useSavedExpressions());
  // 팀 칩 = 내 스터디에서 듣는 수업 (마이 집계 study.teams · courseId 로 서버가 걸러요)
  const teams = useMyPage().data?.study?.teams ?? [];
  const waits = useNoteWait();
  const drafts = useProsNoteDrafts().data ?? [];
  // 토스트 [보러가기] → /me/notes?tab=saved 로 오면 저장한 표현 탭부터
  const { tab: firstTab } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<string>(firstTab === 'saved' ? 'saved' : 'all');
  const q = useProsNotes('RECEIVED', tab === 'all' || tab === 'saved' ? null : tab);
  // 내 스터디 일기 (서버) — 칸에는 전체 수와 가장 최근 수업 일기 한 줄
  const diaries = useStudyDiaries().data;
  const last = diaries?.rows[0];
  const sv = saved[saved.length - 1];
  const tabs: [string, string][] = [['all', '전체'], ...teams.map((t): [string, string] => [t.courseId, t.courseTitle]), ['saved', `저장한 표현 ${saved.length}`]];

  // 열람은 상세 화면이 남겨요 (받은 노트를 열면 POST /read)
  const open = (id: string) => {
    sfx('tap');
    router.push({ pathname: '/me/notes/[id]', params: { id, from: 'list' } });
  };

  // 탭을 바꿨을 때 탭 줄 아래로 내려 보고 있었으면, 탭 줄이 위 줄 바로 아래 오게 올려 새 목록을 처음부터 보여요 (새 목록 머리가 위 줄 밑에 잘려 보이지 않게)
  const scroll = useRef<ScrollViewInstance>(null);
  const chips = useRef<ViewInstance>(null);
  const lastTab = useRef(tab);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    const sv = scroll.current;
    const inner = sv?.getInnerViewRef();
    const row = chips.current;
    if (!sv || !inner || !row) return;
    row.measureLayout(inner, (_x, ry) => {
      row.measureInWindow((_wx, wy) => {
        sv.measureInWindow((_sx, sy) => {
          // 지금 스크롤 자리 = 탭 줄의 본문 안 자리 - 화면에서 스크롤 칸 맨 위부터 탭 줄까지
          const now = ry - (wy - sy);
          const want = Math.max(0, ry - 8);
          if (now > want + 1) sv.scrollTo({ y: want, animated: false });
        });
      });
    });
  }, [tab]);

  // 어제 수업 노트를 아직 쓰는 중이면 '오늘' 이 아니라 날짜로 (노트 쓰기 화면과 같은 기기 날짜)
  const today = dayKey(nowDate().getTime());

  return (
    <AccountPage title="PRO'S NOTE" bodyStyle={styles.body} scrollRef={scroll}>
      <PText style={styles.intro}>{'수업이 끝나면 그날 배운 표현을 정리해서 보내 줘요.\n마음에 드는 건 저장해 두고 다시 봐요.'}</PText>
      {/* 리더: 아직 안 보낸 내 노트 (프로토타입 '오늘 … 노트 쓰는 중') — 누르면 이어 쓰기 */}
      {drafts.map((d) => (
        <Box
          key={d.id}
          color={Colors.yellow}
          style={styles.wait}
          label={`${d.course.title} 노트 이어 쓰기`}
          onPress={() => {
            sfx('tap');
            // 노트 쓰기는 한 화면(me/notes/write)으로 — 같은 노트 id 로 열어요 (2026-12-01 사용자 결정)
            router.push(`/me/notes/write?id=${encodeURIComponent(d.id)}`);
          }}>
          <PText style={styles.waitB}>{d.closed ? `${md(d.course.date)} ${d.course.title} 노트 · 아직 안 보냈어요` : `${d.course.date === today ? '오늘' : md(d.course.date)} ${d.course.title} 노트 쓰는 중`}</PText>
          <PText style={styles.waitS}>{`질문 ${d.questionCount}개 · 눌러서 ${d.closed ? '마저 보내기' : '이어 쓰기 · 끝나면 반에 보내기'}`}</PText>
        </Box>
      ))}
      {/* 오늘 수업에서 같은 테이블 리더가 아직 쓰는 중인 노트 (GET /me/pros-notes/preparing) */}
      {waits.map((w) => (
        <Box key={w.key} color={Colors.yellow} style={styles.wait}>
          <PText style={styles.waitB}>{`오늘 ${w.title} 노트 준비 중`}</PText>
          <PText style={styles.waitS}>{`${w.end}에 ${w.pro} 프로님이 보내 줘요`}</PText>
        </Box>
      ))}
      <View style={styles.two}>
        <Tile
          icon={<Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.tileImg} contentFit="contain" />}
          title="나의 스터디 일기"
          n={diaries?.total ?? 0}
          unit="편"
          // 길면 한 줄 끝에서 … (numberOfLines) — 짧은 일기 뒤에 … 를 붙이지 않아요 · 제목이 비면 날짜만
          preview={last ? joinDots(`${last.m}.${last.d}`, last.diary.t) : '노트 맨 아래에서 써요'}
          onPress={() => {
            sfx('tap');
            router.push({ pathname: '/me/notes', params: { view: 'diary' } });
          }}
        />
        <Tile
          sv
          icon={<Icon name="save" size={20} fill={Colors.purple} color={Colors.ink} strokeWidth={2} />}
          title="저장한 표현"
          n={saved.length}
          unit="개"
          // 작은 폰(360)에서도 한 줄에 다 보이게 짧게 ('노트에서 책갈피를 눌러 …' 로 잘렸어요 · 2026-12-09)
          preview={sv ? sv.title.slice(0, 22) : '책갈피를 눌러 모아요'}
          onPress={() => {
            sfx('tap');
            setTab('saved');
          }}
        />
      </View>
      <View ref={chips} collapsable={false} style={styles.chipsBox}>
        <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.tabsWrap} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
          {tabs.map(([k, l]) => {
            const on = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  sfx('tab');
                  setTab(k);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.tab, on && styles.tabOn]}>
                <PText style={styles.tabText} color={on ? Colors.white : Colors.ink}>
                  {l}
                </PText>
              </Pressable>
            );
          })}
        </ChipScroll>
      </View>
      {tab === 'saved' ? (
        saved.length ? (
          saved.map((x) => {
            return (
              <View key={x.key} style={styles.it}>
                <View style={styles.itB}>
                  <PText style={[styles.itTag, { color: PN_TAG_COLOR[x.tag] }]}>{`${x.tag} · ${x.label}`}</PText>
                  <PText style={styles.itTitle}>{x.title}</PText>
                  <PText style={styles.itP}>{x.body}</PText>
                </View>
                <Pressable
                  onPress={() => {
                    toggleExpression(x.expr);
                    showToast('저장을 취소했어요');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="저장 취소"
                  accessibilityState={{ selected: true }}
                  style={[styles.mk, styles.mkOn]}>
                  <Icon name="save" size={18} color={Colors.white} />
                </Pressable>
              </View>
            );
          })
        ) : (
          <NotesEmpty sub="노트에서 저장 버튼을 누르면 여기 모여요." />
        )
      ) : (
        // 이 반에서 받은 노트가 아직 없을 때: 빈 흰 칸 대신 '아직 없어요' (2026-11-26)
        <NoteListBody q={q} empty={<NotesEmpty sub={'이 반 수업이 끝나면 프로님이 노트를 보내 줘요.\n도착하면 알림을 드려요.'} />}>
          {(rows) => (
            <Box style={styles.list}>
              {rows.map((n, i) => (
                <NoteRow key={n.id} n={n} first={i === 0} fresh={n.fresh} onPress={() => open(n.id)} />
              ))}
            </Box>
          )}
        </NoteListBody>
      )}
    </AccountPage>
  );
}

/** 목록이 비었을 때: 팔로로 · '아직 없어요' · 한 줄 안내 */
function NotesEmpty({ sub }: { sub: string }) {
  return (
    <View style={styles.none} accessible accessibilityLabel={`아직 없어요. ${sub.replace('\n', ' ')}`}>
      <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.noneImg} contentFit="contain" />
      <PText style={styles.noneT}>아직 없어요</PText>
      <PText style={styles.noneS}>{sub}</PText>
    </View>
  );
}

function Tile({ icon, title, n, unit, preview, sv, onPress }: { icon: ReactNode; title: string; n: number; unit: string; preview: string; sv?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title} ${n}${unit}`} style={styles.tileWrap}>
      {({ pressed }) => (
        <Lift radius={20} pressed={pressed}>
          <View style={[styles.tile, sv && styles.tileSv]}>
            <View style={[styles.tileIc, sv && styles.tileIcSv]}>{icon}</View>
            <PText style={styles.tileB}>{title}</PText>
            <PText style={styles.tileN}>
              {n}
              <PText style={styles.tileUnit}>{unit}</PText>
            </PText>
            <PText style={styles.tilePv} numberOfLines={1}>
              {preview}
            </PText>
          </View>
        </Lift>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 제목 줄 아래 16 (AccountPage 기본) · 칩 줄 → 첫 칸 14 (칸 사이 12 + chipsBox 2) — 받은 노트 · 저장한 표현 탭 모두 (2026-12-07)
  body: { gap: 12 },
  chipsBox: { marginBottom: 2 },
  intro: { fontFamily: Font.body700, fontSize: 13, lineHeight: 20, color: Colors.inkSub },
  wait: { paddingVertical: 14, paddingHorizontal: 16, gap: 2 },
  waitB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  waitS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  two: { flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 2 },
  tileWrap: { flex: 1, minWidth: 0 },
  tile: { gap: 2, padding: 12, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  tileSv: { backgroundColor: '#F3EEFB' },
  tileIc: { width: 38, height: 38, marginBottom: 6, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.cream, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileIcSv: { backgroundColor: Colors.yellow },
  tileImg: { width: 30, height: 19 },
  tileB: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19 },
  tileN: { fontFamily: Font.display, fontSize: 24, lineHeight: 27 },
  tileUnit: { fontFamily: Font.body900, fontSize: 12 },
  tilePv: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  tabsWrap: { flexGrow: 0 },
  tabs: { gap: 6 },
  tab: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, justifyContent: 'center' },
  tabOn: { backgroundColor: Colors.ink },
  tabText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  group: { gap: 12 },
  // 달이 바뀌는 묶음 사이는 칸 사이 12 + 4 = 16 (예전과 같게)
  groupNext: { marginTop: 4 },
  ym: { marginHorizontal: 2, marginBottom: -2, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  list: { paddingVertical: 4, paddingHorizontal: 14 },
  it: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 20, backgroundColor: Colors.white },
  itB: { flex: 1, minWidth: 0, gap: 3 },
  itTag: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  itTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 21.6 },
  itP: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 21 },
  mk: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  mkOn: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  // 빈 칸도 칩 줄 아래 14 (칸 사이 12 + chipsBox 2) 에 바로 (2026-12-07)
  none: { alignItems: 'center', gap: 4, paddingTop: 26, paddingBottom: 28, paddingHorizontal: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.line, borderRadius: 20 },
  noneImg: { width: 64, height: 41, marginBottom: 8 },
  noneT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  noneS: { textAlign: 'center', fontFamily: Font.body700, fontSize: 13, lineHeight: 19.5, color: Colors.inkSub },
});

/** 회원 전용 화면 (state/access 'proNote'): 비회원이 알림 · 주소로 바로 들어와도 '지점 회원이 되면 열려요' 칸만 보여요 */
export default function ProNotesScreenGate() {
  return (
    <MemberOnly feature="proNote" title="PRO'S NOTE">
      <ProNotesScreen />
    </MemberOnly>
  );
}
