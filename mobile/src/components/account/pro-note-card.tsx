import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { MyPageNotePreview, MyPageProNote } from '@/api/my-page';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

import { Box, Icon, Lift } from './parts';

const WD = '일월화수목금토';
/** 'YYYY-MM-DD' → '11/10(월)' */
function dayLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}/${d}(${WD[new Date(y, m - 1, d).getDay()]})`;
}

/**
 * 마이 화면의 PRO'S NOTE 카드 (최신 받은 노트 · 새 노트 n · 모두 보기 ›) — 값은 마이 BFF(GET /me/mypage proNote) 그대로.
 * 앱엔 프로가 없어서 받은 노트만 보여요 (서버 응답의 sent 칸은 그리지 않아요).
 * 상자에 노트가 하나도 없으면(latest null) 버튼 대신 안내 문구.
 * 프로토타입 myPnHTML (.my-pnx: 보라 카드 안 크림 버튼). 새 노트 수는 상자 없이 노랑 글자로.
 */
export function ProNoteCard({ note }: { note: MyPageProNote }) {
  const n: MyPageNotePreview | null = note.received.latest ?? null;
  const open = () => {
    if (!n) return;
    sfx('tap');
    // 열람은 상세 화면이 서버에 남겨요 (POST /me/pros-notes/{id}/read)
    router.push(`/me/notes/${n.id}`);
  };

  return (
    <Box color={Colors.purple} style={styles.card}>
      <View style={styles.hd}>
        <Icon name="pen" size={18} color={Colors.yellow} fill={Colors.yellow} strokeWidth={2.4} />
        <PText style={styles.title}>PRO&apos;S NOTE</PText>
        {note.unreadCount > 0 ? <PText style={styles.fresh}>{`새 노트 ${note.unreadCount}`}</PText> : null}
        <View style={styles.sp} />
        <Pressable
          onPress={() => {
            sfx('tap');
            router.push('/me/notes');
          }}
          accessibilityRole="button"
          hitSlop={10}>
          <PText style={styles.all}>모두 보기 ›</PText>
        </Pressable>
      </View>
      {n ? (
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${dayLabel(n.date)} 노트 열기`}>
          {({ pressed }) => (
            <Lift radius={18} dx={0} dy={4} pressed={pressed}>
              <View style={styles.ft}>
                <PText style={styles.meta}>{`${dayLabel(n.date)} · ${n.courseTitle} · ${n.leaderName} 프로`}</PText>
                <PText style={styles.head}>{n.previewQuestion ?? '질문 없이 보낸 노트'}</PText>
                <PText style={styles.tags}>{`질문 ${n.questionCount}개`}</PText>
                <View style={styles.go}>
                  <PText style={styles.goText}>노트 열기</PText>
                </View>
              </View>
            </Lift>
          )}
        </Pressable>
      ) : (
        <View style={styles.ft}>
          <PText style={styles.meta}>아직 받은 노트가 없어요</PText>
          <PText style={styles.tags}>수업이 끝나면 프로가 노트를 보내 줘요</PText>
        </View>
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontFamily: Font.display, fontSize: 17, lineHeight: 21, color: Colors.white },
  fresh: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.yellow },
  sp: { flex: 1 },
  all: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.85)' },
  ft: { gap: 4, padding: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.cream },
  meta: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  head: { fontFamily: Font.display, fontSize: 20, lineHeight: 25 },
  tags: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  go: { marginTop: 8, height: 46, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  // 프로: 보낸 노트 · 받은 노트 (보라 카드 위 작은 알약)
});
