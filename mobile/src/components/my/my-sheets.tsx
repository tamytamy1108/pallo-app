import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { joinDots } from '@/lib/join-dots';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { MemberFace } from '@/components/character/avatar';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { SPARK_EARN } from '@/data/my';
import { useRewardBook } from '@/api/use-rewards';
import { apiErrorMessage } from '@/api/errors';
import { useFollowList, useFollowMutation, type FollowRowView } from '@/api/use-follows';
import { meetLines, useMyMeets } from '@/api/use-my-activity';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { sfx } from '@/lib/feedback';
import { leaveSheet, stay, type Leave } from '@/lib/see';
import { useMe } from '@/state/me';

import { Lift } from './lift';

/** 시트 안 한 줄 설명 (프로토타입 #lgSheet .ds) */
function Ds({ children }: { children: string }) {
  return <PText style={styles.ds}>{children}</PText>;
}

/** 스파크 모으는 법 (프로토타입 earn 시트) */
export function SparkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // 시즌 아이템 = 보상 장부의 보상 (실서버 GET /me/rewards · 가짜 서버 data/rewards)
  const seasonRewards = useRewardBook().rules;
  return (
    <Sheet open={open} onClose={onClose} title="스파크 모으는 법" label="스파크">
      <Ds>스파크로 팔로로 · 배경 아이템을 살 수 있어요.</Ds>
      <View style={styles.stCard}>
        {SPARK_EARN.map(([l, v], i) => (
          <View key={l} style={[styles.stRow, i > 0 && styles.line]}>
            <PText style={styles.stB}>{l}</PText>
            <PText style={styles.stV}>{v}</PText>
          </View>
        ))}
      </View>
      <Ds>시즌 아이템은 스파크로 못 사요. 조건을 채우면 자동으로 들어와요.</Ds>
      <View style={styles.stCard}>
        {seasonRewards.map((r, i) => (
          <View key={r.id} style={[styles.stRow, i > 0 && styles.line]}>
            <PText style={styles.stB}>{r.window ? `${r.rule} (${r.window})` : r.rule}</PText>
            <PText style={styles.stV}>{r.name}</PText>
          </View>
        ))}
      </View>
      {/* 보상마다 받았는지 · 지금 진행은 마이 › 내 리워드 */}
      <Pressable
        onPress={() => {
          sfx('tap');
          runAfterSheetClose(() => router.push('/me/rewards'));
          onClose();
        }}
        accessibilityRole="button"
        accessibilityLabel="내 리워드 보기"
        hitSlop={10}
        style={({ pressed }) => [styles.more, pressed && styles.mitemOn]}>
        <PText style={styles.moreT}>내 리워드 보기 ›</PText>
      </Pressable>
    </Sheet>
  );
}

type MeetsKind = 'joined' | 'saved';

/** 내 모임 · 찜한 모임 목록 값: GET /me/meets?box= (api/use-my-activity) — 동아리 → 번개 → 이벤트 순 */
function useMeetsBox(kind: MeetsKind, enabled = true) {
  const q = useMyMeets(kind === 'joined' ? 'JOINED' : 'SAVED', enabled);
  return { q, items: q.view ? meetLines(q.view) : [] };
}

/** 위 줄 제목: 받으면 개수까지 ('찜한 모임 3개') — 시트 · 저장함 화면이 같이 써요 (같은 쿼리라 한 번만 받아요) */
export function useMeetsTitle(kind: MeetsKind, enabled = true) {
  const { q, items } = useMeetsBox(kind, enabled);
  const label = kind === 'saved' ? '찜한 모임' : '내 모임';
  return q.view ? `${label} ${items.length}개` : label;
}

/** 내 모임 · 찜한 모임 목록 몸통 (시트 · 저장함 화면이 같이 써요). 줄을 누르면 그 상세가 지금 화면 위에 쌓여요 */
export function MeetsList({ kind, leave = stay, enabled = true }: { kind: MeetsKind; leave?: Leave; enabled?: boolean }) {
  const { q, items } = useMeetsBox(kind, enabled);
  const open = (href: Href) => {
    sfx('tap');
    leave(() => router.push(href));
  };
  return (
    <>
      {kind === 'joined' && <Ds>가입한 동아리 · 참여한 번개 · 이벤트</Ds>}
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <PText style={styles.empty}>{kind === 'saved' ? '상세 화면의 하트를 누르면 여기 모여요.' : '아직 참여한 모임이 없어요.\n라운지에서 번개나 동아리를 찾아보세요!'}</PText>
      ) : (
        <View style={styles.mlist}>
          {items.map((it, i) => (
            <Pressable key={it.id} onPress={() => open(it.href)} accessibilityRole="button" accessibilityLabel={joinDots(`${it.tag} ${it.title}`, it.sub)} style={({ pressed }) => [styles.mitem, i > 0 && styles.line, pressed && styles.mitemOn]}>
              <View style={styles.mtx}>
                <PText style={styles.mtag}>{it.tag}</PText>
                <PText style={styles.mtitle} numberOfLines={1}>
                  {it.title}
                </PText>
                <PText style={styles.msub} numberOfLines={1}>
                  {it.sub}
                </PText>
              </View>
              <PText style={styles.mgo}>›</PText>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

/** 내 모임 · 찜한 모임 시트 (스토리 · 시트로 보고 싶을 때). 마이 · 토스트 [보러가기] 는 저장함 화면(/me/saved)을 열어요 */
export function MeetsSheet({ kind, onClose }: { kind: MeetsKind | null; onClose: () => void }) {
  // 닫히는 동안에도 열었던 목록을 그대로 그려요
  const [last, setLast] = useState<MeetsKind>(kind ?? 'saved');
  if (kind && kind !== last) setLast(kind);
  const k = kind ?? last;
  const title = useMeetsTitle(k, !!kind);
  return (
    <Sheet open={!!kind} onClose={onClose} title={title} label={k === 'saved' ? '찜한 모임' : '내 모임'}>
      <MeetsList kind={k} enabled={!!kind} leave={leaveSheet(onClose)} />
    </Sheet>
  );
}

/** 팔로우 목록 한 줄: 얼굴 · 이름 · 지점 · [팔로우] — 서버 목록 줄(api/use-follows). 버튼은 낙관적으로 바뀌고 실패하면 되돌아가요 */
export function FollowRow({ r, onOpen }: { r: FollowRowView; onOpen: (code: string) => void }) {
  const follow = useFollowMutation();
  return (
    <View style={styles.mrow}>
      <Pressable onPress={() => onOpen(r.code)} accessibilityRole="button" accessibilityLabel={`${r.name} 프로필`} style={styles.mrowL}>
        {/* 나는 기기에 있는 내 캐릭터 그대로 */}
        <MemberFace name={r.name} uri={r.uri} size={36} />
        <View style={styles.mi}>
          <View style={styles.mh}>
            <PText style={styles.mn} numberOfLines={1}>
              {r.name}
            </PText>
            {r.me && <PText style={styles.meTag}>나</PText>}
          </View>
          {r.branch ? (
            <PText style={styles.mb} numberOfLines={1}>
              {r.branch}
            </PText>
          ) : null}
        </View>
      </Pressable>
      {!r.me && (
        <Pressable
          onPress={() => {
            sfx(r.on ? 'tap' : 'pick');
            follow.mutate({ code: r.code, on: !r.on });
          }}
          accessibilityRole="button"
          accessibilityLabel={r.on ? `${r.name} 팔로잉 취소` : `${r.name} 팔로우`}>
          {({ pressed }) => (
            <Lift radius={18} x={3} y={3} pressed={pressed}>
              <View style={[styles.fbtn, r.on && styles.fbtnOn]}>
                <PText style={styles.fbtnT}>{r.on ? '팔로잉' : '팔로우'}</PText>
              </View>
            </Lift>
          )}
        </Pressable>
      )}
    </View>
  );
}

type FollowSheetProps = {
  /** 목록 주인 이름 (시트 제목) — null 이면 닫혀요 */
  name: string | null;
  /** 목록 주인 회원 code — 없으면 내 이름일 때 내 목록, 아니면 이름으로 (가짜 서버 · 예시 화면) */
  code?: string;
  /** 탭 옆 숫자 — 프로필 · 마이 응답의 follow 칸 (없으면 숫자 없이) */
  counts?: { following: number; followers: number };
  tab: 'fing' | 'fer';
  onTab: (t: 'fing' | 'fer') => void;
  onClose: () => void;
  /** 줄을 누르면 그 사람 프로필로 (회원 code) — 없으면 프로필 화면을 열어요 */
  onOpen?: (code: string) => void;
};

/**
 * 팔로워 · 팔로잉 목록 (프로토타입 pfList: 위 탭 두 개 · 멤버 줄) — GET /me/following · followers, /members/{code}/following · followers
 * (api/use-follows). 끝에 다음 쪽이 있으면 [더 보기]. 가짜 서버는 기기 안 팔로우 상태로 같은 모양을 줘요.
 */
export function FollowSheet({ name, code, counts, tab, onTab, onClose, onOpen }: FollowSheetProps) {
  const me = useMe();
  const who = name ?? me.name;
  const owner = code ?? (who === me.name ? null : who);
  const q = useFollowList(owner, tab === 'fing' ? 'following' : 'followers', !!name);
  const rows = q.data ?? [];
  const open = (c: string) => {
    onClose();
    if (onOpen) onOpen(c);
    else runAfterSheetClose(() => router.push(`/me/profile/${encodeURIComponent(c)}` as Href));
  };
  return (
    <Sheet open={!!name} onClose={onClose} title={who} tall label={`${who} ${tab === 'fing' ? '팔로잉' : '팔로워'}`}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(
          [
            ['fer', '팔로워', counts?.followers],
            ['fing', '팔로잉', counts?.following],
          ] as const
        ).map(([k, l, n]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => onTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
              <PText style={[styles.tabT, on && styles.tabTOn]}>
                {l}
                {n !== undefined ? <PText style={styles.tabN}>{` ${n}`}</PText> : null}
              </PText>
            </Pressable>
          );
        })}
      </View>
      {q.isPending ? (
        // 탭을 바꿔 처음 받는 동안 회색 줄 (빙글빙글로 시트가 줄었다 늘지 않게)
        <SkeletonGroup testID="skeleton-follow">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.mrow, i > 0 && styles.line]}>
              <Bone style={styles.skelFace} />
              <View style={styles.mi}>
                <Bone style={styles.skelName} />
                <Bone style={styles.skelBranch} />
              </View>
            </View>
          ))}
        </SkeletonGroup>
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : rows.length ? (
        <View>
          {rows.map((r, i) => (
            <View key={r.code} style={i > 0 && styles.line}>
              <FollowRow r={r} onOpen={open} />
            </View>
          ))}
          {q.hasNextPage ? (
            <Pressable onPress={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage} accessibilityRole="button" style={styles.more} hitSlop={8}>
              <PText style={styles.moreT}>{q.isFetchingNextPage ? '불러오는 중…' : '더 보기'}</PText>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <PText style={styles.empty}>{tab === 'fing' ? '아직 팔로우한 멤버가 없어요.' : '아직 팔로워가 없어요.'}</PText>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  ds: { fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
  mlist: { marginTop: 6 },
  mitem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  mitemOn: { opacity: 0.6 },
  mtx: { flex: 1, minWidth: 0 },
  mtag: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  mtitle: { marginTop: 1, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  msub: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  mgo: { fontFamily: Font.body900, fontSize: 20, lineHeight: 22, color: Colors.inkSub },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
  stCard: { paddingHorizontal: 14, paddingVertical: 2, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white },
  stRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 8, gap: 10 },
  stB: { flex: 1, fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21 },
  stV: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.purple },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  mrow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  // 회색 줄 — 얼굴 36 · 이름 · 지점 자리
  skelFace: { width: 36, height: 36, borderRadius: 18 },
  skelName: { width: '40%', height: 14 },
  skelBranch: { width: '25%', height: 11, marginTop: 6 },
  mrowL: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  mi: { flex: 1, minWidth: 0 },
  mh: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mn: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  meTag: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  mb: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  fbtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  fbtnOn: { backgroundColor: Colors.white },
  fbtnT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  tabs: { flexDirection: 'row', gap: 18, borderBottomWidth: 1.5, borderColor: Colors.line },
  tab: { paddingTop: 6, paddingBottom: 10, marginBottom: -1.5, borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: Colors.ink },
  tabT: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20, color: Colors.inkSub },
  tabTOn: { color: Colors.ink },
  tabN: { fontFamily: Font.body800, fontSize: 12, color: Colors.inkSub },
  more: { alignSelf: 'center', paddingVertical: 12 },
  moreT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple },
});
