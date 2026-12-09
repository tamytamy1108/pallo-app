import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { openProfileFromSheet, ProfileTap, type ProfileWho } from '@/components/common/profile-tap';
import { whoOf } from '@/components/common/comment-who';
import { LgIcon } from '@/components/common/icons';
import { MemberFace } from '@/components/common/member-face';
import { keepAll, SheetButton, SheetDesc } from '@/components/common/sheet-parts';
import { guardMember } from '@/components/common/trial-guide';
import { TextField } from '@/components/ui/field';
import { Sheet, SheetBottom } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { useMe } from '@/state/me';
import { HeartPop } from '@/components/ui/heart-pop';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-view';

export type Comment = {
  id: string;
  author: string;
  /** 쓴 사람 회원 code (서버 댓글) — 얼굴을 누르면 이 code 로 프로필을 열어요. 실서버 프로필은 code 로만 찾아서 이름으로 열면 못 불러와요 (없으면 이름 · 가짜 서버) */
  authorCode?: string;
  /** 쓴 사람 얼굴 — 서버 합성 아바타 이미지 주소 (없으면 이름으로 지은 모습) */
  avatar?: string | null;
  text: string;
  /** '3시간' · '방금' 처럼 보이는 글 */
  time: string;
  /** 내 댓글인지 — 수정 · 삭제가 보여요. 서버 댓글은 서버 판정(isMine) 그대로 (닉네임은 겹칠 수 있어서 이름으로 가르지 않아요) */
  mine?: boolean;
  /** 글쓴이가 단 댓글인지 ('· 작성자') — 서버가 주면 그 값, 없으면(기기 예시 댓글) 이름으로 */
  isAuthor?: boolean;
  /** 다른 사람이 누른 좋아요 수 (내 좋아요는 liked 로 더해요) */
  likes?: number;
  /** 내가 좋아요를 눌렀는지 */
  liked?: boolean;
  /** 답글 (한 단계만) */
  replies?: Comment[];
};

export type CommentsSheetProps = {
  open: boolean;
  onClose: () => void;
  comments: Comment[];
  /** 새 댓글을 보냈을 때 (답글 · 수정은 onChange 로 와요) */
  onSend?: (text: string) => void;
  /** 가운데 제목 (기본 '댓글') */
  title?: string;
  /** 글 쓴 사람 — 그 사람 댓글 시간 옆에 '· 작성자' */
  author?: string;
  /** 입력칸 안내 (기본 '대화에 참여하세요…') */
  placeholder?: string;
  /** 목록 맨 위에 붙는 것 (예: 표현 챌린지 머리) */
  head?: ReactNode;
  /**
   * 목록을 부모가 들고 있을 때: 보내기 · 답글 · 수정 · 삭제(되돌리기) · 좋아요가 끝난 전체 목록을 넘겨줘요.
   * 안 넘기면 시트가 열릴 때마다 comments 로 시작해서 시트 안에서만 바뀌어요.
   */
  onChange?: (next: Comment[]) => void;
  /**
   * 스토리 댓글: 공개 댓글이에요. 입력칸 안내가 '○○에게 댓글 달기' (내 스토리면 '내 스토리에 댓글 달기')로 바뀌어요.
   * 올린 사람에게만 보이는 '답장 보내기'는 StoryReplySheet 를 따로 써요.
   */
  story?: { who: string; mine?: boolean };
  /** 비었을 때 두 줄 (기본 '아직 댓글이 없어요' · '첫 댓글을 남겨 보세요.') — 후기 창 등 */
  empty?: [string, string];
  /**
   * 서버 댓글일 때: 창은 그대로 먼저 바꿔 보이고, 이 콜백으로 서버에 알려요 (라운지 커뮤니티 — api/use-community).
   * onDelete 를 주면 지운 뒤 '되돌리기'는 없어요 (서버에서 이미 지워져서).
   */
  onLike?: (id: string) => void;
  onReply?: (parentId: string, text: string) => void;
  onEdit?: (id: string, text: string) => void;
  onDelete?: (id: string) => void;
  /** 서버 댓글을 처음 받는 중 — 빈 안내('아직 댓글이 없어요') 대신 댓글 모양 회색 칸 3줄 */
  loading?: boolean;
  /** 서버 댓글을 못 받았을 때 — 빈 안내 대신 '불러오지 못했어요' + 다시 시도 */
  onRetry?: () => void;
};

type Mode = { t: 'reply' | 'edit'; id: string } | null;

let seq = 0;
const newId = () => `c-new-${Date.now()}-${++seq}`;

/**
 * 댓글 창 — 라운지 글 · 스토리 · 동아리 게시판 · 챌린지 인증 모든 댓글을 이걸로 통일 (프로토타입 lgCS · lgCSRow · lgCSRender).
 * 화면 84% 큰 시트 · 가운데 '댓글' · 프로필 · 이름 · 시간 · 작성자 · [답글 달기] · '답글 N개 더 보기' · 오른쪽 하트 + 수 ·
 * 내 댓글 수정 · 삭제(되돌리기) · 아래 고정 입력칸. 비회원은 답글 · 보내기에서 체험 안내 시트가 떠요 (좋아요는 그대로).
 * 담당: 공통 부품. props 는 바꾸지 않아요(늘리기만).
 */
export function CommentsSheet({ open, onClose, comments, onSend, title = '댓글', author, placeholder, head, onChange, story, empty = ['아직 댓글이 없어요', '첫 댓글을 남겨 보세요.'], onLike, onReply, onEdit, onDelete, loading = false, onRetry }: CommentsSheetProps) {
  const me = useMe();
  const [own, setOwn] = useState<Comment[]>(comments);
  const [wasOpen, setWasOpen] = useState(open);
  const [mode, setMode] = useState<Mode>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const listRef = useRef<ScrollViewInstance>(null);
  const scrollEnd = useRef(false);
  // 답글 · 수정할 댓글이 키보드 · 쓰기 칸에 가리지 않게 그 댓글로 올려요 (2026-12-02)
  const rowY = useRef<Record<string, { y: number; h: number }>>({});
  const showRow = (id: string, wait = 350) =>
    setTimeout(() => {
      const r = rowY.current[id];
      if (r) listRef.current?.scrollTo({ y: Math.max(0, r.y - 24), animated: true });
    }, wait);

  // 시트가 새로 열릴 때마다 부모 목록으로 다시 시작 (부모가 들고 있지 않을 때)
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOwn(comments);
      setMode(null);
      setText('');
    }
  }
  const list = onChange ? comments : own;
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  }, [list]);

  const commit = (next: Comment[]) => {
    latest.current = next;
    if (onChange) onChange(next);
    else setOwn(next);
  };

  // 내 것 · 작성자는 댓글이 가진 값으로 (닉네임은 겹칠 수 있어서 이름이 같다고 내 댓글로 치지 않아요)
  const isMine = (c: Comment) => !!c.mine;
  const authorName = story ? (story.mine ? me.name : story.who) : author;
  const hint = placeholder ?? (story ? (story.mine ? '내 스토리에 댓글 달기' : `${story.who}에게 댓글 달기`) : '대화에 참여하세요…');

  const toggleLike = (id: string) => {
    sfx('toggle');
    commit(mapDeep(latest.current, id, (c) => ({ ...c, liked: !c.liked })));
    onLike?.(id);
  };

  const startReply = (c: Comment) =>
    guardMember(() => {
      setMode({ t: 'reply', id: c.id });
      inputRef.current?.focus();
      showRow(c.id);
    }, '댓글을 달려면');

  const startEdit = (c: Comment) => {
    setMode({ t: 'edit', id: c.id });
    setText(c.text);
    inputRef.current?.focus();
    showRow(c.id);
  };

  const remove = (c: Comment) => {
    const before = latest.current;
    const at = before.findIndex((x) => x.id === c.id);
    if (at < 0) return;
    setMode(null);
    commit(before.filter((x) => x.id !== c.id));
    if (onDelete) {
      onDelete(c.id);
      showToast('댓글을 지웠어요');
      return;
    }
    showToast('댓글을 지웠어요', {
      label: '되돌리기',
      onPress: () => {
        const now = latest.current;
        commit([...now.slice(0, at), c, ...now.slice(at)]);
      },
    });
  };

  const submit = () =>
    guardMember(() => {
      const v = text.trim();
      if (!v) {
        inputRef.current?.focus();
        return;
      }
      const L = latest.current;
      sfx('send');
      if (mode?.t === 'edit') {
        commit(L.map((c) => (c.id === mode.id ? { ...c, text: v } : c)));
        onEdit?.(mode.id, v);
        showToast('댓글을 수정했어요');
      } else if (mode?.t === 'reply') {
        const reply: Comment = { id: newId(), author: me.name, text: v, time: '방금', mine: true, likes: 0 };
        commit(L.map((c) => (c.id === mode.id ? { ...c, replies: [...(c.replies ?? []), reply] } : c)));
        setExpanded((e) => ({ ...e, [mode.id]: true }));
        onReply?.(mode.id, v);
        showRow(mode.id, 200);
      } else {
        commit([...L, { id: newId(), author: me.name, text: v, time: '방금', mine: true, likes: 0 }]);
        onSend?.(v);
        scrollEnd.current = true;
      }
      setMode(null);
      setText('');
    }, '댓글을 달려면');

  const target = mode ? list.find((c) => c.id === mode.id) : undefined;

  return (
    <Sheet open={open} onClose={onClose} tall scroll={false} gap={0} label={story ? '스토리 댓글' : title} contentStyle={styles.body}>
      <View style={styles.cst}>
        <PText accessibilityRole="header" style={styles.cstTitle}>
          {title}
        </PText>
      </View>
      <ScrollView
        ref={listRef}
        style={styles.csl}
        contentContainerStyle={[styles.cslIn, !list.length && !head && styles.cslEmpty]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (!scrollEnd.current) return;
          scrollEnd.current = false;
          listRef.current?.scrollToEnd({ animated: true });
        }}>
        {head}
        {list.length ? (
          list.map((c) => (
            <View key={c.id} onLayout={(e) => (rowY.current[c.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}>
            <CommentRow
              onWho={(n) => openProfileFromSheet(n, onClose)}
              c={c}
              mine={isMine(c)}
              isAuthor={c.isAuthor ?? c.author === authorName}
              authorName={authorName}
              open={!!expanded[c.id]}
              onExpand={() => setExpanded((e) => ({ ...e, [c.id]: true }))}
              onLike={toggleLike}
              onReply={() => startReply(c)}
              onEdit={() => startEdit(c)}
              onDelete={() => remove(c)}
            />
            </View>
          ))
        ) : head ? null : loading ? (
          <SkeletonGroup testID="skeleton-comments">
            {[0, 1, 2].map((i) => (
              <View key={i} style={styles.cr}>
                <Bone style={styles.skFace} />
                <View style={styles.cb}>
                  <Bone style={styles.skName} />
                  <Bone style={[styles.skText, i === 1 && styles.skTextShort]} />
                </View>
              </View>
            ))}
          </SkeletonGroup>
        ) : onRetry ? (
          <ErrorState onRetry={onRetry} />
        ) : (
          <View style={styles.cs0}>
            <PText style={styles.cs0b}>{empty[0]}</PText>
            <PText style={styles.cs0s}>{empty[1]}</PText>
          </View>
        )}
      </ScrollView>
      {mode && target ? (
        <View style={styles.csm}>
          <PText color={Colors.purple} style={styles.csmText}>
            {mode.t === 'edit' ? '댓글 수정 중' : `${target.author}님에게 답글 남기는 중`}
          </PText>
          <Pressable
            onPress={() => {
              sfx('back');
              setMode(null);
              if (mode.t === 'edit') setText('');
            }}
            accessibilityRole="button"
            accessibilityLabel="취소"
            hitSlop={10}>
            <PText style={styles.csmBtn}>취소</PText>
          </Pressable>
        </View>
      ) : null}
      <SheetBottom base={14} style={styles.csf}>
        <MemberFace name={me.name} me size={38} />
        <GrowInput
          ref={inputRef}
          maxLines={6}
          ring={false}
          value={text}
          onChangeText={setText}
          placeholder={hint}
          placeholderTextColor="#8C8597"
          selectionColor={Colors.purple}
          cursorColor={Colors.purple}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={submit}
          accessibilityLabel="댓글 쓰기"
          autoComplete="off"
          style={[styles.input, focused && styles.inputOn]}
        />
        <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="올리기" style={({ pressed }) => [styles.send, pressed && styles.pressed]}>
          <LgIcon name="send" size={18} />
        </Pressable>
      </SheetBottom>
    </Sheet>
  );
}

type RowProps = {
  /** 얼굴을 누르면 시트를 닫고 그 사람 프로필 */
  onWho: (who: ProfileWho) => void;
  c: Comment;
  mine: boolean;
  isAuthor: boolean;
  authorName?: string;
  open: boolean;
  onExpand: () => void;
  onLike: (id: string) => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** 댓글 한 줄 (.cr) — 답글은 같은 모양을 작게 (.cr.rp) */
function CommentRow({ c, mine, isAuthor, authorName, open, onExpand, onLike, onReply, onEdit, onDelete, onWho }: RowProps) {
  const reps = c.replies ?? [];
  return (
    <View style={styles.cr}>
      <ProfileTap name={c.author} onPress={() => onWho(whoOf(c, mine))}>
        <MemberFace name={c.author} me={mine} uri={c.avatar} size={38} />
      </ProfileTap>
      <View style={styles.cb}>
        <Head c={c} isAuthor={isAuthor} />
        <PText style={styles.ct}>{c.text}</PText>
        <View style={styles.ca}>
          <Action label="답글 달기" onPress={onReply} />
          {mine ? <Action label="수정" onPress={onEdit} /> : null}
          {mine ? <Action label="삭제" onPress={onDelete} /> : null}
        </View>
        {reps.length ? (
          open ? (
            reps.map((r) => <ReplyRow key={r.id} r={r} mine={!!r.mine} isAuthor={r.isAuthor ?? r.author === authorName} onLike={onLike} onWho={onWho} />)
          ) : (
            <Pressable
              onPress={() => {
                sfx('soft');
                onExpand();
              }}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.cmore}>
              <View style={styles.cmoreLine} />
              <PText style={styles.caText}>답글 {reps.length}개 더 보기</PText>
            </Pressable>
          )
        ) : null}
      </View>
      <Like c={c} onLike={onLike} />
    </View>
  );
}

function ReplyRow({ r, mine, isAuthor, onLike, onWho }: { r: Comment; mine: boolean; isAuthor: boolean; onLike: (id: string) => void; onWho: (who: ProfileWho) => void }) {
  return (
    <View style={[styles.cr, styles.rp]}>
      <ProfileTap name={r.author} onPress={() => onWho(whoOf(r, mine))}>
        <MemberFace name={r.author} me={mine} uri={r.avatar} size={28} />
      </ProfileTap>
      <View style={styles.cb}>
        <Head c={r} isAuthor={isAuthor} />
        <PText style={styles.ct}>{r.text}</PText>
      </View>
      <Like c={r} onLike={onLike} />
    </View>
  );
}

function Head({ c, isAuthor }: { c: Comment; isAuthor: boolean }) {
  return (
    <View style={styles.ch}>
      <PText style={styles.chName}>{c.author}</PText>
      <PText style={styles.chTime}>
        {c.time}
        {isAuthor ? ' · 작성자' : ''}
      </PText>
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        sfx('soft');
        onPress();
      }}
      accessibilityRole="button"
      hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}>
      <PText style={styles.caText}>{label}</PText>
    </Pressable>
  );
}

/** 오른쪽 하트 + 수 (.cl) — 좋아요는 비회원도 바로 돼요 */
function Like({ c, onLike }: { c: Comment; onLike: (id: string) => void }) {
  const n = (c.likes ?? 0) + (c.liked ? 1 : 0);
  return (
    <Pressable
      onPress={() => onLike(c.id)}
      accessibilityRole="button"
      accessibilityLabel="좋아요"
      accessibilityState={{ selected: !!c.liked }}
      hitSlop={8}
      style={styles.cl}>
      <HeartPop on={!!c.liked}><LgIcon name="heart" size={18} fill={c.liked ? Colors.rosePink : 'none'} /></HeartPop>
      <PText style={styles.clN}>{n || ''}</PText>
    </Pressable>
  );
}

function mapDeep(L: Comment[], id: string, f: (c: Comment) => Comment): Comment[] {
  return L.map((c) => (c.id === id ? f(c) : c.replies?.length ? { ...c, replies: mapDeep(c.replies, id, f) } : c));
}

/**
 * 스토리 '답장 보내기' — 올린 사람에게만 보이는 비공개 답장 (프로토타입 lgStory [data-lgy=msg] 시트).
 * 여는 쪽에서 guardMember(() => setOpen(true), '답장을 보내려면') 로 감싸 주세요.
 */
export function StoryReplySheet({ open, onClose, who, onSend }: { open: boolean; onClose: () => void; who: string; onSend?: (text: string) => void }) {
  const [text, setText] = useState('');
  const send = () => {
    const v = text.trim();
    if (!v) return;
    sfx('send');
    onSend?.(v);
    setText('');
    onClose();
    showToast(`${who}에게 답장을 보냈어요`);
  };
  return (
    <Sheet open={open} onClose={onClose} title={`${who}에게 답장`} label="스토리 답장">
      <SheetDesc>답장은 {who}에게만 보여요.</SheetDesc>
      <TextField value={text} onChangeText={setText} placeholder="예) 저도 그 표현 써 봤어요!" accessibilityLabel="답장 입력" multiline />
      <SheetButton label="답장 보내기" size="inline" onPress={send} />
    </Sheet>
  );
}

/** 댓글 줄: 오른쪽 하트 칸 폭 · 칸 사이 */
const HEART_COL = 34;
const ROW_GAP = 10;

const styles = StyleSheet.create({
  body: { paddingHorizontal: 0 },
  // .cst { text-align: center; padding: 2px 0 10px; border-bottom: 1.5px solid line } h2 16px 900
  cst: { alignItems: 'center', paddingTop: 2, paddingBottom: 10, borderBottomWidth: 1.5, borderColor: Colors.line },
  cstTitle: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  csl: { flex: 1 },
  cslIn: { paddingTop: 8, paddingHorizontal: 18, paddingBottom: 12 },
  cslEmpty: { flexGrow: 1 },
  cs0: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 4 },
  cs0b: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  // 불러오는 중 줄 — 얼굴 38 · 이름 · 글 한 줄 (CommentRow 와 같은 자리)
  skFace: { width: 38, height: 38, borderRadius: 19 },
  skName: { width: 72, height: 13, marginTop: 3 },
  skText: { width: '86%', height: 14, marginTop: 9 },
  skTextShort: { width: '58%' },
  cs0s: { fontFamily: Font.body700, fontSize: 13, lineHeight: 18, color: Colors.inkSub },
  cr: { flexDirection: 'row', alignItems: 'flex-start', gap: ROW_GAP, paddingVertical: 10 },
  // 답글은 윗댓글 글 칸 안에 들어가요 → 하트 칸(+ 사이) 만큼 오른쪽으로 늘려 윗댓글 하트와 같은 줄에 맞춰요
  rp: { paddingTop: 8, paddingBottom: 0, marginRight: -(HEART_COL + ROW_GAP) },
  cb: { flex: 1, minWidth: 0 },
  ch: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  chName: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19 },
  chTime: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  ct: { marginTop: 2, fontFamily: Font.body600, fontSize: 14.5, lineHeight: 14.5 * 1.5, ...keepAll },
  ca: { flexDirection: 'row', gap: 12, marginTop: 4 },
  caText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  cmore: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, alignSelf: 'flex-start' },
  cmoreLine: { width: 24, height: 1.5, backgroundColor: Colors.line },
  cl: { width: HEART_COL, alignItems: 'center', gap: 2, paddingTop: 4 },
  clN: { minHeight: 14, fontFamily: Font.body800, fontSize: 11.5, lineHeight: 14, color: Colors.inkSub },
  // .csm — 답글 · 수정 중 띠
  csm: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 18, backgroundColor: Colors.lavender },
  csmText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18 },
  csmBtn: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18 },
  // .csf — 아래 고정 입력칸
  // 칸이 여러 줄로 늘면 얼굴 · 보내기는 아래 줄에 맞춰요
  csf: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 10, paddingHorizontal: 18, borderTopWidth: 1.5, borderColor: Colors.line, backgroundColor: Colors.cream },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 11,
    // 안드로이드 기본 위아래 여백 때문에 한글 글자 위가 잘려요
    includeFontPadding: false,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 23,
    lineHeight: 20,
    backgroundColor: Colors.white,
    fontFamily: Font.body700,
    fontSize: 14,
    color: Colors.ink,
  },
  inputOn: { borderColor: Colors.ink },
  send: { width: 42, height: 42, marginBottom: 2, borderRadius: 21, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
});
