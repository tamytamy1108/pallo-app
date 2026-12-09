/**
 * PRO'S NOTE 목록(GET /me/pros-notes) · 한 장(GET /me/pros-notes/{id}) 을 노트 화면 부품 모양(ProNote 항목 튜플)으로 바꾸고, 받은 노트면 열람을 남겨요.
 * 항목 종류는 서버 질문 type(분류 배치의 주 유형)으로 정해요(tagOf · 가짜 서버는 extras.tags). 예문 · 반에 남긴 인사는 서버에 담을 곳이 없어
 * extras(가짜 서버)가 없으면 비워 두고 화면이 그리지 않아요.
 * 받은 사람의 반응(고마워요 · 감사 인사 · 스터디 일기)도 여기 — 바꾸는 훅이 성공하면 그 노트 · 일기 목록을 다시 받아요.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import type { Diary, ProNote, ProNoteTag } from '@/data/account';

import type { Page } from './client';
import { ApiError } from './errors';
import type {
  ProsNoteBox,
  ProsNoteDetail,
  ProsNoteListItem,
  ProsNoteMember,
  ProsNoteMessage,
  ProsNoteMessageInput,
  ProsNotePreparing,
  ProsNoteQuestionType,
  ProsNoteSummary,
  StudyDiary,
  StudyDiaryRow,
} from './pros-notes';
import {
  deleteProsNoteMessage,
  editProsNoteMessage,
  fetchProsNoteDiary,
  fetchProsNotes,
  fetchProsNotesPreparing,
  fetchStudyDiaries,
  markProsNoteRead,
  saveProsNoteDiary,
  sendProsNoteMessage,
  thankProsNote,
  unthankProsNote,
} from './pros-notes';
import { prosNoteQuery, queryKeys } from './queries';
import { loadedOnly } from './query-client';

const WD = '일월화수목금토';

/**
 * 노트 화면 모양 — ProNote 와 같은 항목 튜플이라 항목 · 일기 · 표현 저장 부품을 그대로 써요.
 * team · when 은 서버 노트에 없어 빈 값이고, 수업 이름은 place 로 와요.
 */
export type NoteView = ProNote & {
  /** 수업 날짜의 해 (목록 '2026년 11월' 머리) */
  y: number;
  /** 수업 이름 (화면 머리 · 일기 · 저장한 표현 출처) */
  place: string;
  /** 내가 쓴 노트(리더)면 true */
  sent: boolean;
  /** 받은 사람 수 · 그중 연 사람 수 (보낸 노트) */
  total: number;
  readN: number;
  /** 내가 고마워요를 눌렀는지 (받은 노트) */
  thanked: boolean;
  /** 고마워요 수 */
  thanksN: number;
  /** 고마워요 누른 사람 — 최근 누른 순 */
  thankedBy: ProsNoteMember[];
  /** 감사 인사 — 보낸 순 */
  messages: ProsNoteMessage[];
};

/** 답변이 없을 때 항목 설명 자리 */
const noAnswer = (status: ProsNoteDetail['questions'][number]['status']) => (status === 'ANSWERING' ? '답변을 만들고 있어요' : '답변을 받지 못했어요');

/** 노트 머리(날짜 · 수업 · 리더 · 받은/연 사람 수) — 목록 줄 · 상세가 같이 써요 */
function headView(s: ProsNoteSummary): Omit<NoteView, 'items' | 'bye' | 'thanked' | 'thanksN' | 'thankedBy' | 'messages'> {
  const [y, m, day] = s.course.date.split('-').map(Number);
  return {
    id: s.id,
    y,
    m,
    d: day,
    wd: WD[new Date(y, m - 1, day).getDay()],
    team: '',
    when: '',
    pro: s.leaderName,
    place: s.course.title,
    sent: s.viewerRole === 'LEADER',
    total: s.participantCount,
    readN: s.readCount,
  };
}

/**
 * 질문 주 유형(서버 분류) → 노트 항목 종류. 뜻 묻기는 '뜻', 문법 · 왜 그렇게 쓰는지는 '바로잡기', 표현을 배우는 질문(번역 · 쓰임 · 예문 · 비교 · 발음)은 '표현',
 * 나머지(질문이 아님 · 기타 · 아직 분류 전 · 모르는 값)는 '질문'.
 */
export function tagOf(type: ProsNoteQuestionType | null | undefined): ProNoteTag {
  switch (type) {
    case 'MEANING':
      return '뜻';
    case 'GRAMMAR':
      return '바로잡기';
    case 'TRANSLATE':
    case 'USAGE':
    case 'EXAMPLE':
    case 'COMPARE':
    case 'PRONUNCIATION':
      return '표현';
    default:
      return '질문';
  }
}

export function toNoteView(d: ProsNoteDetail): NoteView {
  const x = d.extras;
  return {
    ...headView(d.note),
    items: d.questions.map((q, i) => [x?.tags[i] ?? tagOf(q.type), q.question, q.answer ?? noAnswer(q.status), x?.examples[i] ?? q.examples ?? []]),
    bye: x?.bye ?? d.farewell ?? '',
    thanked: d.thanked,
    thanksN: d.thanksCount,
    thankedBy: d.thankedBy,
    messages: d.messages,
  };
}

/** 목록 한 줄 — 항목 미리 보기는 첫 질문 (+ 나머지 n개) · 받은 노트를 안 열었으면 fresh(NEW) */
export type NoteRowView = NoteView & { fresh: boolean };

export function toNoteRow({ note, unread }: ProsNoteListItem): NoteRowView {
  const more = note.questionCount > 1 ? ` 외 ${note.questionCount - 1}개` : '';
  return {
    ...headView(note),
    items: [['질문', `${note.previewQuestion}${more}`, '', []]],
    bye: '',
    thanked: false,
    thanksN: 0,
    thankedBy: [],
    messages: [],
    fresh: unread,
  };
}

/**
 * 노트 목록 — 받은 노트(courseId 로 수업 하나만) · 보낸 노트, 최근 보낸 순. 끝까지 내리면 fetchNextPage 로 다음 쪽을 이어 붙여요.
 * 행은 toNoteRow 모양.
 */
export function useProsNotes(box: ProsNoteBox, courseId: string | null = null) {
  return useInfiniteQuery({
    queryKey: queryKeys.prosNotes(box, courseId),
    queryFn: ({ pageParam, signal }) => fetchProsNotes({ box, courseId, cursor: pageParam }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items).map(toNoteRow),
  });
}

/** '오늘 ○○ 노트 준비 중' 한 줄 — 수업 이름 · 보내 줄 시각(수업 끝) · 리더 이름 */
export type NoteWaitView = { key: string; title: string; end: string; pro: string };

const toNoteWait = (p: ProsNotePreparing): NoteWaitView => ({ key: p.noteId, title: p.course.title, end: p.course.endTime, pro: p.leaderName });

/**
 * '오늘 ○○ 노트 준비 중' — 오늘 수업에서 같은 테이블 리더가 아직 쓰는 중인 노트 (GET /me/pros-notes/preparing). 없으면 빈 목록이라 안 그려요.
 * 리더가 보내면 받은 노트 목록으로 옮겨 가요.
 */
export function useNoteWait(): NoteWaitView[] {
  const q = useQuery({
    queryKey: queryKeys.prosNotesPreparing,
    queryFn: ({ signal }) => fetchProsNotesPreparing({ signal }),
    select: (rows) => rows.map(toNoteWait),
  });
  return q.data ?? [];
}

type NoteListCache = InfiniteData<Page<ProsNoteListItem>, string | null>;

/** 받아 둔 노트 목록에서 그 노트 줄 — 아직 안 연 노트면 unread. 목록을 안 받았으면 undefined */
function cachedNoteRow(queryClient: QueryClient, id: string): ProsNoteListItem | undefined {
  for (const [, d] of queryClient.getQueriesData<NoteListCache>({ queryKey: queryKeys.prosNotesAll })) {
    const hit = d?.pages.flatMap((p) => p.items).find((r) => r.note.id === id);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 노트 한 장 — 받은 노트를 처음 받아 오면 열람을 남기고 마이 '새 노트 n' 을 다시 받아요.
 * 목록 줄이 이미 읽음(unread false)이면 다시 남기지 않아요 (열 때마다 POST · 목록 다시 받기가 돌지 않게). 줄이 없으면 남겨요.
 */
export function useProsNote(id: string) {
  const queryClient = useQueryClient();
  const q = useQuery({ ...prosNoteQuery(id), select: toNoteView });
  const read = useMarkProsNoteRead();
  const shouldMark = q.data != null && !q.data.sent && cachedNoteRow(queryClient, id)?.unread !== false;
  const { mutate } = read;
  // 이 화면에서 노트 하나에 한 번만 — 실패하면 목록 줄이 되돌아가 shouldMark 가 다시 true 가 되는데, 그때 또 보내면 끝없이 돌아요 (다음에 열 때 다시 남겨요)
  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (!shouldMark || marked.current === id) return;
    marked.current = id;
    mutate(id);
  }, [shouldMark, id, mutate]);
  return q;
}

/**
 * 받은 노트 열람 기록 — 목록 줄 NEW 를 바로 끄고(실패하면 되돌려 다음에 열 때 다시 남겨요),
 * 끝나면 마이 카드의 '새 노트 n' · 노트 목록을 다시 받아요.
 */
export function useMarkProsNoteRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markProsNoteRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.prosNotesAll, ...loadedOnly });
      const lists = queryClient.getQueriesData<NoteListCache>({ queryKey: queryKeys.prosNotesAll });
      queryClient.setQueriesData<NoteListCache>({ queryKey: queryKeys.prosNotesAll }, (d) =>
        d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((r) => (r.note.id === id && r.unread ? { ...r, unread: false } : r)) })) } : d,
      );
      return { lists };
    },
    // 열람 기록이 실패해도 노트는 그대로 보여요 — 줄은 되돌려 두고, 다음에 열 때 다시 남겨요(멱등)
    onError: (_e, _id, ctx) => {
      for (const [key, d] of ctx?.lists ?? []) queryClient.setQueryData(key, d);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
        queryClient.invalidateQueries({ queryKey: queryKeys.prosNotesAll }),
      ]),
  });
}

/** 고마워요 누르기 · 취소 — 그 노트(누른 사람 · 수)를 다시 받아요 */
export function useThankProsNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => (on ? thankProsNote(id) : unthankProsNote(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.prosNote(id) }),
  });
}

/**
 * 프로님께 감사 인사 보내기(노트당 한 번) — 그 노트(보낸 마음)를 다시 받아요.
 * 이미 보냈다는 409 면(다른 기기에서 보냄 등) 노트를 다시 받아 보낸 상태로 바꿔요 — 문구는 부르는 쪽이 서버 문구 그대로 띄워요.
 */
export function useSendProsNoteMessage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProsNoteMessageInput) => sendProsNoteMessage(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.prosNote(id) }),
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) void queryClient.invalidateQueries({ queryKey: queryKeys.prosNote(id) });
    },
  });
}

/** 내 감사 인사 고치기 (글 · 공개 범위) — 그 노트를 다시 받아요 */
export function useEditProsNoteMessage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, ...input }: ProsNoteMessageInput & { messageId: number }) => editProsNoteMessage(id, messageId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.prosNote(id) }),
  });
}

/** 내 감사 인사 지우기 — 그 노트를 다시 받아요 (지우면 다시 보낼 수 있어요) */
export function useDeleteProsNoteMessage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (messageId: number) => deleteProsNoteMessage(id, messageId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.prosNote(id) }),
  });
}

/** 일기 저장 시각 → 화면 글 'M.D HH:mm' (기기 시각대) */
function diaryStamp(iso: string) {
  const t = new Date(iso);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${t.getMonth() + 1}.${t.getDate()} ${p2(t.getHours())}:${p2(t.getMinutes())}`;
}

/** 서버 일기 → 일기 카드 모양 (st 스티커 · q 질문 번호 · t 글 · at 저장 시각 글) */
export function toDiary(d: StudyDiary): Diary {
  return { st: d.stickers, q: d.questionIndex, t: d.text, at: diaryStamp(d.savedAt) };
}

/** 그 노트에 쓴 내 스터디 일기 — 안 썼으면 null */
export function useProsNoteDiary(id: string) {
  return useQuery({
    queryKey: queryKeys.prosNoteDiary(id),
    queryFn: ({ signal }) => fetchProsNoteDiary(id, { signal }),
    select: (d) => (d ? toDiary(d) : null),
  });
}

/** 스터디 일기 저장(덮어쓰기) — 그 노트 일기 · 일기 모아 보기를 다시 받아요 */
export function useSaveProsNoteDiary(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: Diary) => saveProsNoteDiary(id, { stickers: d.st, questionIndex: d.q, text: d.t }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.prosNoteDiary(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studyDiaries }),
      ]),
  });
}

/** 일기 모아 보기 한 줄 — 수업 날짜(해 · 달 · 날 · 요일) · 수업 이름 · 리더 · 일기 */
export type DiaryRowView = { noteId: string; y: number; m: number; d: number; wd: string; place: string; pro: string; diary: Diary };

function toDiaryRow(r: StudyDiaryRow): DiaryRowView {
  const [y, m, day] = r.course.date.split('-').map(Number);
  return { noteId: r.diary.noteId, y, m, d: day, wd: WD[new Date(y, m - 1, day).getDay()], place: r.course.title, pro: r.leaderName, diary: toDiary(r.diary) };
}

/** 내 스터디 일기 모아 보기 — 수업 날짜 최근 순, 끝까지 보려면 fetchNextPage. total 은 내가 쓴 일기 전체 수 */
export function useStudyDiaries() {
  return useInfiniteQuery({
    queryKey: queryKeys.studyDiaries,
    queryFn: ({ pageParam, signal }) => fetchStudyDiaries({ cursor: pageParam }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => ({ rows: data.pages.flatMap((p) => p.items).map(toDiaryRow), total: data.pages[0]?.totalCount ?? 0 }),
  });
}
