import { Image } from 'expo-image';
import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import { CLUB_BOARD_MAX_PHOTOS, useAddClubPostComment, useClubBoard, useClubPostComments, useCreateClubPost, useDeleteClubPost, useDeleteClubPostComment, useEditClubPost, useLikeClubPost, usePinClubPost, type ServerBoardPost } from '@/api/use-club-detail';
import { PosterPicker } from '@/components/event/form-parts';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { meetRoleKind, RoleTag } from '@/components/common/role-tag';
import { StyleSheet, View } from 'react-native';

import { ChipScroll } from '@/components/ui/chip-scroll';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { ProfileTap } from '@/components/common/profile-tap';
import { CommentsSheet, type Comment } from '@/components/common/comments-sheet';
import { FieldLabel, keepAll, SheetButton, SheetButtons, SheetDesc, SheetPills } from '@/components/common/sheet-parts';
import { TextField } from '@/components/ui/field';
import { useEdited, useLeaveGuard } from '@/components/ui/leave-guard';
import { Sheet } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { JumpField, useFieldJump } from '@/components/ui/field-jump';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { C, hashId, type Club } from '@/data/meet';
import { sfx } from '@/lib/feedback';
import { HeartPop } from '@/components/ui/heart-pop';

import { Icon } from '../icons';
import { CrownFace } from '../member-face';
import { setBoard, toggleIn, useMeetStore, type BoardPost } from '../meet-store';
import { seeSparks } from '@/lib/see';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';
import { giveTalkSpark } from '@/lib/talk-spark';
import { clubContent, clubHost } from '../model';
import { chipStyles, Peek } from './club-parts';

const KIND = { note: '공지', rev: '모임 후기', hi: '가입 인사' } as const;
type Filter = 'all' | BoardPost['k'];
const FILTERS: [Filter, string][] = [
  ['all', '전체'],
  ['note', '공지'],
  ['rev', '모임 후기'],
  ['hi', '가입 인사'],
];

/** 동아리 게시판 처음 글 (필독 공지 2개 + 예시 글, 프로토타입 lgClubBoard) */
function seedBoard(c: Club): BoardPost[] {
  const { posts, name } = clubContent(c);
  const h = hashId(c.id);
  return [
    { id: c.id + 'n1', k: 'note', w: name('H'), pin: true, ti: `${c.name} 처음 오셨나요? 모임 안내`, bd: `${c.when ? `${c.when}에 모여요. ` : ''}첫날은 자기소개만 해도 충분해요.`, t: '11월 1일', lk: 0, cm: [] },
    { id: c.id + 'n2', k: 'note', w: name('H'), pin: true, ti: '가입 인사 양식', bd: '이름(닉네임) · 공부하는 언어 · 요즘 말해 보고 싶은 주제 한 가지', t: '11월 1일', lk: 0, cm: [] },
    ...posts.map(([k, w, ti, bd, t, lk, cm], i): BoardPost => ({ id: c.id + 'b' + i, k, w: name(w), ti, bd, t, lk: lk + (h % 4), cm: cm.map(([cw, ct]): [string, string] => [name(cw), ct]) })),
  ];
}

export function useBoard(c: Club, inC: boolean, myName: string) {
  const saved = useMeetStore((s) => s.board[c.id]);
  const greet = useMeetStore((s) => s.greet[c.id]);
  let L = saved ?? seedBoard(c);
  // 가입 인사를 남기면 게시판 '가입 인사'에도 올라가요
  if (inC && greet && !L.some((x) => x.id === c.id + 'hi')) L = [...L.slice(0, 2), { id: c.id + 'hi', k: 'hi', w: myName, mine: true, ti: '안녕하세요!', bd: greet, t: '방금', lk: 0, cm: [] }, ...L.slice(2)];
  return L;
}

/** 필독 글은 맨 위에 (필독끼리는 순서 그대로) */
const pinsFirst = (L: BoardPost[]) => [...L.filter((x) => x.pin), ...L.filter((x) => !x.pin)];

/**
 * 게시판 탭 (전체 · 공지 · 모임 후기 · 가입 인사). inC = 잠금 없이 보기(멤버 · 호스트, model clubOpen). 가입 안 한 사람만 글 2개 흐리게 + '글 n개 더'.
 * 글쓰기는 칩 줄 오른쪽 끝. 필독 글은 한 줄로 맨 위에 있고, 누르면 글 전체가 열려요.
 * isHost: 호스트만 필독을 정해요 — 글쓰기에서 '필독으로 올리기', 글 아래 '필독으로', 필독 글 안 '필독 풀기'.
 * server(서버 동아리): 글(사진 포함) · 좋아요 · 댓글(지우기 포함) · 필독 · 지우기를 서버로 (api/use-club-detail). 가입 인사는 서버 '가입 인사'(GREETING) 글이에요
 * (가입 신청 때 남긴 인사는 방장이 승인하면 서버가 올려요). 첫 글 · 첫 인사 스파크는 서버가 주고 글쓰기 응답으로 알려 줘요.
 * 글 사진은 서버 동아리만 붙여요 — 올린 사진은 사진첩에도 모여요. 고치기는 서버 동아리의 내 글만(쓴 사람만 — 방장도 남의 글은 지우기 · 필독만).
 */
export function ClubBoard({ c, inC, myName, isHost = false, server = false }: { c: Club; inC: boolean; myName: string; isHost?: boolean; server?: boolean }) {
  const [f, setF] = useState<Filter>('all');
  const [write, setWrite] = useState(false);
  const [cm, setCm] = useState<string | null>(null);
  // 열어 본 필독 글
  const [readId, setReadId] = useState<string | null>(null);
  const liked = useMeetStore((s) => s.bliked);
  const deviceAll = useBoard(c, inC, myName);
  const srv = useClubBoard(c.id, server);
  const createPost = useCreateClubPost(c.id);
  const pinPost = usePinClubPost(c.id);
  const likePost = useLikeClubPost(c.id);
  const deletePost = useDeleteClubPost(c.id);
  const addComment = useAddClubPostComment(c.id);
  const delComment = useDeleteClubPostComment(c.id);
  const editPost = useEditClubPost(c.id);
  // 고치는 글 (시트가 내려가는 동안에도 내용이 남게 글은 남겨 두고 열림만 끄요)
  const [editQ, setEditQ] = useState<ServerBoardPost | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  // 크게 보는 글 사진 (글 · 몇 번째)
  const [shot, setShot] = useState<{ photos: string[]; at: number } | null>(null);
  // 지울지 묻는 글 (서버 글은 지우면 되돌릴 수 없어서 한 번 물어요 · 기기 글은 토스트 [되돌리기])
  const [askDel, setAskDel] = useState<ServerBoardPost | null>(null);
  const all: BoardPost[] = server ? srv.posts : deviceAll;
  const sp = (q: BoardPost) => q as ServerBoardPost;
  const isLiked = (q: BoardPost) => (server ? sp(q).liked : !!liked[q.id]);
  const onErr = (e: unknown) => showToast(apiErrorMessage(e));
  const L = all.filter((q) => f === 'all' || q.k === f);
  const host = clubHost(c);
  const roleOf = (q: BoardPost) => (server ? (sp(q).host ? '호스트' : '') : q.w === host ? '호스트' : '');

  const setPin = (q: BoardPost, pin: boolean) => {
    const done = () => {
      sfx('toggle');
      showToast(pin ? '필독으로 올렸어요 · 게시판 맨 위에 보여요' : '필독을 풀었어요');
    };
    if (server) return pinPost.mutate({ postId: sp(q).postId, pinned: pin }, { onSuccess: done, onError: onErr });
    setBoard(c.id, pinsFirst(all.map((x) => (x.id === q.id ? { ...x, pin } : x))));
    done();
  };

  const post = (q: BoardPost, i: number) => {
    if (q.pin)
      return (
        <Pressable
          key={q.id}
          disabled={!inC}
          onPress={() => setReadId(q.id)}
          accessibilityRole="button"
          accessibilityLabel={`필독 ${q.ti} 열기`}
          style={({ pressed }) => [styles.bp, styles.pin, i > 0 && styles.line, pressed && { opacity: 0.7 }]}>
          <PText style={styles.pinT}>
            <PText style={styles.pk}>필독 </PText>
            {q.ti}
          </PText>
        </Pressable>
      );
    const on = isLiked(q);
    const role = roleOf(q);
    const kind = meetRoleKind(role);
    return (
      <View key={q.id} style={[styles.bp, i > 0 && styles.line]}>
        <View style={styles.hd}>
          <ProfileTap name={q.w} code={server ? sp(q).code : undefined}>
            <CrownFace name={q.w} uri={server ? sp(q).face : undefined} size={26} me={q.w === myName} role={role} />
          </ProfileTap>
          <PText style={styles.hdB}>{q.w}</PText>
          {kind ? <RoleTag kind={kind} /> : null}
          <View style={{ flex: 1 }} />
          <PText style={styles.hdS}>
            {q.t} · {KIND[q.k]}
          </PText>
        </View>
        <PText style={styles.ti}>{q.ti}</PText>
        <PText style={[styles.bd, keepAll]}>{q.bd}</PText>
        {server && sp(q).photos.length ? <PostPhotos photos={sp(q).photos} title={q.ti} onOpen={(at) => setShot({ photos: sp(q).photos, at })} /> : null}
        <View style={styles.ft}>
          <Pressable
            disabled={!inC}
            onPress={() => {
              sfx('tap');
              if (server) likePost.mutate({ postId: sp(q).postId, on: !on }, { onError: onErr });
              else toggleIn('bliked', q.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={styles.ftB}
            hitSlop={6}>
            <HeartPop on={on}><Icon name="heart" size={17} color={Colors.inkSub} fill={on ? C.pk : 'none'} /></HeartPop>
            <PText style={styles.ftT}>{q.lk + (on ? 1 : 0) || '좋아요'}</PText>
          </Pressable>
          <Pressable disabled={!inC} onPress={() => setCm(q.id)} accessibilityRole="button" style={styles.ftB} hitSlop={6}>
            <Icon name="cmt" size={17} color={Colors.inkSub} />
            <PText style={styles.ftT}>{(server ? sp(q).comments : q.cm.length) || '댓글'}</PText>
          </Pressable>
          {isHost || q.mine ? <View style={{ flex: 1 }} /> : null}
          {isHost ? (
            <Pressable onPress={() => setPin(q, true)} accessibilityRole="button" accessibilityLabel={`${q.ti} 필독으로 올리기`} hitSlop={6}>
              <PText style={styles.ftT}>필독으로</PText>
            </Pressable>
          ) : null}
          {q.mine ? (
            <>
              {server && sp(q).canEdit ? (
                <Pressable
                  onPress={() => {
                    setEditQ(sp(q));
                    setEditOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${q.ti} 수정`}
                  hitSlop={6}>
                  <PText style={styles.ftT}>수정</PText>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => {
                  if (server) return setAskDel(sp(q));
                  const i0 = all.findIndex((x) => x.id === q.id);
                  setBoard(c.id, all.filter((x) => x.id !== q.id));
                  showToast('글을 지웠어요', { label: '되돌리기', onPress: () => setBoard(c.id, [...all.slice(0, i0), q, ...all.slice(i0)]) });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${q.ti} 삭제`}
                hitSlop={6}>
                <PText style={styles.ftT}>삭제</PText>
              </Pressable>
            </>
          ) : null}
        </View>
      </View>
    );
  };

  // 가입 전: 필독 아닌 글 2개만 흐리게 · 나머지(필독 포함) 수. 가려진 글이 없으면 숫자 없는 제목 ('글 0개 더' 가 뜨지 않게)
  // 서버 동아리는 가입 전엔 미리보기 글만 오므로 전체 글 수는 상세의 boardPostCount(c.boardPosts)로 세요
  const peekPosts = inC ? [] : L.filter((q) => !q.pin).slice(0, 2);
  const total = server && c.boardPosts != null ? c.boardPosts : L.length;
  const hidden = Math.max(0, total - peekPosts.length);
  const cq = all.find((q) => q.id === cm);
  const rq = all.find((q) => q.id === readId && q.pin);
  const srvComments = useClubPostComments(c.id, server && cq ? sp(cq).postId : null);
  const comments: Comment[] = server ? srvComments.comments : cq ? cq.cm.map(([w, t], i) => ({ id: cq.id + i, author: w, text: t, time: cq.t, mine: w === myName })) : [];

  return (
    <View>
      {/* 칩 줄 한 줄 · 오른쪽 끝에 글쓰기 고정 (좁은 화면이면 칩 줄만 옆으로 넘겨요 — 다음 줄로 내려가지 않게) */}
      <View style={[chipStyles.row, styles.bar]}>
        <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips} accessibilityLabel="게시판 글 종류">
          {FILTERS.map(([k, l]) => (
            <Pressable key={k} onPress={() => setF(k)} accessibilityRole="button" accessibilityState={{ selected: f === k }} style={[chipStyles.b, styles.chip, f === k && chipStyles.on]}>
              <PText style={[chipStyles.t, f === k && chipStyles.tOn]}>{l}</PText>
            </Pressable>
          ))}
        </ChipScroll>
        {inC ? (
          <Pressable onPress={() => setWrite(true)} accessibilityRole="button" accessibilityLabel="게시판 글쓰기" style={styles.write}>
            <Icon name="plus" size={15} strokeWidth={2.8} />
            <PText style={styles.writeT}>글쓰기</PText>
          </Pressable>
        ) : null}
      </View>
      {inC ? (
        <>
          <View style={{ marginTop: 6 }}>{server && srv.isPending ? <LoadingState /> : server && srv.isError ? <ErrorState onRetry={srv.refetch} /> : L.length ? L.map(post) : <PText style={styles.empty}>아직 글이 없어요.</PText>}</View>
        </>
      ) : (
        <Peek icon="shield" title={hidden > 0 ? `글 ${hidden}개 더 있어요` : '멤버끼리 쓰는 게시판이에요'} desc="가입하면 공지 · 모임 후기 · 가입 인사를 모두 보고, 좋아요 · 댓글도 남길 수 있어요.">
          {peekPosts.length ? <View>{peekPosts.map(post)}</View> : null}
        </Peek>
      )}
      <BoardWrite
        open={write}
        onClose={() => setWrite(false)}
        c={c}
        host={server ? isHost : host === myName}
        canPin={isHost}
        photos={server}
        busy={createPost.isPending}
        onPost={(k, ti, bd, pin, photos) => {
          if (server) {
            createPost.mutate(
              { k, title: ti, content: bd, pinned: pin, photos },
              {
                onSuccess: (row) => {
                  setWrite(false);
                  setF('all');
                  // 이달의 소통 스파크는 서버가 커밋 뒤 주고 알림(푸시 SPARK)으로 알려요 — 여기선 글만 알려요
                  showToast(pin ? '필독으로 올렸어요 · 게시판 맨 위에 보여요' : '게시판에 올렸어요');
                },
                onError: onErr,
              },
            );
            return;
          }
          const pins = all.filter((x) => x.pin).length;
          setBoard(c.id, [...all.slice(0, pins), { id: c.id + 'u' + Date.now(), k, w: myName, mine: true, pin: pin || undefined, ti, bd, t: '방금', lk: 0, cm: [] }, ...all.slice(pins)]);
          setWrite(false);
          setF('all');
          const got = sparkMonthTalk();
          showToast(pin ? '필독으로 올렸어요' + (sparkNote(got) || ' · 게시판 맨 위에 보여요') : '게시판에 올렸어요' + sparkNote(got), seeSparks(got));
        }}
      />
      {editQ ? (
        <BoardWrite
          key={'edit-' + editQ.id}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          c={c}
          host={isHost}
          canPin={false}
          photos
          busy={editPost.isPending}
          initial={{ k: editQ.k, ti: editQ.ti, bd: editQ.bd, photos: editQ.photos }}
          onPost={(k, ti, bd, _pin, photos) =>
            editPost.mutate(
              { postId: editQ.postId, k, title: ti, content: bd, photos },
              {
                onSuccess: () => {
                  setEditOpen(false);
                  showToast('글을 수정했어요');
                },
                onError: onErr,
              },
            )
          }
        />
      ) : null}
      <PinnedPostSheet
        q={rq ?? null}
        role={rq ? roleOf(rq) : ''}
        me={rq?.w === myName}
        onClose={() => setReadId(null)}
        onUnpin={
          isHost && rq
            ? () => {
                setReadId(null);
                setPin(rq, false);
              }
            : undefined
        }
      />
      <CommentsSheet
        open={!!cq}
        onClose={() => setCm(null)}
        title="게시판 댓글"
        comments={comments}
        loading={server && srvComments.isPending}
        onRetry={server && srvComments.isError ? srvComments.refetch : undefined}
        onSend={(t) => {
          if (!cq) return;
          if (server) return addComment.mutate({ postId: sp(cq).postId, content: t }, { onError: onErr });
          setBoard(
            c.id,
            all.map((x) => (x.id === cq.id ? { ...x, cm: [...x.cm, [myName, t]] } : x)),
          );
          giveTalkSpark();
        }}
        onDelete={server && cq ? (commentId) => delComment.mutate({ postId: sp(cq).postId, commentId }, { onError: onErr }) : undefined}
      />
      <PhotoViewer
        count={shot?.photos.length ?? 0}
        start={shot ? shot.at : null}
        onClose={() => setShot(null)}
        renderPhoto={(j, box) => {
          const size = Math.max(0, Math.min(box.width, box.height));
          return shot ? <Image source={{ uri: shot.photos[j] }} style={[styles.big, { width: size, height: size }]} contentFit="contain" cachePolicy="memory-disk" transition={120} /> : null;
        }}
      />
      <ConfirmDialog
        variant="card"
        destructive
        open={!!askDel}
        title="글을 지울까요?"
        message="지우면 사진 · 댓글도 함께 사라지고 되돌릴 수 없어요"
        confirmLabel="지우기"
        cancelLabel="그냥 둘게요"
        onConfirm={() => {
          const q = askDel;
          setAskDel(null);
          if (q) deletePost.mutate(q.postId, { onSuccess: () => showToast('글을 지웠어요'), onError: onErr });
        }}
        onCancel={() => setAskDel(null)}
      />
    </View>
  );
}

/** 필독 글 전체 보기 (필독 줄을 누르면). 호스트는 여기서 필독을 풀어요 */
function PinnedPostSheet({ q, role, me, onClose, onUnpin }: { q: BoardPost | null; role: string; me: boolean; onClose: () => void; onUnpin?: () => void }) {
  // 시트가 내려가는 동안에도 내용이 남게
  const [shown, setShown] = useState<BoardPost | null>(q);
  if (q && q !== shown) setShown(q);
  const kind = meetRoleKind(role);
  return (
    <Sheet
      open={!!q}
      onClose={onClose}
      onClosed={() => setShown(null)}
      label="필독 글"
      footer={
        onUnpin ? (
          <SheetButtons>
            <SheetButton label="필독 풀기" tone="white" style={{ flex: 1 }} onPress={onUnpin} />
            <SheetButton label="닫기" style={{ flex: 1 }} onPress={onClose} />
          </SheetButtons>
        ) : (
          <SheetButton label="닫기" tone="white" size="foot" onPress={onClose} />
        )
      }>
      {shown ? (
        <View>
          <PText style={styles.pk}>필독 · {KIND[shown.k]}</PText>
          <PText style={[styles.ti, keepAll]}>{shown.ti}</PText>
          <View style={[styles.hd, { marginTop: 10 }]}>
            <ProfileTap name={shown.w} code={'code' in shown ? (shown as ServerBoardPost).code : undefined}>
              <CrownFace name={shown.w} uri={'face' in shown ? (shown as ServerBoardPost).face : undefined} size={26} me={me} role={role} />
            </ProfileTap>
            <PText style={styles.hdB}>{shown.w}</PText>
            {kind ? <RoleTag kind={kind} /> : null}
            <View style={{ flex: 1 }} />
            <PText style={styles.hdS}>{shown.t}</PText>
          </View>
          <PText style={[styles.bd, styles.readBd, keepAll]}>{shown.bd}</PText>
        </View>
      ) : null}
    </Sheet>
  );
}

/** 글 사진 줄 (앞 3장 · 더 있으면 마지막 칸에 +n) — 누르면 크게 */
function PostPhotos({ photos, title, onOpen }: { photos: string[]; title: string; onOpen: (at: number) => void }) {
  const shown = photos.slice(0, 3);
  const more = photos.length - shown.length;
  return (
    <View style={styles.pics}>
      {shown.map((u, i) => (
        <Pressable key={u + i} onPress={() => onOpen(i)} accessibilityRole="button" accessibilityLabel={`${title} 사진 ${i + 1}번째 크게 보기`} style={styles.pic}>
          <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} />
          {more > 0 && i === shown.length - 1 ? (
            <View style={styles.picMore}>
              <PText style={styles.picMoreT}>+{more}</PText>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/** 고치는 글의 처음 값 (글 고치기) */
type WriteInitial = { k: BoardPost['k']; ti: string; bd: string; photos: string[] };

/**
 * 게시판 글쓰기 (호스트는 공지 · 필독도). photos: 사진을 붙일 수 있어요 (서버 동아리) · busy: 올리는 중.
 * initial 이 있으면 글 고치기 — 그 값으로 칸을 채우고, 필독은 여기서 바꾸지 않아요(글 아래 '필독으로' · 필독 글 안 '필독 풀기').
 */
function BoardWrite({ open, onClose, c, host, canPin, photos: withPhotos = false, busy = false, initial, onPost }: { open: boolean; onClose: () => void; c: Club; host: boolean; canPin: boolean; photos?: boolean; busy?: boolean; initial?: WriteInitial; onPost: (k: BoardPost['k'], ti: string, bd: string, pin: boolean, photos: string[]) => void }) {
  const kinds: string[] = [...(host ? ['공지'] : []), '모임 후기', '가입 인사'];
  const [k, setK] = useState<string>(initial ? KIND[initial.k] : '모임 후기');
  // 빠진 칸이 있으면 그 칸으로 데려가요
  const jump = useFieldJump();
  const [ti, setTi] = useState(initial?.ti ?? '');
  const [bd, setBd] = useState(initial?.bd ?? '');
  const [pin, setPin] = useState<string>(PIN_NO);
  const [pics, setPics] = useState<string[]>(initial?.photos ?? []);
  // 적거나 바꾼 게 있으면 닫기 전에 한 번 물어요 (바깥 누르기 · 끌어내리기 · 안드로이드 뒤로 — ui/leave-guard). 열 때 값이 처음 값
  const guard = useLeaveGuard(useEdited([k, ti, bd, pin, pics], open));
  return (
    <>
    <Sheet
      open={open}
      onClose={onClose}
      beforeClose={() => guard.hold(onClose)}
      title={initial ? '글 수정' : '게시판 글쓰기'}
      onClosed={() => {
        // 고치기는 열 때마다 새로 그려져요(key) — 닫힌 뒤 비우지 않아요
        if (initial) return;
        setTi('');
        setBd('');
        setPin(PIN_NO);
        setPics([]);
      }}
      footer={
        <SheetButton
          label={busy ? (initial ? '저장하는 중…' : '올리는 중…') : initial ? '수정 내용 저장' : '올리기'}
          size="foot"
          disabled={busy}
          onPress={() => {
            if (!ti.trim()) return jump.to('title', '제목을 적어 주세요');
            if (!bd.trim()) return jump.to('body', '내용을 적어 주세요');
            onPost(k === '공지' ? 'note' : k === '가입 인사' ? 'hi' : 'rev', ti.trim(), bd.trim(), canPin && pin === PIN_YES, withPhotos ? pics : []);
          }}
        />
      }>
      <SheetDesc>{c.name} 멤버에게만 보여요.</SheetDesc>
      <View style={{ gap: 6 }}>
        <FieldLabel>어떤 글인가요?</FieldLabel>
        <SheetPills options={kinds} value={k} onChange={setK} />
      </View>
      {canPin ? (
        <View style={{ gap: 6 }}>
          <FieldLabel>필독으로 올릴까요? · 게시판 맨 위에 고정돼요</FieldLabel>
          <SheetPills options={[PIN_NO, PIN_YES]} value={pin} onChange={setPin} />
        </View>
      ) : null}
      <JumpField name="title" jump={jump}>
        <TextField label="제목" value={ti} onChangeText={setTi} maxLength={BOARD_TITLE_MAX} placeholder="예) 토요일 러닝 후기" />
      </JumpField>
      <JumpField name="body" jump={jump}>
        <GrowInput value={bd} onChangeText={setBd} multiline maxLength={BOARD_BODY_MAX} placeholder="예) 오늘은 5km를 뛰고 카페에서 영어로 20분 이야기했어요!" placeholderTextColor="#8C8597" style={styles.ta} accessibilityLabel="글 내용" />
      </JumpField>
      {withPhotos ? (
        <View style={{ gap: 6 }}>
          <FieldLabel>사진 (선택) · 사진첩에도 모여요</FieldLabel>
          <PosterPicker photo uris={pics} onChange={setPics} emptyLabel="사진 넣기" max={CLUB_BOARD_MAX_PHOTOS} />
        </View>
      ) : null}
    </Sheet>
    {guard.dialog}
    </>
  );
}

const PIN_NO = '일반 글';
const PIN_YES = '필독으로 올리기';
/** 게시판 글 제목 · 본문 최대 글자 (서버 ClubBoardPostV2Request 50 · 2000) — 넘기면 사진을 다 올린 뒤 400 으로 막혀요 */
const BOARD_TITLE_MAX = 50;
const BOARD_BODY_MAX = 2000;

const styles = StyleSheet.create({
  bar: { alignItems: 'center' },
  chipScroll: { flex: 1, minWidth: 0, flexGrow: 1 },
  chips: { flexDirection: 'row', gap: 6 },
  // 게시판 칩은 글쓰기와 한 줄에 들어가게 조금 좁게 (390pt 폭에서 네 칩 + 글쓰기가 넘기지 않고 다 보여요)
  chip: { paddingHorizontal: 10 },
  readBd: { marginTop: 12, fontSize: 14, lineHeight: 22 },
  bp: { paddingVertical: 12 },
  line: { borderTopWidth: 1, borderColor: Colors.line },
  pin: { paddingVertical: 10 },
  pinT: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  pk: { fontFamily: Font.body900, fontSize: 14, color: Colors.purple },
  hd: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 26 },
  hdB: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  hdS: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  ti: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, marginTop: 8 },
  bd: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 20.9, marginTop: 3 },
  ft: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  ftB: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  ftT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub },
  // 칩과 같은 높이 · 이벤트 탭 제안 버튼처럼 노랑 + 잉크 테두리
  write: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 32, paddingHorizontal: 11, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  writeT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  pics: { flexDirection: 'row', gap: 6, marginTop: 10 },
  pic: { width: 88, height: 88, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.ink, overflow: 'hidden', backgroundColor: Colors.line },
  picMore: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  picMoreT: { fontFamily: Font.body900, fontSize: 18, lineHeight: 24, color: Colors.white },
  big: { borderRadius: 18 },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, fontFamily: Font.body700, fontSize: 14, color: Colors.inkSub },
  ta: { minHeight: 110, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontFamily: Font.body600, fontSize: 14, lineHeight: 22.4, color: Colors.ink, textAlignVertical: 'top' },
});
