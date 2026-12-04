/**
 * 레슨 AI 프리토킹 한 판 — 오늘 횟수(GET /ai-talks/quota) · 시작(POST /ai-talks) · 대답(POST /ai-talks/:id/replies)을 묶어
 * 대화 화면(TalkScreen) 모양(TalkMsg 줄 · 끝 화면 타임라인)으로 내 줘요.
 * - 시작하면 오늘 횟수를 응답 값으로 바로 바꿔요 (한 과 하루 3번)
 * - 내 대답은 보내자마자 말풍선으로 보이고, 실패하면 빼요 (send 가 실패로 끝나요 → 화면이 적던 글을 되돌려요)
 * - 대화가 끝나면 서버 교정(고친 문장)을 낱말 비교로 고친 조각(FixPart)으로 바꿔요
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { diffWords, type TalkMsg, type TalkTimelineItem } from '@/lib/talk';

import { replyAiTalk, startAiTalk, type AiTalkLine, type AiTalkReply, type AiTalkStartBody } from './ai-talk';
import { aiTalkQuotaQuery, queryKeys } from './queries';

type Session = { id: string; turns: number };

const partnerMsg = (l: AiTalkLine): TalkMsg => ({ who: 1, en: l.text, ko: l.translation ?? undefined });

/** 대답 결과 → 내 말 아래 피드백 상자 (칭찬 · 고칠 점). 다시 묻는 약한 답이면 반응 없이 고칠 점만 */
function reactMsg(r: AiTalkReply): TalkMsg | null {
  if (r.grade === 'GOOD') return { react: true, g: 'good', en: r.reaction || 'Great answer!', why: r.feedback ?? '' };
  const en = r.retry ? undefined : (r.reaction ?? undefined);
  const why = r.feedback ?? '';
  return en || why ? { react: true, g: 'tip', en, why } : null;
}

export function useAiTalk(body: AiTalkStartBody) {
  const queryClient = useQueryClient();
  const quota = useQuery(aiTalkQuotaQuery(body.lessonId, body.book));
  const [session, setSession] = useState<Session | null>(null);
  const [log, setLog] = useState<TalkMsg[]>([]);
  const [answered, setAnswered] = useState(0);
  const [examples, setExamples] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [timeline, setTimeline] = useState<TalkTimelineItem[]>([]);
  const [closing, setClosing] = useState<string | null>(null);
  // 질문마다 서버가 준 예시 답 — 끝 화면 '자연스럽게 말하기'의 모범 답으로 써요 (알아볼 수 없는 답 · 짧은 답 · 2026-12-04)
  const [examplesByQ, setExamplesByQ] = useState<Record<string, string[]>>({});
  const remember = (l: AiTalkLine) => {
    if (l.examples.length) setExamplesByQ((m) => ({ ...m, [l.text]: l.examples }));
  };

  const start = useMutation({
    mutationFn: () => startAiTalk(body),
    onSuccess: (r) => {
      queryClient.setQueryData(queryKeys.aiTalkQuota(body.lessonId, body.book), r.quota);
      setSession({ id: r.id, turns: r.turns });
      setLog([partnerMsg(r.partner)]);
      setExamples(r.partner.examples);
      remember(r.partner);
    },
    // 다 했다 · 준비 중(409)이면 서버 값으로 다시 맞춰요
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.aiTalkQuota(body.lessonId, body.book) }),
  });

  const reply = useMutation({
    mutationFn: replyAiTalk,
    onSuccess: (r, { text }) => {
      setLog((l) => {
        const next = l.slice(0, -1);
        next.push({ who: 0, en: text, retry: r.retry });
        const rx = reactMsg(r);
        if (rx) next.push(rx);
        // 끝나면 마무리 인사는 끝 화면 머리에 보여요
        if (!r.finished) next.push(partnerMsg(r.partner));
        return next;
      });
      setAnswered(r.answeredTurns);
      setExamples(r.finished ? [] : r.partner.examples);
      if (!r.finished) remember(r.partner);
      if (r.finished) {
        setClosing(r.partner.text);
        setTimeline(r.corrections.map((c) => ({ q: c.question, parts: diffWords(c.answer, c.corrected) })));
        setFinished(true);
      }
    },
  });

  /** 대답 보내기 — 실패하면 보낸 말풍선을 빼고 실패로 끝나요 */
  const send = async (text: string) => {
    if (!session || reply.isPending || finished) return;
    setLog((l) => [...l, { who: 0, en: text }]);
    try {
      await reply.mutateAsync({ id: session.id, text });
    } catch (e) {
      setLog((l) => l.slice(0, -1));
      throw e;
    }
  };

  return {
    quota,
    started: session !== null,
    starting: start.isPending,
    startError: start.error,
    start: () => start.mutate(),
    turns: session?.turns ?? 3,
    answered,
    finished,
    /** AI 가 다음 말을 만드는 중 */
    busy: reply.isPending,
    log,
    examples,
    timeline,
    /** 질문 글 → 그 질문의 예시 답 */
    examplesByQ,
    closing,
    send,
  };
}
