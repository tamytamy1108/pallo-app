import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/ui/appear';
import { FitText } from '@/components/ui/fit-text';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { DIARY_EXAMPLES, DIARY_STICKERS, PRO_NOTES, teamNameByNo } from '@/data/account';
import { sfx } from '@/lib/feedback';

import { AccountPage, Box, Lift } from './parts';
import { useNoteState } from './store';

const Y = 2026;
const M = 11;
const stName = (k: string) => (DIARY_STICKERS.find((x) => x[0] === k) ?? [k, k])[1];

/**
 * 나의 스터디 일기 모아 보기 (프로토타입 내 활동 › 일기 diaryHTML): 이달 요약 · 날짜별 카드 (달력은 2026-11-29 뺐어요) → 그날 노트.
 * 프로토타입은 '내 활동' 탭 안에 있어요 — 앱은 PRO'S NOTE 의 '나의 스터디 일기' 칸에서 바로 열어요.
 */
export function DiaryList() {
  const { diary } = useNoteState();
  const of = (id: string) => diary[id] ?? DIARY_EXAMPLES[id] ?? null;
  const DY = PRO_NOTES.filter((n) => of(n.id)?.at);
  const cnt: Record<string, number> = {};
  DY.forEach((n) => (of(n.id)?.st ?? []).forEach((k) => (cnt[k] = (cnt[k] ?? 0) + 1)));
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
            <PText style={styles.heroS}>{`${Y}년 ${M}월 스터디 일기`}</PText>
            <PText style={styles.heroB}>{`${DY.length}편`}</PText>
            {/* 한 줄로: 좁은 폰에서는 글자를 조금 줄여요 (줄바꿈 대신) */}
            {top ? <FitText style={styles.heroTop} min={0.8}>{top}</FitText> : null}
          </View>
          {/* 가입 '지점 회원이에요?' 카드처럼 오른쪽 끝에서 빼꼼 솟는 팔로로 (같은 그림 · 크기) */}
          <Appear kind="reactHop" delay={260} style={styles.heroChar}>
            <Image source={require('@/assets/characters/av/body-yellow.png')} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} accessibilityIgnoresInvertColors />
          </Appear>
        </View>
      </Lift>
      {DY.length ? (
        <>
          <PText style={styles.ym}>{`${Y}년 ${M}월`}</PText>
          {DY.map((n) => {
            const d = of(n.id);
            return (
              <Box key={n.id} onPress={() => open(n.id)} label={`${n.m}월 ${n.d}일 일기`} style={styles.en}>
                <View style={styles.enD}>
                  <PText style={styles.enDs}>{`${n.m}월`}</PText>
                  <PText style={styles.enDb}>{n.d}</PText>
                  <PText style={styles.enDs}>{n.wd}</PText>
                </View>
                <View style={styles.enTx}>
                  <PText style={styles.enK}>{`${teamNameByNo(n.team)} · ${n.pro} 프로`}</PText>
                  <PText style={styles.enP}>{d?.t ?? ''}</PText>
                  {d?.st.length ? <PText style={styles.enTg}>{d.st.map(stName).join(' · ')}</PText> : null}
                </View>
              </Box>
            );
          })}
        </>
      ) : (
        <PText style={styles.empty}>PRO&apos;S NOTE 맨 아래에서 오늘의 스터디 일기를 써 봐요.</PText>
      )}
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 12, paddingBottom: 40, gap: 10 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 94, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple, overflow: 'hidden' },
  heroTx: { flex: 1, minWidth: 0 },
  heroS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: '#E3DBF7' },
  // '3편' 이 위 날짜 줄에 붙어 보여서 띄워요 (2026-11-26)
  heroB: { marginTop: 8, fontFamily: Font.display, fontSize: 26, lineHeight: 30, color: Colors.white },
  heroTop: { marginTop: 8, fontFamily: Font.body900, fontSize: 11, lineHeight: 16, color: Colors.yellow },
  // onboarding/member 의 hero 와 같은 크기 · 자리 (몸 그림 332:520)
  heroChar: { position: 'absolute', right: -42, bottom: -22, width: 132, height: (132 * 332) / 520 },
  ym: { marginTop: 4, marginHorizontal: 2, marginBottom: -2, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  en: { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  enD: { width: 36, alignItems: 'center' },
  enDs: { marginTop: 3, fontFamily: Font.body800, fontSize: 11, lineHeight: 14, color: Colors.inkSub },
  enDb: { fontFamily: Font.display, fontSize: 18, lineHeight: 20 },
  enTx: { flex: 1, minWidth: 0, gap: 3 },
  enK: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  enP: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  enTg: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.inkSub },
  empty: { paddingVertical: 30, textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
});
