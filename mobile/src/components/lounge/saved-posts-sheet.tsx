import { router } from '@/lib/router';
import { joinDots } from '@/lib/join-dots';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiConfig } from '@/api/config';
import { apiErrorMessage } from '@/api/errors';
import { toCardPost } from '@/api/use-community';
import { useMyPosts as useServerMyPosts, useSavedPosts as useServerSavedPosts, useUnsaveSavedPost } from '@/api/use-my-activity';

import { Pressable } from '@/components/ui/pressable';
import { FramedImage } from '@/components/ui/photo-frame';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { type Abroad, LG_C, type Post } from '@/data/lounge';
import { toggleSave, useLounge } from '@/data/lounge-store';
import { sfx } from '@/lib/feedback';
import { whenLabel } from '@/lib/when';

import { LgIcon } from './icons';
import { PIC_BG } from './pics';

type Saved = Post | Abroad;

/** 기기 라운지 저장함에 모은 글 (최근에 저장한 게 위) — 없어진 글 · 글이 아닌 것은 빼요. 가짜 서버일 때 저장함이 이걸 그려요 */
export function useSavedPosts(): Saved[] {
  const saved = useLounge((s) => s.saved);
  const feed = useLounge((s) => s.feed);
  const byId = new Map(feed.map((p) => [p.id, p]));
  return Object.keys(saved)
    .filter((id) => saved[id])
    .reverse()
    .map((id) => byId.get(id))
    .filter((p): p is Saved => !!p && (p.k === 'post' || p.k === 'abroad'));
}

/** 저장함 화면 위 줄 제목 ('라운지 저장함 3개') — 실서버는 받으면 개수까지 (목록과 같은 쿼리라 한 번만 받아요) */
export const useSavedPostsTitle = apiConfig.useMock ? () => `라운지 저장함 ${useSavedPosts().length}개` : useServerSavedPostsTitle;

function useServerSavedPostsTitle() {
  const q = useServerSavedPosts(true);
  return q.data ? `라운지 저장함 ${q.data.totalCount}개` : '라운지 저장함';
}

/**
 * 라운지 저장함 목록 몸통: 글 아래 책갈피(저장)로 모은 글. 누르면 그 글 하나 보기(/post/[id]) — 지금 화면 위에 쌓여요.
 * 토스트 '라운지 저장함에 담았어요' [보러가기] 는 저장함 화면(/me/saved?box=posts)을 열어요 (lib/see) — 그 화면의 몸통이에요.
 * 실서버: 스크랩한 커뮤니티 글(GET /me/saved-posts)만 — 책갈피를 누르면 서버에서 빼요. 기기 예시 글(해외살이 · 예시 피드)의 저장은 기기에만 남아 여기 안 나와요.
 * 가짜 서버: 기기 라운지 저장(data/lounge-store)을 그대로 그려요.
 */
export const SavedPostsList = apiConfig.useMock ? DeviceSavedPostsList : ServerSavedPostsList;

function ServerSavedPostsList() {
  const q = useServerSavedPosts(true);
  const unsave = useUnsaveSavedPost();
  const list = useMemo(() => (q.data?.rows ?? []).map(toCardPost), [q.data]);
  const go = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const onUnsave = (id: string) => {
    sfx('tap');
    unsave.mutate(id, { onSuccess: () => showToast('저장을 취소했어요'), onError: (e) => showToast(apiErrorMessage(e)) });
  };
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!list.length) return <PText style={styles.empty}>{'라운지 글 아래 책갈피를 누르면 여기 모여요.'}</PText>;
  return (
    <>
      {list.map((p, i) => (
        <Row key={p.id} p={p} first={i === 0} onOpen={() => go(p.id)} onUnsave={() => onUnsave(p.id)} />
      ))}
    </>
  );
}

/** 저장함 한 줄: 작은 사진 · 글 첫 줄 · 이름 · 지점 · 올린 때 · 책갈피(저장 취소 — onUnsave 가 없으면 안 그려요: 내가 쓴 글) */
function Row({ p, first, onOpen, onUnsave }: { p: Saved; first: boolean; onOpen: () => void; onUnsave?: () => void }) {
  return (
    <View style={[styles.row, !first && styles.line]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${p.who}의 글 열기`} style={styles.main}>
        <Thumb p={p} />
        <View style={styles.tx}>
          <PText numberOfLines={1} style={styles.t}>
            {p.k === 'abroad' ? p.title : p.text || `${p.who}의 사진`}
          </PText>
          <PText numberOfLines={1} style={styles.sub}>
            {joinDots(p.who, p.br, whenLabel(p.time, p.at))}
          </PText>
        </View>
      </Pressable>
      {onUnsave ? (
        <Pressable onPress={onUnsave} accessibilityRole="button" accessibilityLabel="저장 취소" accessibilityState={{ selected: true }} hitSlop={6} style={styles.save}>
          <LgIcon name="save" size={21} fill={LG_C.y} />
        </Pressable>
      ) : null}
    </View>
  );
}

function DeviceSavedPostsList() {
  const list = useSavedPosts();
  const go = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  if (!list.length) return <PText style={styles.empty}>{'라운지 글 아래 책갈피를 누르면 여기 모여요.'}</PText>;
  return (
    <>
      {list.map((p, i) => (
        <Row key={p.id} p={p} first={i === 0} onOpen={() => go(p.id)} onUnsave={() => toggleSave(p.id)} />
      ))}
    </>
  );
}

/** 기기 라운지에 내가 올린 글 (최신이 위) — 가짜 서버일 때 내가 쓴 글이 이걸 그려요 */
function useDeviceMyPosts(): Post[] {
  const feed = useLounge((s) => s.feed);
  return feed.filter((p): p is Post => p.k === 'post' && !!p.mine);
}

/** 내가 쓴 글 화면 위 줄 제목 ('내가 쓴 글 3개') — 실서버는 받으면 개수까지 (목록과 같은 쿼리라 한 번만 받아요) */
export const useMyPostsTitle = apiConfig.useMock ? () => `내가 쓴 글 ${useDeviceMyPosts().length}개` : useServerMyPostsTitle;

function useServerMyPostsTitle() {
  const q = useServerMyPosts(true);
  return q.data ? `내가 쓴 글 ${q.data.totalCount}개` : '내가 쓴 글';
}

/**
 * 내가 쓴 글 목록 몸통 (마이 › 내 활동 '내가 쓴 글' → /me/saved?box=mine): 저장함과 같은 줄 모양, 책갈피만 없어요.
 * 누르면 그 글 하나 보기(/post/[id]) — 지금 화면 위에 쌓여요.
 * 실서버: GET /me/posts (최신순 · 관리자가 숨긴 내 글도 나와요 — 상세에서 숨김 사유를 봐요). 가짜 서버: 기기 라운지에 내가 올린 글.
 */
export const MyPostsList = apiConfig.useMock ? DeviceMyPostsList : ServerMyPostsList;

const MY_POSTS_EMPTY = '아직 쓴 글이 없어요.\n라운지에 첫 글을 올려 보세요.';

function ServerMyPostsList() {
  const q = useServerMyPosts(true);
  const list = useMemo(() => (q.data?.rows ?? []).map(toCardPost), [q.data]);
  const go = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!list.length) return <PText style={styles.empty}>{MY_POSTS_EMPTY}</PText>;
  return (
    <>
      {list.map((p, i) => (
        <Row key={p.id} p={p} first={i === 0} onOpen={() => go(p.id)} />
      ))}
    </>
  );
}

function DeviceMyPostsList() {
  const list = useDeviceMyPosts();
  const go = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  if (!list.length) return <PText style={styles.empty}>{MY_POSTS_EMPTY}</PText>;
  return (
    <>
      {list.map((p, i) => (
        <Row key={p.id} p={p} first={i === 0} onOpen={() => go(p.id)} />
      ))}
    </>
  );
}

/** 작은 사진 칸: 올린 사진 · 그림 글은 그 바탕색 · 해외살이 글은 나라 도장 */
function Thumb({ p }: { p: Saved }) {
  if (p.k === 'abroad') {
    return (
      <View style={[styles.thumb, { backgroundColor: LG_C.lsky }]}>
        <PText style={styles.cc}>{p.cc}</PText>
      </View>
    );
  }
  const img = p.imgs?.[0];
  return (
    <View style={[styles.thumb, { backgroundColor: img ? Colors.line : PIC_BG[p.pic ?? 'party'] }]}>
      {img ? <FramedImage uri={img} framing={p.frames?.[0]} /> : <LgIcon name="image" size={20} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 42, height: 42, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cc: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
  tx: { flex: 1, minWidth: 0, gap: 2 },
  t: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  sub: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  save: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
});
