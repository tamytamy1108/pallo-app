import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { useCurrentDraft, useUnsentNotes } from '@/api/use-pro-note-write';
import { Icon, Lift } from '@/components/account/parts';
import { UnsentBanner } from '@/components/account/pro-note-write-parts';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

/**
 * 홈 출석 카드 아래 (프로 · 지점 관리자만): 안 보낸 지난 수업 노트 띠(닫을 수 없어요) · 오늘 쓰던 노트 '노트 이어 쓰기'.
 * 둘 다 없으면 아무것도 안 그려요.
 */
export function ProNoteHome() {
  const unsent = useUnsentNotes().data ?? [];
  const draft = useCurrentDraft().data ?? null;
  if (!unsent.length && !draft) return null;
  const answered = draft ? draft.questions.filter((q) => q.status === 'ANSWERED').length : 0;
  return (
    <View style={styles.wrap}>
      <UnsentBanner notes={unsent} />
      {draft ? (
        <Pressable
          onPress={() => {
            sfx('tap');
            router.push(`/me/notes/write?id=${encodeURIComponent(draft.id)}`);
          }}
          accessibilityRole="button"
          accessibilityLabel={`노트 이어 쓰기 · ${draft.course.title} · 질문 ${draft.questions.length}개`}>
          {({ pressed }) => (
            <Lift radius={18} dx={3} dy={3} pressed={pressed}>
              <View style={styles.card}>
                <View style={styles.ico}>
                  <Icon name="pen" size={18} color={Colors.white} strokeWidth={2.3} />
                </View>
                <View style={styles.tx}>
                  <PText style={styles.t}>노트 이어 쓰기</PText>
                  <PText style={styles.s}>{`${draft.course.title} · 질문 ${draft.questions.length}개 · 답 ${answered}개 · 저장됨`}</PText>
                </View>
                <PText style={styles.go}>›</PText>
              </View>
            </Lift>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  ico: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple, alignItems: 'center', justifyContent: 'center' },
  tx: { flex: 1, minWidth: 0 },
  t: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  s: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  go: { fontFamily: Font.body900, fontSize: 20, lineHeight: 24, color: Colors.inkSub },
});
