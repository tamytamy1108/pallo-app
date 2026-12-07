/**
 * 출시 때 켜 둘 기능 (2026-11-26 백엔드와 정함).
 * false 인 기능은 들어가는 곳(탭 · 버튼 · 메뉴 · 카드)만 숨겨요 — 화면 · 데이터 코드는 그대로 두니 true 로 바꾸면 다시 보여요.
 */
/**
 * 개발용 빌드 — 로컬 개발 서버(__DEV__)이거나 dev 스테이지로 배포한 웹(mobile-dev · mobile-mdev: 배포 태스크가
 * `EXPO_PUBLIC_APP_STAGE=dev` 를 넣어요). prod 웹 · 스토어 빌드는 아니에요. 출시 전 기능을 dev 에서만 켜 볼 때 써요.
 */
export const DEV_BUILD = __DEV__ || process.env.EXPO_PUBLIC_APP_STAGE === 'dev';

export const LAUNCH = {
  /** 추천 · 커뮤니티 위 스토리 줄 · + 만들기의 '스토리 올리기' */
  story: false,
  /** 챌린지 › 표현 챌린지 (나만의 문장 완성하기) · 표현을 저장할 때 '챌린지로 열기' 알림 */
  exprChallenge: false,
  /** 라운지 › 해외 동행 탭 · '동행 구하기' · '나도 해외에 있어요' */
  trip: false,
  /** 멤버 차단 (글 메뉴 · 프로필 · 설정 › 차단한 멤버). 신고는 그대로.
   *  2026-12-03 켬 — 애플 심사(UGC 앱은 차단 필수). 서버 차단(mobile_user_blocks 한 테이블)으로 서로의 글 · 댓글 · 인증 · 게시판 · 채팅 · 추천에서 빠져요 */
  block: true,
  /** 지점 옮기기 › '두 지점 같이 다녀요' (프리미엄 · CVVIP+). false 면 '어떻게 다닐까요?' 없이 늘 아예 옮겨요 (2026-11-28 사용자 결정) */
  twoBranch: false,
  /** 설정 › 계정 › 로그인 계정 (카카오 연결 · 이메일 등록). false 면 설정에 줄이 안 보여요 (2026-12-01 사용자: 숨겨 줘) */
  loginAccount: false,
  /** 라이브러리 언어 메뉴 · 홈 스터디 맵 레벨 시트의 일본어. false 면 중국어 · 스페인어처럼 흐리게 — 누르면 '일본어 맵은 곧 열려요' (2026-12-01 사용자: 우선 숨겨 줘). 수강 언어 · 마이 전체 진도는 그대로.
   *  2026-12-03 사용자: 일본어 스터디 맵 열어 줘 — 과 목록은 영어처럼 `studyLessons` · `studySteps` 따라 커밍순 */
  japanese: true,
  /** 라이브러리 언어 메뉴의 일본어 › 상황 맵. true 면 일본어를 골라 일본어 상황 맵을 할 수 있어요 — 일본어 스터디 맵은 `japanese` 가 켜질 때까지 커밍순 (2026-12-03 사용자: 일본어 상황 맵 다시 열어 줘) */
  japaneseSituation: true,
  /** 스터디 맵 Lv.0~2 과 목록 ('스터디 맵 이어서' · 과 줄). false 면 과마다 점선 '커밍순' (2026-12-03 사용자: 1차 출시는 커밍순).
   *  2026-12-07 사용자: dev 빌드에서만 켜 줘 — 과 콘텐츠가 서버(콘솔 교재 퀴즈 세트)에서 오는지 dev 에서 확인 */
  studyLessons: DEV_BUILD,
  /** 스터디 맵 Lv.3 · 4 과 화면의 리스닝 룸 · 예습 · 본학습 · 복습. false 면 커밍순 — 과 화면(자료 PDF 내려받기)은 열려요 (2026-12-03) */
  studySteps: false,
  /** 퀘스트 성공을 팔로워에게 알리기 (state/quest-share · 설정 › 안전의 줄). false 면 이벤트를 보내지 않고 설정 줄도 숨겨요.
   *  서버 `POST /me/progress/events` 가 아직 없어요 (2026-12-07 사용자: 잠시 숨겨 두자) */
  questShare: false,
  /** 홈 스터디 맵 카드. false 면 그 자리에 상황 맵 카드 (components/home/sit-home-map · 2026-12-03 시안) */
  homeStudyMap: false,
} as const;

/*
 * 숨김 기록 · 지운 기능 — 나중에 다시 (2026-12-07 사용자: "일부러 지운 거는 숨김 기록에 메모해 주고 추후에 다시 작업하고 싶어")
 * 위 플래그와 달리 코드가 지워져서 켜는 스위치가 없어요. 다시 만들 때는 아래 커밋 바로 앞(<커밋>^)의 파일에서 되살리고, 서버도 같이 바꿔야 해요 (사용자에게 먼저 묻기).
 * - 동아리 코호스트 정하기 · 빼기: 5ebc8b348 (호스트 넘기기 · 코호스트 삭제) · 00ffa9d78 (코호스트 완전 삭제 — 서버 ClubMembershipRole · 알림 · migration-club-remove-cohost.sql). 지금은 호스트 넘기기(받는 사람 수락)만.
 * - 동아리 정기 모임 반복 (반복 요일 · 몇 번 반복): 00ffa9d78 (모임 반복 일자 삭제 — 앱 components/meet/club/session-new.tsx · 서버 ClubMeetingV2Request · MobileClubMeetingV2UseCase). 지금은 일정을 하나씩.
 * - 동아리 'Lv.N 이상부터 가입' 조건: 0b592bdb1 (레벨 삭제 — 앱 components/meet/model.ts). 지금은 가입 조건에 레벨 없음.
 * - 챌린지 열기 '주 몇 회' 인증 요일 고르기: 43557887a (요일 고르기 삭제 — 앱 components/challenge/new-challenge.tsx · 서버 Challenge · ChallengeVerifyCycle · ChallengeV2CreateRequest). 지금은 주당 인증 횟수만.
 * - 설정 › 학습 언어 · 레벨 화면 (레벨 변경 요청): 02b048a6b (앱 app/(app)/me/settings/langlv.tsx · stories/pages/me/settings/LangLevel.stories.tsx).
 * 시나리오 페이지 '정했는데 빠진 것' (docs/frontend/qa-scenarios.html) 에도 같은 목록이 있어요.
 */
