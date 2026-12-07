import { StyleSheet, View } from 'react-native';

import type { AiTalkBook } from '@/api/ai-talk';
import { apiErrorMessage } from '@/api/errors';
import { useAiTalk } from '@/api/use-ai-talk';
import { Avatar, GhostButton, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyLayout } from '@/components/lesson/study-layout';
import { StudyTop } from '@/components/lesson/study-top';
import { naturalFor, TalkScreen, useAiCoach, type TalkPattern, type TalkScore } from '@/components/lesson/talk-view';
import { useSoundToggle } from '@/components/lesson/voice';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { isJaText } from '@/lib/study-lang';
import { fixedText } from '@/lib/words';
import type { Shown } from '@/lib/ai-coach';

/**
 * 레슨 AI 프리토킹 (/lesson/talk): 교재 세트(book)에 등록된 첫 질문으로 시작하고, 내가 대답할 때마다 서버 AI 의 반응 ·
 * 피드백 · 다음 질문을 받아요 (api/use-ai-talk). 3번 주고받으면 끝나고, 끝 화면에 AI 가 고친 문장이 보여요.
 * 한 과에서 하루 3번까지 — 시작 전 화면에서 남은 횟수를 보여 주고, 다 했으면 시작할 수 없어요.
 * 세트에 첫 질문이 없으면(quota.ready=false) '준비 중'이라 시작할 수 없어요. 교재 대본은 주제 참고용 예시 질문으로만 보내요.
 * 준비 중이거나 오늘 횟수를 다 썼으면 [대본 대화로 연습하기](onPractice)로 교재 대본 대화를 해서 이 단계를 끝낼 수 있어요 — 본학습 · 과 완료가 막히지 않게.
 */
export function AiTalkView({
  book,
  lessonId,
  who,
  sampleQuestions,
  patterns,
  title,
  source,
  doneLabel,
  onFinish,
  onLeave,
  onPractice,
}: {
  /** AI 대화를 할 수 없을 때(준비 중 · 오늘 횟수 다 씀) 교재 대본 대화로 바꿔요 */
  onPractice?: () => void;
  /** 첫 질문 · 지시를 가져올 교재 세트 (과 데이터 book) */
  book: AiTalkBook | null;
  /** 과 콘텐츠 id '레벨-과' — 하루 횟수의 단위 */
  lessonId: string;
  who: string;
  sampleQuestions: string[];
  patterns: TalkPattern[];
  title: string;
  source: string;
  doneLabel: string;
  onFinish: (s: TalkScore) => void;
  onLeave: () => void;
}) {
  const ja = isJaText(sampleQuestions[0]);
  const talk = useAiTalk({ book, lessonId, partner: who, language: ja ? 'JA' : 'EN', sampleQuestions, patterns: patterns.map((p) => p.short) });
  // 끝 화면: 서버가 고친 문장(바른 문장)에서 AI 자연스럽게 말하기를 답마다 한 번 받아요 (사용자 요청 2026-12-07 · 영어 · 일본어)
  const better = useAiCoach(
    talk.timeline.map((it) => ({ text: fixedText(it.parts), ja, question: it.q, model: talk.examplesByQ[it.q]?.[0], stepId: 'lesson-ai-talk' })),
    true,
  );
  // 자연스럽게 말하기: AI → 대본 대화와 같은 규칙(lesson/level-up) → 아직 안 보여 준 예시 답 — 한 대화에서 같은 문장은 한 번만 (2026-12-04 · 12-07)
  const shown: Shown = new Set();
  const timeline = talk.timeline.map((it, n) => ({ ...it, up: naturalFor(it.parts.map((p) => p.t).join(''), fixedText(it.parts), better[n]?.better, talk.examplesByQ[it.q] ?? [], ja, shown) }));

  if (!talk.started) return <AiTalkGate who={who} title={title} talk={talk} onLeave={onLeave} onPractice={onPractice} />;
  return (
    <TalkScreen
      title={title}
      source={source}
      partner={who}
      patterns={patterns}
      total={talk.turns}
      answered={talk.answered}
      done={talk.finished}
      busy={talk.busy}
      log={talk.log}
      examples={talk.examples}
      timeline={timeline}
      endTitle={ja ? 'いい 会話だったね！' : 'Great talk!'}
      endLine={talk.closing}
      ja={ja}
      onSend={(v) =>
        talk.send(v).catch((e: unknown) => {
          showToast(apiErrorMessage(e));
          throw e;
        })
      }
      onFinish={onFinish}
      onLeave={onLeave}
      doneLabel={doneLabel}
    />
  );
}

/** 시작 전: 오늘 남은 횟수 + [시작] (다 했으면 [나가기]) */
function AiTalkGate({ who, title, talk, onLeave, onPractice }: { who: string; title: string; talk: ReturnType<typeof useAiTalk>; onLeave: () => void; onPractice?: () => void }) {
  const sound = useSoundToggle();
  const q = talk.quota;
  const left = q.data?.remaining ?? 0;
  const limit = q.data?.limit ?? 3;
  const ready = q.data?.ready ?? false;

  let body;
  let foot = null;
  // AI 대화를 못 할 때: 교재 대본 대화로 이 단계를 끝내요 (없으면 나가기만)
  const practiceFoot = onPractice ? (
    <>
      <YellowButton label="대본 대화하기" onPress={onPractice} />
      <GhostButton label="나가기" onPress={onLeave} />
    </>
  ) : (
    <YellowButton label="나가기" onPress={onLeave} />
  );
  if (q.isPending) body = <LoadingState />;
  else if (q.isError) body = <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  else if (!ready) {
    body = (
      <View style={styles.card}>
        <View style={styles.head}>
          <Avatar name={who} size={44} />
          <PText style={styles.headT}>{`AI 프리토킹 · ${who}`}</PText>
        </View>
        <PText style={styles.desc} color={Colors.inkSub}>
          {'AI 대화는 커밍순이에요'}
        </PText>
      </View>
    );
    foot = practiceFoot;
  } else {
    body = (
      <View style={styles.card}>
        <View style={styles.head}>
          <Avatar name={who} size={44} />
          <PText style={styles.headT}>{`AI 프리토킹 · ${who}`}</PText>
        </View>
        <PText style={styles.desc} color={Colors.inkSub}>
          {`${talk.turns}번 주고받아요 · 끝나면 내 문장을 고쳐 줘요`}
        </PText>
        <View style={StyleSheet.flatten([styles.left, left === 0 && styles.leftOut])}>
          <PText style={styles.leftT}>{left > 0 ? `오늘 이 과에서 ${left}번 더 할 수 있어요` : onPractice ? `오늘 ${limit}번 다 했어요 · 대본 대화는 할 수 있어요` : `오늘 ${limit}번 다 했어요 · 내일 또 해요`}</PText>
          <PText style={styles.leftS} color={Colors.inkSub}>
            {`하루 ${limit}번까지`}
          </PText>
        </View>
        {talk.startError ? (
          <PText style={styles.err} color={Colors.inkSub}>
            {apiErrorMessage(talk.startError)}
          </PText>
        ) : null}
      </View>
    );
    foot = left > 0 ? <YellowButton label={talk.starting ? '시작하는 중…' : '시작'} disabled={talk.starting} onPress={talk.start} /> : practiceFoot;
  }

  return (
    <View style={styles.flex}>
      <StudyTop title={title} done={0} total={talk.turns} soundOff={sound.soundOff} onToggleSound={sound.toggle} onClose={onLeave} />
      <StudyLayout foot={foot}>{body}</StudyLayout>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { marginTop: 14, gap: 14, padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headT: { flexShrink: 1, fontFamily: Font.body900, fontSize: 16.5, lineHeight: 23 },
  desc: { fontFamily: Font.body700, fontSize: 14, lineHeight: 21 },
  left: { gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.yellow },
  leftOut: { backgroundColor: Colors.cream },
  leftT: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  leftS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  err: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
});
