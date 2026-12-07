/**
 * 홈 가짜 데이터 (Mock). 백엔드 API가 나오면 서버에서 받아 와요.
 * 값은 프로토타입(prototype/index.html 의 LANGS · POPS · NOTI · LG_FEED)과 같아요.
 * 맞는 API: docs/appendix/api-inventory.md —
 *   오늘 스터디 · 출석은 api/home.ts (GET /me/courses/today · 사전 출석 · QR 출석)
 *   13 `/me/notifications` · 14 `/me/notifications/read` · 15 `/lounge/highlights` · 22 `/me/progress/skip-test`
 *   팝업 공지는 아직 목록에 없어요 (제안: GET `/popups` — 본사 관리자가 올리는 앱 시작 팝업)
 */
import { LAUNCH } from '@/constants/launch';
import { Colors } from '@/constants/theme';
import { PRO_SENT_NOTES, sentNoteReactions, teamNameByNo } from '@/data/account';

/* ───────── 출석 (오늘 수업 · 회차 상태는 서버 GET /me/courses/today) ───────── */

/** 출석 포인트 */
export const ATTEND_POINTS = 30;

/** 챕터 완료 보상 상자에서 나오는 것 (이슈 #7) */
export type ChestReward = {
  xp: number;
  /** 다음 레벨 · 남은 XP · 레벨 막대 (받기 전 → 받은 뒤, 0~1) */
  nextLevel: number;
  toNext: number;
  barFrom: number;
  barTo: number;
  badge: string;
  newWords: number;
  streak: number;
};
/** 예시 값이에요. 실제 값은 진도 API 가 정해요 (챕터 완료 보상: XP · 배지 · 아이템) */
export const chestReward = (_unit: number): ChestReward => ({ xp: 120, nextLevel: 4, toNext: 180, barFrom: 0.38, barTo: 0.82, badge: '카페 마스터', newWords: 8, streak: 5 });

export const LANGS = [
  { key: 'en', ko: '영어', g: 'EN', color: Colors.langEn, ink: Colors.white },
  { key: 'ja', ko: '일본어', g: 'あ', color: Colors.langJa, ink: Colors.ink },
  { key: 'zh', ko: '중국어', g: '中', color: Colors.langZh, ink: Colors.white },
  { key: 'es', ko: '스페인어', g: 'ES', color: Colors.langEs, ink: Colors.ink },
] as const;

/* ───────── 앱을 열 때 팝업 (프로토타입 POPS · 서버 GET /popups) ───────── */

/** 템플릿 배경 프리셋 — 서버는 키만 주고 색은 앱이 정해요 (components/home/launch-popup.tsx) */
export type PopupBackground = 'PURPLE' | 'BLUE' | 'PINK' | 'SLATE';

/** 버튼을 누르면 갈 리소스 종류 — 이벤트처럼 따로 글이 있으면 그 글로, 아니면 공지로 가요 */
export type PopupResourceType = 'NOTICE' | 'EVENT';

/** 백엔드 MobilePopupResponse 와 1:1. 지금 띄울 것만 내려와요 (숨김 · 기간 밖 · 연결 공지 비공개는 서버가 뺌) */
export type LaunchPopup = {
  id: string;
  /** TEMPLATE = 문구 + 배경 프리셋, IMAGE = 배너 이미지 한 장 */
  design: 'TEMPLATE' | 'IMAGE';
  kicker: string;
  /** 줄바꿈은 \n */
  title: string;
  sub: string;
  background: PopupBackground;
  /** IMAGE 일 때 배너 이미지 주소 */
  imageUrl: string | null;
  ctaLabel: string;
  resourceType: PopupResourceType;
  resourceId: string;
  /** 노출 종료 (UTC ISO) */
  publishUntil: string;
};

export const LAUNCH_POPUPS: LaunchPopup[] = [
  { id: 'pop-party', design: 'TEMPLATE', kicker: 'YEAR END PARTY', title: 'PALLO\n연말 랭귀지 파티', sub: '11.29 토 19:00 · 전 지점', background: 'PURPLE', imageUrl: null, ctaLabel: '자세히 보기', resourceType: 'EVENT', resourceId: 'm2', publishUntil: '2026-11-29T14:59:00Z' },
  { id: 'pop-dec', design: 'TEMPLATE', kicker: 'DECEMBER', title: '12월\n스터디 일정', sub: '25일 · 31일 휴무 · 27일 보충', background: 'BLUE', imageUrl: null, ctaLabel: '공지 보기', resourceType: 'NOTICE', resourceId: 'n1', publishUntil: '2026-12-31T14:59:00Z' },
];

/* ───────── 멤버 얼굴 · 라운지 미리보기 (프로토타입 AF_IDS · afItems · LG_FEED p1 · c1 · m1 · p2 · a1) ───────── */

/** 멤버 얼굴: 꾸민 캐릭터 몸 색 (원본 3D 그림의 색 교체본) */
export type MemberBody = 'pink' | 'sky' | 'purple';

/** 카드 위 그림: 올린 사진(photo), 사진이 없으면 브랜드 색 포스터 (프로토타입 LG_PICS) */
export type Poster =
  | { kind: 'photo'; uri: string }
  | { kind: 'party' }
  | { kind: 'ramen' }
  | { kind: 'quote'; text: string; bg: [string, string] }
  | { kind: 'date'; day: string; sub: string; bg: [string, string] }
  | { kind: 'kicker'; text: string; bg: [string, string] };

/** 홈 라운지 미리보기 카드 한 장 (보이는 모양) — 서버 GET /lounge/highlights 를 api/use-lounge-highlights 가 바꿔 줘요 */
export type LoungeHighlight = {
  id: string;
  channel: string;
  channelColor: string;
  /** 글쓴이 · 번개 호스트 code — 챌린지는 null (얼굴을 안 그려요) */
  whoCode: string | null;
  /** 글쓴이 · 호스트 이름 (챌린지는 분류 이름) */
  who: string;
  /** 글: '10분 전' · 번개: '12.14 (일) 20:00' · 챌린지: '128명 참여 중' */
  time: string;
  /** 지점 — 없으면 빈 글자 (칩을 안 그려요) */
  branch: string;
  langs: string[];
  text: string;
  likes: number | null;
  photos: number;
  poster: Poster;
  /** 누르면 갈 곳: 그 글 · 챌린지 · 번개 상세 */
  href: string;
};

/**
 * 출시 때 안 여는 기능(constants/launch)으로 가는 예시는 빼요 — 해외 동행 · 해외살이 · 표현 챌린지.
 * c1 · c2 · c3 · c14 는 data/challenge 의 예시 표현 챌린지예요 (여기서 data/challenge 를 부르면 today-goal 과 서로 물려요).
 * 서버 데이터로 바뀌면 서버가 안 보내면 돼요.
 */
const EXPR_CHALLENGE_HREF = /^\/challenge\/(c1|c2|c3|c14)(\?|$)/;
const launchedHref = (h?: string) => !((!LAUNCH.trip && !!h && /trip/.test(h)) || (!LAUNCH.exprChallenge && !!h && EXPR_CHALLENGE_HREF.test(h)));

/** 학습 언어 칩 색 (프로토타입 LG_LANGC) */
export const LANG_CHIP: Record<string, string> = {
  영어: Colors.langEn,
  일본어: Colors.langJa,
  중국어: Colors.langZh,
  스페인어: Colors.langEs,
};

/* ───────── 알림함 (프로토타입 NOTI · NOTIR) ───────── */

export type NotiKind = 'notice' | 'learn' | 'lounge' | 'event';
export type NotiIcon = 'tack' | 'book' | 'flame' | 'pen' | 'bolt' | 'flag' | 'cal' | 'plane';

export type Noti = {
  id: string;
  kind: NotiKind;
  /** 아이콘 또는 보낸 사람 얼굴 */
  icon?: NotiIcon;
  who?: { name: string; bg: string; body: MemberBody };
  text: string;
  time: string;
  /** 생긴 때 (ms) — 기기에서 생긴 알림만. 있으면 time 대신 이걸로 '3분 전' · '어제' 를 매번 다시 계산해요 */
  at?: number;
  /** 누르면 갈 화면 */
  href: string;
  read: boolean;
  /** 지점 연동 결과 알림의 동그라미: 연동됨(보라 · 체크) · 못 찾음(분홍 · ?) — 프로토타입 .nt-ic.ok */
  badge?: 'ok' | 'fail';
  /** 줄 오른쪽 작은 노랑 버튼 (누르면 줄을 누른 것과 같아요) — 예) '나도 이어서 하기' */
  action?: string;
  /** 누르면 알림 속 단계가 아니라 내가 마지막으로 공부한 곳으로 (친구 퀘스트 성공 알림) */
  toMyLast?: boolean;
  /** 받은 '같이 갈래요?' 알림 — 가짜 알림함에서 meta SESSION_INVITE 로 바뀌어 줄 버튼이 [좋아요] 하트가 돼요 (api/notifications likeNotification) */
  like?: boolean;
  /**
   * 누가 받는 알림인지 — 없으면 회원만 (세션 · 프로 노트 · 모임 · 이벤트 신청 · 시즌 보상 · 지점 공지).
   * true = 회원 · 비회원 둘 다 · 'only' = 비회원만 (연동 요청 · 체험 상담 · 환영 — 회원 알림함에는 안 보여요).
   * 지점 연동 결과(badge)는 표시가 없어도 비회원 · 회원 모두 받아요 (noti-state forViewer).
   */
  guest?: boolean | 'only';
  /** 프로만 받는 알림 (내가 보낸 노트에 온 고마워요 · 감사 인사) — 멤버 · 비회원 알림함에는 안 보여요 */
  pro?: boolean;
  /**
   * 상세형 알림 예시 (서버 display DETAIL) — 누르면 알림 상세(/notifications/[id])에서 본문 전체를 봐요. type = 백엔드 MemberNotificationType,
   * body = 알림 본문(줄바꿈 그대로), refType · refId = 상세 아래 '보러 가기'가 갈 곳 (백엔드 PushNotificationType · 없으면 버튼 없음).
   */
  detail?: { type: string; body: string; refType?: string; refId?: string };
};

export const NOTI_TABS: { key: 'all' | NotiKind; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'notice', label: '공지' },
  { key: 'learn', label: '학습' },
  { key: 'lounge', label: '라운지' },
  { key: 'event', label: '이벤트' },
];

/** 몸 색 (보낸 사람 얼굴) — 팀 멤버 색과 같은 줄에 몸만 돌려 가며 */
const BODIES: MemberBody[] = ['pink', 'sky', 'purple'];

/**
 * 프로만: 내가 보낸 노트에 멤버가 보낸 마음 — 실서버는 PROS_NOTE_THANKED · PROS_NOTE_MESSAGE_RECEIVED 알림(보낸 사람 = actor)으로 와요.
 * 고마워요는 노트마다 한 줄로 모아요(누를 때마다 한 줄씩 쌓이지 않게) · 감사 인사는 한 사람에 한 줄 + 인사 글.
 * 누르면 그 보낸 노트로. 이름 · 인사는 보낸 노트 화면(sentNoteReactions)과 같아요.
 */
function proNoteNotis(): Noti[] {
  const s = PRO_SENT_NOTES[0];
  if (!s) return [];
  const R = sentNoteReactions(s.id);
  // 요일은 노트 화면처럼 올해 날짜로 다시 (예시의 wd 는 다른 해 기준일 수 있어요)
  const wd = '일월화수목금토'[new Date(new Date().getFullYear(), s.m - 1, s.d).getDay()];
  // 수업 이름은 마이 카드 · 노트 목록과 같게 (예: 영어 월수 7시 30분)
  const day = `${s.m}/${s.d}(${wd}) ${teamNameByNo(s.team) || s.team}`;
  const href = `/me/notes/${s.id}`;
  const face = (i: number): Noti['who'] => ({ name: R.hearts[i][0], bg: R.hearts[i][1], body: BODIES[i % BODIES.length] });
  const out: Noti[] = R.msgs.map((m, i) => ({
    id: `pnm-${s.id}-${i}`,
    kind: 'learn',
    who: { name: m.who, bg: m.color, body: BODIES[i % BODIES.length] },
    text: `${m.who}님이 ${day} 노트에 감사 인사를 남겼어요 “${m.text}”`,
    time: `${10 + i * 2}분 전`,
    href,
    read: false,
    pro: true,
  }));
  if (R.hearts.length) {
    const more = R.hearts.length > 1 ? ` 외 ${R.hearts.length - 1}명` : '';
    out.push({ id: `pnt-${s.id}`, kind: 'learn', who: face(0), text: `${R.hearts[0][0]}님${more}이 ${day} 노트에 고마워요를 보냈어요`, time: '15분 전', href, read: false, pro: true });
  }
  return out;
}

const ALL_NOTIS: Noti[] = [
  // 비회원만 (연동 전): 연동 요청 · 체험 상담 · 환영 — 회원이 되면 알림함에서 빠져요
  { id: 'g-link', kind: 'notice', icon: 'flag', text: '지점에 연동을 요청했어요 · 지점이 확인하면 바로 알려 드려요', time: '10분 전', href: '/my', read: false, guest: 'only' },
  { id: 'g-trial', kind: 'notice', icon: 'cal', text: '체험 상담 신청이 접수됐어요 · 지점에서 곧 연락드려요', time: '1시간 전', href: '/me/consultations', read: false, guest: 'only' },
  { id: 'g-hello', kind: 'learn', icon: 'book', text: 'PALLO에 오신 걸 환영해요 · 1과는 무료로 끝까지 해 볼 수 있어요', time: '어제', href: '/unit/1?lv=1', read: true, guest: 'only' },
  // 받는 쪽 예시 (추가 제안 · api-additions A37): 팔로우한 멤버의 '같이 갈래요?' → [좋아요]로 답해요 (사전 출석 시트로 가지 않아요 · 2026-12-01)
  { id: 'inv1', kind: 'learn', who: { name: '지우', bg: '#FCE3EA', body: 'pink' }, text: '지우님이 오늘 21:00 영어 세션에 가요. 같이 갈래요?', time: '5분 전', href: '', read: false, like: true },
  // 보낸 쪽 예시 (A37 SESSION_INVITE_LIKED): 내가 보낸 '같이 갈래요?'에 받은 사람이 [좋아요] → 푸시 + 알림함 한 줄 (누른 사람 얼굴 · 화면 이동 없음)
  // 얼굴은 늘 상대: 지우가 민준에게 초대 → 민준은 지우 얼굴 · 민준이 좋아요 → 지우는 민준 얼굴
  { id: 'invl1', kind: 'learn', who: { name: '민준', bg: '#E3EAF8', body: 'sky' }, text: '민준님이 내 \'같이 갈래요?\'에 좋아요를 눌렀어요', time: '8분 전', href: '', read: false },
  // 프로만: 내 노트에 온 감사 인사 · 고마워요
  ...proNoteNotis(),
  // 팔로우한 멤버의 퀘스트 성공 → 같은 단계로 (첫 챕터 · 회원 잠금은 레슨 화면이 지켜요)
  { id: 'qs1', kind: 'learn', who: { name: '소라', bg: '#CDEBD0', body: 'pink' }, text: '소라님이 「1과 Cafe Complaint · 본학습」 퀘스트를 성공했어요!', time: '20분 전', href: '/lesson/sit?lv=1&unit=1', read: false, action: '나도 이어서 하기', toMyLast: true },
  // 시즌 보상 미리 알림 (서버 자동 · api-additions '시즌 보상 자동 지급'): 시즌 시작 · 거의 다 채웠을 때 · 받았을 때
  { id: 'rw-santa-0', kind: 'event', icon: 'flag', text: '12월 시즌 보상 · 12월에 출석 7일을 채우면 산타 세트(모자 · 수염 · 옷 · 부츠 · 눈 오는 밤 배경)를 받아요', time: '40분 전', href: '/me/rewards', read: false },
  { id: 'nc0', kind: 'notice', icon: 'tack', text: '[공지] 이번 달 스터디 일정 안내', time: '30분 전', href: '/notice/n1', read: false },
  { id: 'n1', kind: 'learn', icon: 'book', text: '내일 19:30 세션이에요. 1과 예습이 남았어요', time: '1시간 전', href: '/unit/1?lv=1', read: false },
  { id: 'n2', kind: 'lounge', who: { name: '하나', bg: '#FFE200', body: 'pink' }, text: '하나님이 내 글에 댓글을 남겼어요 “최고예요!”', time: '2시간 전', href: '/post/p1?comments=1', read: false },
  { id: 'n3', kind: 'lounge', icon: 'flame', text: '‘아침 7시 기상’ 오늘 인증이 남았어요', time: '3시간 전', href: '/challenge/c5', read: false },
  { id: 'n4', kind: 'learn', icon: 'pen', text: '프로님이 PRO\'S NOTE를 보냈어요', time: '어제 21:10', href: '/me/notes', read: false },
  { id: 'n5', kind: 'lounge', who: { name: 'Leo', bg: '#E8D9BF', body: 'sky' }, text: 'Leo님이 ‘say that again’에 문장을 올렸어요', time: '2일 전', href: '/challenge/c2', read: false },
  // 참여한 번개 · 동아리 모임의 날짜 · 시간이나 장소가 바뀌면 (서버 HANGOUT_PLAN_CHANGED · CLUB_MEETING_PLAN_CHANGED). 잠금 화면에 뜨니까 새 장소 이름만, 자세한 주소는 상세에서
  { id: 'pc1', kind: 'lounge', icon: 'bolt', text: '번개 장소가 바뀌었어요 · ‘퇴근 후 영어 맥주 번개’ 번개가 ‘영등포 브루하우스’(으)로 바뀌었어요. 자세한 주소는 앱에서 확인해 주세요', time: '1시간 전', href: '/meet/m1', read: false },
  { id: 'pc2', kind: 'lounge', icon: 'flag', text: '모임 시간이 바뀌었어요 · 원서 북클럽 ‘어린 왕자 8장’ 모임이 12월 2일(수) 20:30(으)로 바뀌었어요', time: '어제 18:20', href: '/club/cl1', read: true },
  // 상세형 예시 (서버 display DETAIL): 이벤트 안내 변경(바뀐 항목 전 → 후 · '이벤트 보러 가기') · 연기 반려(사유 · '내 스터디 보러 가기') · 운영 안내(갈 곳 없음)
  {
    id: 'd-ev1',
    kind: 'event',
    icon: 'flag',
    text: '‘제주 영어 캠프 1박 2일’ 이벤트 안내가 바뀌었어요',
    time: '2시간 전',
    href: '',
    read: false,
    detail: {
      type: 'EVENT_PLAN_CHANGED',
      body: '날짜: 12월 20일(토) → 12월 27일(토)\n시간: 19:00~21:00 → 19:30~21:30\n장소: 하남 스터디룸 → 잠실 라운지\n참가비: 10,000원 → 15,000원\n입금 계좌: 국민 123-45-678 (홍길동) → 신한 110-123-456789 (홍길동)',
      refType: 'EVENT',
      refId: 'e4',
    },
  },
  {
    id: 'd-df1',
    kind: 'learn',
    icon: 'cal',
    text: '연기 신청이 반려됐어요',
    time: '어제',
    href: '',
    read: false,
    detail: { type: 'DEFERRAL_REJECTED', body: '2026-12-15 ~ 2026-12-28 기간 연기 신청이 반려됐어요. 사유: 이번 달 연기 가능 횟수를 모두 썼어요.', refType: 'DEFERRAL_REQUEST' },
  },
  {
    id: 'd-sys1',
    kind: 'notice',
    icon: 'tack',
    text: '지점 운영 안내',
    time: '2일 전',
    href: '',
    read: true,
    detail: { type: 'SYSTEM', body: '안녕하세요, 하남점이에요.\n12월 24일(목)은 지점 사정으로 저녁 세션이 쉬어요.\n대신 12월 26일(토) 오후 세션을 열어 둘게요.' },
  },
  { id: 'n6', kind: 'lounge', icon: 'bolt', text: '번개 참여가 확정됐어요 · 홍대 이자카야 번개', time: '3일 전', href: '/meet/m9', read: true },
  { id: 'n7', kind: 'lounge', icon: 'flag', text: '동아리 가입이 승인됐어요', time: '4일 전', href: '/club/cl1', read: true },
  { id: 'n8', kind: 'event', icon: 'cal', text: '‘제주 영어 캠프 1박 2일’ 신청 마감 D-2', time: '5일 전', href: '/events/e4', read: true },
  { id: 'n9', kind: 'lounge', icon: 'plane', text: '도쿄 동행 신청이 수락됐어요', time: '11.02', href: '/lounge?tab=trip', read: true },
  { id: 'nc2', kind: 'notice', icon: 'tack', text: '[새 소식] Lv.1 교재가 4교로 바뀌었어요', time: '11.03', href: '/notice/n3', read: true },
  { id: 'n10', kind: 'notice', icon: 'tack', text: '[이벤트] 영등포점 Thanksgiving 포틀럭 파티', time: '10.30', href: '/notice/n2', read: true },
  { id: 'nc3', kind: 'notice', icon: 'tack', text: '[공지] 라운지 이용 규칙 안내', time: '10.27', href: '/notice/n4', read: true },
];
export const NOTIS = ALL_NOTIS.filter((n) => launchedHref(n.href));

/* ───────── 오늘의 목표 (하루 퀘스트 수 · state/today-goal) ───────── */

export const TODAY_GOAL = { title: '퀘스트 2개 깨기', total: 2 };
/** 오늘 목표를 채우면 스파크 (하루 한 번 · 단계마다는 포인트) — 마이 '스파크 모으는 법'의 '오늘 목표 달성' */
export const SPARK_GOAL = 10;
