import { Image } from 'expo-image';
import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useStudyDiaries, type DiaryRowView } from '@/api/use-pros-note';
import { Appear } from '@/components/ui/appear';
import { Button } from '@/components/ui/button';
import { FitText } from '@/components/ui/fit-text';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { DIARY_STICKERS } from '@/data/account';
import { sfx } from '@/lib/feedback';

import { AccountPage, Box, Lift } from './parts';

const stName = (k: string) => (DIARY_STICKERS.find((x) => x[0] === k) ?? [k, k])[1];

/** 같은 달끼리 묶어요 (행은 이미 수업 날짜 최근 순) */
function monthGroups(rows: DiaryRowView[]) {
  const out: { key: string; label: string; rows: DiaryRowView[] }[] = [];
  for (const r of rows) {
    const key = `${r.y}-${r.m}`;
    const last = out[out.length - 1];
    if (last?.key === key) last.rows.push(r);
    else out.push({ key, label: `${r.y}년 ${r.m}월`, rows: [r] });
  }
  return out;
}

/**
 * 나의 스터디 일기 모아 보기 (프로토타입 내 활동 › 일기 diaryHTML): 요약 · 달별 날짜 카드 (달력은 2026-11-29 뺐어요) → 그날 노트.
 * 프로토타입은 '내 활동' 탭 안에 있어요 — 앱은 PRO'S NOTE 의 '나의 스터디 일기' 칸에서 바로 열어요.
 * 값: GET /me/pros-notes/diaries (useStudyDiaries) — 편 수는 전체, 자주 고른 스티커는 받아 온 일기로 세요.
 */
export function DiaryList() {
  const q = useStudyDiaries();
  const DY = q.data?.rows ?? [];
  const cnt: Record<string, number> = {};
  DY.forEach((r) => r.diary.st.forEach((k) => (cnt[k] = (cnt[k] ?? 0) + 1)));
  const top = Object.entries(cnt)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => `${stName(k)} ${v}`)
    .join(' · ');
  const open = (id: string) => {
    sfx('tap');
    router.push({ pathname: '/me/notes/[id]', params: { id, from: 'diary' } });
  };

  return (
    <AccountPage title="나의 스터디 일기" bodyStyle={styles.body}>
      <Lift radius={20}>
        <View style={styles.hero}>
          <View style={styles.heroTx}>
            <PText style={styles.heroS}>지금까지 쓴 스터디 일기</PText>
            <PText style={styles.heroB}>{`${q.data?.total ?? 0}편`}</PText>
            {/* 한 줄로: 좁은 폰에서는 글자를 조금 줄여요 (줄바꿈 대신) */}
            {top ? <FitText style={styles.heroTop} min={0.8}>{top}</FitText> : null}
          </View>
          {/* 가입 '지점 회원이에요?' 카드처럼 오른쪽 끝에서 빼꼼 솟는 팔로로 (같은 그림 · 크기) */}
          <Appear kind="reactHop" delay={260} style={styles.heroChar}>
            <Image source={require('@/assets/characters/av/body-yellow.png')} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} accessibilityIgnoresInvertColors />
          </Appear>
        </View>
      </Lift>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : DY.length ? (
        <>
          {monthGroups(DY).map((g) => (
            <View key={g.key} style={styles.group}>
              <PText style={styles.ym}>{g.label}</PText>
              {g.rows.map((r) => (
                <Box key={r.noteId} onPress={() => open(r.noteId)} label={`${r.m}월 ${r.d}일 일기`} style={styles.en}>
                  <View style={styles.enD}>
                    <PText style={styles.enDs}>{`${r.m}월`}</PText>
                    <PText style={styles.enDb}>{r.d}</PText>
                    <PText style={styles.enDs}>{r.wd}</PText>
                  </View>
                  <View style={styles.enTx}>
                    <PText style={styles.enK}>{`${r.place} · ${r.pro} 프로`}</PText>
                    {r.diary.t ? <PText style={styles.enP}>{r.diary.t}</PText> : null}
                    {r.diary.st.length ? <PText style={styles.enTg}>{r.diary.st.map(stName).join(' · ')}</PText> : null}
                  </View>
                </Box>
              ))}
            </View>
          ))}
          {q.hasNextPage ? <Button label={q.isFetchingNextPage ? '불러오는 중…' : '더 보기'} variant="secondary" wide disabled={q.isFetchingNextPage} onPress={() => q.fetchNextPage()} /> : null}
        </>
      ) : (
        <PText style={styles.empty}>PRO&apos;S NOTE 맨 아래에서 오늘의 스터디 일기를 써 봐요.</PText>
      )}
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  // 제목 줄 아래 첫 카드까지 16 (화면 공통)
  body: { paddingTop: 16, paddingBottom: 40, gap: 10 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 94, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple, overflow: 'hidden' },
  heroTx: { flex: 1, minWidth: 0 },
  heroS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: '#E3DBF7' },
  // '3편' 이 위 날짜 줄에 붙어 보여서 띄워요 (2026-11-26)
  heroB: { marginTop: 8, fontFamily: Font.display, fontSize: 26, lineHeight: 30, color: Colors.white },
  heroTop: { marginTop: 8, fontFamily: Font.body900, fontSize: 11, lineHeight: 16, color: Colors.yellow },
  // onboarding/member 의 hero 와 같은 크기 · 자리 (몸 그림 332:520)
  heroChar: { position: 'absolute', right: -42, bottom: -22, width: 132, height: (132 * 332) / 520 },
  group: { gap: 10 },
  ym: { marginTop: 4, marginHorizontal: 2, marginBottom: -2, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  en: { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  enD: { width: 36, alignItems: 'center' },
  enDs: { marginTop: 3, fontFamily: Font.body800, fontSize: 11, lineHeight: 14, color: Colors.inkSub },
  enDb: { fontFamily: Font.display, fontSize: 18, lineHeight: 20 },
  enTx: { flex: 1, minWidth: 0, gap: 3 },
  enK: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  enP: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  enTg: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.inkSub },
  empty: { paddingVertical: EMPTY_PAD, textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
});
