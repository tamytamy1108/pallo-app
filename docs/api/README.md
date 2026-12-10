# Pallo 앱 API 문서 (서버 개발자용)

앱(`mobile/`)의 **모든 화면에서 서버와 연결해야 하는 곳**을 화면 코드에서 하나씩 찾아 Swagger(OpenAPI 3.1)로 정리했어요.
지금 앱은 전부 가짜 데이터(mock)로 돌아가요. 이 문서는 지금 백엔드 컨트롤러와 하나씩 맞춰 봤어요. 새 앱은 `/app/api/v2`(`backend/…/api/appv2`)를 불러요 — 아직 v2 로 안 옮긴 API 는 예전 `/app/api/v1`(`api/app`)에만 있어요.

| 파일 | 내용 |
|---|---|
| [`openapi.yaml`](openapi.yaml) | API 409개: 요청 · 응답 모양, 쓰는 화면, 규칙 · 누가 부를 수 있나(역할) |
| [`screens.md`](screens.md) | 화면 70개마다 무슨 API를 부르는지 · 지금 가짜 데이터가 어디 있는지 · 열린 질문 |
| [`index.html`](index.html) | Swagger UI로 보기 |

## 보는 법

```bash
cd docs/api && npx -y http-server -p 8090 .
```
→ http://localhost:8090 (Swagger UI). 또는 https://editor.swagger.io 에 `openapi.yaml` 을 붙여 넣어요.
위쪽 검색창(filter)에 태그 이름(예: `동아리`)을 넣으면 그 묶음만 보여요.

## 상태 (`x-status`) — 백엔드가 할 일

| 값 | 개수 | 뜻 |
|---|---:|---|
| `existing` | 268 | 이미 있는 API를 그대로 써요. `x-backend` 에 컨트롤러 · DTO 이름. 앱이 이 모양에 맞춰요 |
| `change` | 50 | 있는 API에 필드 · 동작을 더해야 해요. **`x-gap` 에 적은 것만** 고치면 돼요 |
| `new` | 91 | 아직 없어요. 경로 · 모양은 제안이라 바꿔도 돼요 (바꾸면 이 문서를 같이 고쳐 주세요) |

`existing` · `change` 318개는 백엔드 실제 경로(`@*Mapping`)와 하나씩 대조했어요 (모두 있음). `x-backend` 에 `/app/api/v2` 가 적힌 것(271개)이 새 앱 경로에 이미 있는 것이에요.
각 API에 붙은 다른 표시: `x-screens`(쓰는 화면 파일) · `x-app-code`(지금 가짜 데이터 위치) · `x-inventory`(예전 목록 `docs/appendix/api-inventory.md` 번호, `docs/frontend/api-additions.md` A번호).

묶음별 개수는 [`screens.md` 맨 위 표](screens.md#한눈에)에 있어요. 큰 덩어리로 보면:
- **v2 에 있음 (2026-11)**: 카카오 로그인(SDK 토큰 · authCode) · 토큰 갱신 · `/me` · 가입 단계(`GET · POST /onboarding`) · 지점 선택지 · 고른 지점 안내(공개) · 체험 시간표 · 체험 상담 신청 · 지점 연동 요청 · 진행 상황 요약 · 지점 안내 · 마이 집계 · 푸시 토큰 · 공지(고정) · 시작 팝업 · FAQ · 1:1 문의 · 에셋 카탈로그 · 이벤트 제안(보내기 · 내 제안 · 취소 · 목록에서 지우기 · 분류 · 승인 · 반려 알림) · 이벤트 목록 · 상세(다가오는 것만 · 신청은 아직) · 신고하기 · 신고 사유 · 이미지 업로드 · 프로 노트 목록 · 지점 시트 가까운 순(lat · lng) · 알림함(목록 · 안 읽은 수 · 읽음 · 모두 읽음) · 내 캐릭터(GET · POST /me/avatar — 사고 저장 한 번에, 2026-12-01) · 꾸미기 카탈로그(배경 · 효과 · 아이템) · 라운지 커뮤니티 · 내 활동 목록 · 연기 신청 · 라운지 챌린지 탭(분류 칩 · BFF) · 챌린지 참여 · 찜 · 남의 프로필 시트 · 챌린지 상세 BFF · 인증 피드 · 오늘 인증 · 순위 · 라운지 번개 · 동아리 탭(BFF · 동아리 목록) · 번개 상세 · 참여 신청 · 승인 · 거절 · 모집 닫기 · 동아리 상세 · 이벤트 제안 고치기 · 다시 제안 (2026-11-28) · 연기 · 팀 변경 · 지점 이동 신청서(BFF) · 신청 · 지난 신청 · 취소(`/me/change-requests`) · 이용권(`/me/pass` · 사용 내역) · 회원 탈퇴(`DELETE /me`) · 팔로우 · 팔로잉/팔로워 목록 · 찜(동아리 · 번개 · 이벤트 `PUT · DELETE …/save`) · 라운지 저장함(`/me/saved-posts`) · 내가 쓴 글(`/me/posts`, 2026-12-03) · 표현 빼기 · 되돌리기 · 라운지 글쓰기 · 번개 열기 · 동아리 만들기(분류 · 지점 · 계획) · 내 만들기 신청 고치기 · 다시 요청 · 취소 · 이벤트 참여 신청 · 취소 · 인사 · 함께하는 멤버 · 지난 이벤트 · 이벤트 지점 · 분류 거르기 · 내가 한 신고 · 받은 제재(`/me/sanctions`) · 버그 보고(1:1 문의 kind) (2026-11-30) · 이메일 로그인 · 가입 · 닉네임 · 소개 바꾸기(`PATCH /me`) · `/me` pro · 알림 설정(`/me/notification-settings`) · 홈 오늘 스터디 · 사전출석 · QR 출석(`/me/courses/today` · `/me/…/check-in`) · 홈 라운지 미리보기(`/lounge/highlights`) · 라운지 새 글 배지 · 커뮤니티 글 하나 보기 · 챌린지 열기(v2) · AI 프리토킹(`/ai-talks`) · 동아리 게시판 · 필독 · 댓글 · 사진첩 · 채팅 · 정기 모임 · 멤버 · 가입 신청 승인 · 거절 · 내보내기 · 번개 후기 · 빈자리 알림 · 홈 스터디 맵 과 목록(`/study-map`) · PRO'S NOTE 쓰기(리더 · `PUT /me/sessions/{id}/pros-note` · 질문 · 보내기 · 버리기) · 새 노트 쓰기(`/pros-notes/*` — 이어 쓰기 · 지난 노트 보내기 · 답 직접 고치기 · 되돌리기 · 예약 보내기) · 스파크 잔액(`/me/sparks`) · 번개 참여 신청 모아 보기(`/me/hangout-join-requests`) · 장소 검색(`/places` — 카카오) · 챌린지 인증 좋아요 · 댓글(v2) · 꾸미기 저장 때 아바타 이미지 · 승인 · 반려 결과 알림 (2026-12-01) · PALLO 랭킹 개인 · 지점 대항전(`/ranking/*` — 포인트 장부) · 팔로우 추천(`/me/follow-recommendations`) · 함께 가자(`/me/courses/{id}/invites`) · 운영 중 동아리 고치기(`PUT /clubs/{id}`) · 게시판 글 고치기 · 정기 모임 한 회차 고치기 · 끝 시간 (2026-12-02) · 동아리 호스트 넘기기(`/clubs/{id}/host-handover` — 요청 · 취소 · 수락 · 거절 · 7일 만료) · 동아리 닫기(`POST /clubs/{id}/close`) · 호스트 소개 숫자(hostStats) · 정기 모임 회차 인사말 · 빈자리 알림(`/vacancy-alert`) · 이벤트 참여 전 설문(신청 본문 surveyAnswers) · 참여 후 설문(`/events/{id}/surveys`) · 회원 얼굴 이미지 주소(avatarPath)로 통일 (2026-12-02 저녁) · 학습 진도(`/me/progress` — 교재 단계 · 멈춘 곳 · 상자 · 마지막 단계 · 건너뛰기 · 상황 장면 단계 · 도장 · 오늘 목표) · 포인트 · 스파크 서버 지급(RewardService) · 내 포인트(`/me/points`) · 차단(`PUT · DELETE /members/{code}/block` · `/me/blocks`) · 노트 반응(`/me/pros-notes/{id}/diary · thanks · messages` · 일기 모아 보기) · 이벤트 후기 · 빈자리 알림 · 개인 설정(`/me/preferences`) · 남의 프로필 참여 중(`/members/{code}/meets`) · 표현함 학습 저장(`POST /me/expressions` · 100개) · 지점 시트 좌표(가까운 순은 기기에서) (2026-12-03) · 동아리 가입 인사(가입 본문 `greeting` · 대기 중 `PUT /clubs/{id}/members/me/greeting` — 승인되면 게시판 GREETING 글) · 게시판 `?category=` · 글쓰기 응답 `sparks`(첫 글 +20 — 앱은 2026-12-05 '이달의 소통 +30'으로 바뀜, 아래 36번) · 챌린지 인증 사진 1장 (2026-12-03 저녁) · 레슨 AI 교정(`POST /ai/feedback` kind fix · better, 하루 50번) · '같이 갈래요?' 알림 좋아요(`POST · DELETE /me/notifications/{id}/like`) · 지점 안내 협업 업체(`partners`) · 이벤트 상세 입금 계좌 · 문의 전화(`account` · `contact`) · `/me` 지점(`branches`) · 남의 프로필 배우는 언어 · 체험 상담 지점 전화(`branchPhone`) (2026-12-05) · 내 리워드 보상 아이템(`GET /me/rewards` · 받은 창은 2026-12-09부터 `GET /me/popups` · `POST /me/popups/dismiss` — 규칙은 app-hub · 밤 정산 지급) · 스파크 받은 기록(`/me/sparks/history`) · 이번 주 포인트 사유별(`/me/points` weekWays) · 스터디 맵 Lv.0 ~ 2 과 요약 · 과 콘텐츠(`/study-map/lessons/{setNumber}`) (2026-12-06) · 오늘 준비 중인 노트(`GET /me/pros-notes/preparing` — 옛 `/pros-notes/incoming` 자리) · 알림 상세(`GET /me/notifications/{id}`) · 알림 보낸 사람(`actor`) · 커뮤니티 글 좋아요 누른 사람(`/community/posts/{id}/likers`) · 번개 인사말(`PUT /hangouts/{id}/participants/me/greeting`) · 노트 반에 남긴 인사(보내기 `farewell`) · 노트 AI 예문(`questions[].examples`) · 남의 프로필 학습 현황(`stats`) · 팀 변경 · 지점 이동 '옮기기 전' 계획(`preMovePlan`) · 지점 이동 희망 팀(`targetCourseIds`) (2026-12-07) · 앱 튜토리얼(`/me` tutorials · `POST /me/tutorials/{kind}/complete`) · 지점 이동 HOLD 자동 홀딩 (2026-12-08) · 동아리 게시판 가입 전 미리보기(최신 글 2개) · 상세 `boardPostCount` · 가입 다시 보내기는 처음 결과 201 · `/me` pro = 수업 리더 배정 · 앱 버전 확인(`/client-version`) · 라운지 내 글 고치기 · 지우기(`PUT · DELETE /community/posts/{id}`) · 마이 리딩 팀(`leading`) · 스터디 종류(`study.kind`) · 알림 팝업 하나로(`GET /me/popups` · `POST /me/popups/dismiss` — 안 본 배지 · 배지 봄 · 보상 봄 · 반려 확인 API 대신) · 오늘 스터디는 끝 시각이 지나면 ENDED (2026-12-09)
- **거의 있음 (v1)**: 로그인 · `/me` · 출석(`/study`) · 커뮤니티 글 · 번개(`/hangouts`) · 동아리(`/clubs`) · 챌린지 개설 · 상세 · 인증(`/challenges`) · 수강 변경 · 연기 · 지점 이동
- **전부 새로**: 첫 화면 · 가입 마무리 · 닉네임 확인 · 사용 가이드, 학습 콘텐츠(Lv.3 · 4 · 일본어 · 상황 장면), 음성 · AI, 스토리, 여행 · 해외살이, 캐릭터 · 상점, 배지, 공지

## 역할 — 누가 부를 수 있나

계정 역할은 GET /me `role` = `guest · member · pro · manager · hq`, 모임 역할은 `viewerRole` (HOST · MEMBER — 동아리 코호스트는 두지 않아요, 2026-12-02).
`openapi.yaml` 맨 위 설명에 규칙을 모았고, API 마다 표시를 붙였어요:
- `x-roles`: 그 계정 역할만 (나머지 403 forbidden) · `x-roles-note`: 모임 역할(그 모임 HOST 등)도 되는 경우
- `x-demo-blocked: true`: 직원(manager · hq)의 **보여 주기 모드** (pro 는 2026-11-26부터 회원과 같아요) — 화면은 끝까지 열지만 신청 · 제출은 `403 demo_account`
- 표시 없음: 로그인한 누구나 (회원 전용은 guest 면 `403 member_only`)
- 프로 · 직원만 쓰는 새 API 14개는 '프로 · 직원' 태그 (`/staff/*` · `/manager/*`)

화면별로는 [`screens.md` 프로 · 직원](screens.md#staff), 화면 · 버튼까지 전체 표는 [`docs/pages/10-roles.md`](../pages/10-roles.md).

## 배포 전에 DB 에 적용할 것

운영 DB 는 `ddl-auto=validate` 라 아래 DDL 을 **배포 전에** 적용해야 서버가 떠요.

| 날짜 | 파일 (`backend/src/main/resources/db/`) | 내용 | 관련 API |
|---|---|---|---|
| 2026-11-26 | `migration-event-proposal-notify-hide.sql` | `event_proposals.hidden_at` 추가 · `member_notifications.type` 에 `EVENT_PROPOSAL_APPROVED` · `EVENT_PROPOSAL_REJECTED` | `POST /event-proposals/{id}/hide` · 제안 승인 · 반려 알림 · `GET /events` |
| 2026-11-27 | `migration-meeting-plan-changed-notify.sql` | `member_notifications.type` 에 `HANGOUT_PLAN_CHANGED` · `CLUB_MEETING_PLAN_CHANGED` | `PUT /hangouts/{id}` · 동아리 모임 수정 — 날짜 · 시간 · 장소가 바뀌면 참여자에게 알림 |
| 2026-11-27 | `migration-hangout-join-approval.sql` | `hangout_participants.status` 추가(기존 행은 APPROVED) · `member_notifications.type` 에 `HANGOUT_JOIN_REQUESTED` · `HANGOUT_JOIN_APPROVED` · `HANGOUT_JOIN_REJECTED` | 번개 참여 승인제 — `POST /hangouts/{id}/participants` · `/join-requests` |
| 2026-11-28 | `migration-hangout-reject-guard.sql` | `hangout_participants` 에 `reject_count` · `expires_at` · 상태 `EXPIRED` · 거절 기록 표 `hangout_join_rejections` · 알림 `HANGOUT_JOIN_EXPIRED` | 번개 거절 사유 필수 · 신청 자동 만료 · 재신청 1번 · app-hub 호스트 거절 현황 |
| 2026-11-30 | `migration-app-v2-follows.sql` | 팔로우 표 `mobile_user_follows` | `PUT · DELETE /members/{code}/follow` · 팔로잉/팔로워 목록 · 프로필 · 마이 follow 숫자 |
| 2026-11-30 | `migration-meet-saves.sql` | 찜 표 `meet_saves` (CLUB · HANGOUT · EVENT) | `PUT · DELETE /clubs · /hangouts · /events/{id}/save` · `GET /me/meets` SAVED |
| 2026-11-30 | `migration-club-plan-fields.sql` | `clubs` 에 요일 · 시작/끝 시각 · 시작일 · `join_scope` · 채팅방 공지 · 카드 · 동아리 사진 표 | `POST /clubs` · `/me/club-applications` · `GET /clubs/{id}` |
| 2026-11-30 | `migration-hangout-open-details.sql` | `hangouts` 에 끝 시각 · 상세 주소 · 카드 · 번개 사진 표 `hangout_photos` | `POST /hangouts` · `GET /hangouts/{id}` |
| 2026-11-30 | `migration-mobile-user-withdrawal.sql` | `mobile_users.withdrawn_at` | `DELETE /me` |
| 2026-11-30 | `migration-report-processing-sanctions.sql` | `user_reports` 처리 칸(resolved_at · close_memo) · 제재 표 `applied_sanctions` | `GET /me/reports` · `GET /me/sanctions` · app-hub 신고 처리 |
| 2026-11-30 | `migration-bug-report-check-comments.sql` | `faq_user_inquiries.kind` (INQUIRY · BUG_REPORT) · 확인 칸 · 댓글 표 | 1:1 문의 `kind` · 버그 보고 답변 알림 |
| 2026-12-01 | `migration-challenge-app-look.sql` | `challenges.verify_times_per_week` · `verify_cycle` 에 `PER_WEEK` · 카드(card_color · card_words · card_design) | `POST /challenges` (v2) · 챌린지 상세 |
| 2026-12-01 | `migration-club-chat-messages.sql` | 동아리 채팅 표 `club_chat_messages` | `GET · POST /clubs/{id}/chat-messages` |
| 2026-12-01 | `migration-hangout-vacancy-alerts.sql` | 빈자리 알림 표 `hangout_vacancy_alerts` · 알림 `HANGOUT_VACANCY_OPENED` (번개 후기는 DDL 없음) | `GET · PUT · DELETE /hangouts/{id}/vacancy-alert` |
| 2026-12-01 | `migration-textbook-quiz-speaking.sql` · `-look-find.sql` · `-my-story.sql` | 교재 퀴즈 세트 스피킹 · 30초 말하기 · AI 프리토킹 칸 · Look, Find & Choose · My Story (app-hub 교재) | `POST /ai-talks` 가 세트의 AI 프리토킹 첫 질문을 써요 |
| 2026-12-01 | `migration-textbook-quiz-level-content.sql` | `textbook_quiz_sets.level_content` (교재 퀴즈 세트 레벨별 모양 — Lv.0 basic · Lv.2 rolePlay · Lv.3 topic · Lv.4 debate) | app-hub 교재 퀴즈 세트 등록 · 수정 (앱 API 는 아직 안 읽음) |
| 2026-12-01 | `migration-approval-result-notifications.sql` | `member_notifications.type` 에 `CLUB_JOIN_APPROVED` · `COURSE_CHANGE_APPROVED/REJECTED` · `BRANCH_LINK_APPROVED/REJECTED` · `HOST_CERTIFICATION_APPROVED/REJECTED` (없으면 그 승인 · 반려가 롤백돼요) | `GET /me/notifications` · 푸시 |
| 2026-12-01 | `migration-pallolo-default-avatar.sql` | `pallolos.default_avatar_*_key` 5칸 (팔로로 기본 모습 아바타 이미지) | `POST /me/avatar` · `POST /onboarding` |
| 2026-12-01 | `migration-ai-talk.sql` | `ai_talk_sessions` · `ai_talk_messages` · AI 모델 용도 `AI_TALK` (speaking 다음에) | `/ai-talks` |
| 2026-12-02 | `migration-app-v2-points.sql` | 포인트 장부 표 `point_ledger_entries` (랭킹 점수 · 기존 회원은 0 부터) | `GET /ranking/members` · `/ranking/branches` · `GET /me/mypage` ranking |
| 2026-12-02 | `migration-challenge-join-no-approval.sql` | `challenges.join_mode` 삭제 · `challenge_memberships.status` 에서 PENDING · REJECTED 빼기 (정원 안 대기 신청은 참여로 확정) — 배포 직전에 | `POST /challenges/{id}/members` |
| 2026-12-02 | `migration-lounge-notifications.sql` | `club_meetings.meet_end_time` · `reminded_at` · `hangouts.reminded_at` · 알림 종류(동아리 모임 · 게시판 · 번개 · 챌린지) | `POST · PUT /clubs/{id}/meetings` · 시작 전 알림 · `GET /me/notifications` |
| 2026-12-02 | `migration-session-invite-notification.sql` | `member_notifications.type` 에 `SESSION_INVITE_RECEIVED` | `POST /me/courses/{courseId}/invites` |
| 2026-12-03 | `migration-pros-note-reactions.sql` | 노트 반응 — 받은 사람 행에 고마워요 · 스터디 일기 · 감사 인사 표 | `/me/pros-notes/{id}/diary · thanks · messages` · `/me/pros-notes/diaries` |
| 2026-12-03 | `migration-event-vacancy-alerts-reviews.sql` | `event_vacancy_alerts` · 알림 `EVENT_VACANCY_OPENED` · 댓글 판 `EVENT_REVIEW` | `/events/{id}/vacancy-alert` · `/events/{id}/reviews` |
| 2026-12-03 | `migration-app-v2-member-blocks.sql` | 차단 표 `mobile_user_blocks` | `PUT · DELETE /members/{code}/block` · `GET /me/blocks` · 라운지 목록 거르기 |
| 2026-12-03 | `migration-expression-note-source.sql` | 표현 노트 `fixed_sentence` · `source_kind` 등 (학습 화면 저장) | `POST /me/expressions` |
| 2026-12-03 | `migration-app-v2-learn-progress.sql` | 학습 진도 표 (교재 단계 · 장면 단계 · 도장 · 상자 · 마지막 단계) | `/me/progress/*` |
| 2026-12-03 | `migration-app-v2-preferences.sql` | 개인 설정 표 `mobile_app_preferences` | `GET · PATCH /me/preferences` |
| 2026-12-03 | `migration-app-v2-rewards.sql` | 포인트 장부 `target_type` 에 `SCENE_STEP` · `learn_textbook_steps.skipped` (learn-progress 다음에) | 단계 끝내기 · 건너뛰기 포인트 · `GET /me/points` |

이벤트 참여 신청 표(`event_applications`)는 따로 마이그레이션 파일이 없고 `schema.sql` 에만 있어요 — 배포 전에 같이 만들어 주세요.

enum `MODIFY` 는 `schema.sql` 기준 전체 값 목록이에요. 그사이 다른 작업이 값을 늘렸으면 `SHOW CREATE TABLE` 로 확인해 같이 넣어 주세요.

## 공통 약속 (지금 백엔드 방식 그대로)

- 오류: `{ "error": "snake_case", "message": "화면에 띄울 한국어" }` (`GlobalExceptionHandler`). 앱은 `error` 로만 분기
- 새 목록 API: `?cursor=&size=` → `{ rows, nextCursor }`. 있는 API는 지금 모양 그대로
- 시간 UTC ISO 8601 · 사진은 `POST /uploads/images/{purpose}` 먼저 (새 purpose 필요한 것은 설명에 적었어요). 앱은 HEIC 등 고른 사진을 진짜 JPEG(PNG 는 PNG)로 바꾸고 가로 1600 · 5MB 안으로 줄여 보내요 (`lib/upload-photo`)
- 포인트 · 스파크 · 랭킹 · 연속 학습 · 정원 · 자격은 **서버가 계산**. 앱이 지금 기기에서 하는 규칙을 각 API 설명에 옮겨 적었어요
- 공개 API(약관 · 체험 접수 · 첫 화면, `/public/api/v1`)는 그 API에만 `servers` 를 따로 달았어요. 체험 접수는 로그인 토큰이 있으면 같이 보내 계정과 이어요

## 백엔드가 정해 줘야 할 것 (큰 것만 — 나머지는 screens.md 각 화면의 '열린 질문')

1. **로그인**: 지금은 카카오 `authCode` 만. Apple · Google 추가할지 (iOS 심사), 이메일 로그인을 앱에 둘지 (휴대폰 번호 로그인 화면 · API 는 2026-12-02 앱 · 문서에서 뺐어요)
2. **출석**: 앱은 '입구 QR + 언어 고르기', 백엔드는 '테이블 QR + 코스'. 흐름 하나로 맞추기
3. **학습 콘텐츠**: `/materials`(PDF 교재 · 퀴즈 세트)와 앱의 과 콘텐츠(Lv.1~4 · 상황 장면)를 합칠지 따로 둘지. Lv.3 `liveFix` 는 정규식 · 함수라 JSON 형식(`LiveFixRule`)을 제안했고, 2개 규칙은 서버 `/ai/feedback` 로 옮겨야 해요
4. **음성 · AI**: 서버 음성 인식 · 발음 점수가 필요한지 (지금은 기기 인식), `/ai/talk` 동기 응답 · SSE 중 무엇으로
5. **표현함**: 백엔드는 'AI 교정 결과만 저장', 앱은 레슨 · 리스닝에서 바로 저장 → 바로 저장 허용
6. **동아리 · 챌린지**: 지점 · 지역에 묶을지 (앱은 지점별로 거름), 동아리 가입은 모두 신청 → 방장 승인으로 정함 (2026-11-30 · 바로 가입 `OPEN` 없음), 챌린지 개설은 만든 사람 지점의 매니저가 승인으로 정함 (2026-12-01), 챌린지 승인 대기(PENDING) 를 앱에서 어떻게 보여 줄지, 인증 빈도 · 사진 개수(백엔드 3 · 앱 10)
7. **이벤트 결제**: 입금 확인 없음 — 참가비는 정보, 계좌는 이벤트마다 지점 등록 (2026-12-07 결정). 남은 건 환불 규칙. 제안을 승인하면 서버에 이벤트(Event)가 생기지만 앱이 볼 이벤트 목록 · 상세 API(GET /events …)는 아직 없어요 — 그 모양을 이 문서의 new 대로 할지, 이벤트 포스터 사진 purpose 를 EVENT_PHOTO 로 같이 쓸지
8. **수강 변경 날짜**: 앱은 오늘 + 2주부터, 백엔드는 수업 변경 3일 · 연기 다음 날부터. 남은 변경 횟수를 하나로 셀지. 연기는 이제 최소 2주 · 금요일 휴무 · 사유 필수 · 돌아올 때 다른 팀(returnTeams) — 서버도 같은 검증을 할지 (2026-11-27)
9. **프로 노트**: 백엔드는 리더 질문 + AI 답, 앱은 태그 붙은 항목(표현 · 바로잡기 · 뜻 · 질문) + 프로 한마디 — 2026-12-07 서버에 예문(`questions[].examples`) · 반에 남긴 인사(`farewell`, 처음 보낼 때만)가 생겼어요. 남은 건 항목별 tag 를 서버가 따로 줄지(지금은 `questions[].type`)
10. **랭킹**: 지점 두 곳 회원의 포인트를 어느 지점에 셀지 — (2026-12-02 백엔드) 집계하는 시점의 소속 지점으로 묶고 여러 지점이면 각 지점에 더해요 · 우리 지점 칸은 지점 code 순 첫째. 이대로 정할지
11. **v1 → v2**: 새 앱은 `/app/api/v2` 만 불러요. 아직 v1 에만 있는 API(출석 · 라운지 · 번개 · 동아리 · 챌린지 · 수강 변경 등)를 v2 로 옮길 때 경로 · 모양을 이 문서대로 바꿀지, v1 모양 그대로 옮길지. v2 공지 목록은 `?cursor=&limit=` → `{items, nextCursor}` 라 새 목록 약속(`size` · `rows`)과 달라요 — 어느 쪽으로 맞출지
12. **동아리 만들기 승인**: 신청(PENDING) → 관리자 승인 · 거절을 서버 상태로 둘지, 내 신청 목록(`GET /me/club-applications`) · 닫기 · 활동 저조 경고(A33) 규칙
13. **역할**: `role` 값 이름(`pro` · `manager` · `hq`, 예전 `leader`), 보여 주기 모드 오류 코드(`demo_account`), 한 세션에 프로가 둘일 때
14. **모임 주소 보이기**: 문서는 지점 스텝도 자세한 주소를 본다고 했는데 백엔드(fa6eb088c)는 호스트 · 참여자(동아리는 멤버도)만 — 지점 스텝 예외를 둘지 (2026-11-27)
15. **꾸미기 상점**: v2 `GET /asset-catalog` 가 배경 · 효과 · 아이템의 그림 · 가격 · 보상 조건을 주니 `GET /avatar/items`(등급 · 시즌 잠김 · 판매 기간)를 따로 둘지. `GET /me/avatar` sparks 는 이제 `GET /me/sparks` 와 같은 잔액이에요 (2026-12-01) — 사고 저장하기(`POST /me/avatar/purchase`)는 아직 new
16. **남의 프로필 · 지난 신청 · 연기 못 하는 멤버십 (2026-11-28)**: GET /members/{code}/profile 에 함께 아는 멤버 · 역할 표시 · 차단 · 공개 범위를 넣을지 (지금은 앱 예시 값). 지난 신청(GET /me/change-requests/history)을 세 신청 표에서 합쳐 줄지 · 신청 글(txt)을 서버가 저장할지. CVVIP+ 처럼 연기가 없는 멤버십 · 사용 가능 기간(usableUntil)을 서버도 막을지 (DeferralForm blocked NOT_DEFERRABLE · USABLE_PERIOD_ENDED 제안)
17. **일본어 교재 (2026-11-29)**: 일본어 레벨 코드를 10 + 레벨(10 ~ 14)로 둘지, 언어 + 레벨 두 칸으로 나눌지. 콘텐츠 kind 를 문서처럼 jaKana · jaPattern · jaFree · jaDebate 로 할지 (앱 타입은 지금 kana · pattern · free · debate 라 영어 pattern · debate 와 겹쳐요). Lv.0.5 를 Lv.0 한 권 뒤에 이어 붙이는 것(0.5 의 1과 = 9과)을 서버도 같게 셀지
18. **구간 건너뛰기 레벨 테스트 (2026-11-29)**: 10문제 중 문장 만들기(build) · 영어로 말하기(shadow) 채점을 서버가 할지 — 말하기는 음성 인식 글(said)을 보내 서버가 비교할지, 앱이 채점해 맞음/틀림만 보낼지. 문제를 서버가 만들면 과 콘텐츠(Word Bank · 대화문 · 프리토킹)를 서버도 갖고 있어야 해요
19. **결제 내역 · 앱 버전 화면 없앰 (2026-11-30)**: 앱에서 결제하지 않아 결제 내역 화면 · 앱 버전 화면을 지웠어요. `GET /me/payments` · `POST /me/payments/{id}/receipt-email` · `GET /app-version` 은 출시 뒤 다시 열 때 쓰는 제안으로만 남겼어요 (개수에 그대로 셈) — 아예 문서에서 뺄지
20. **설정 약관 (2026-11-30)**: 앱 설정 › 약관 · 개인정보 처리방침이 `GET /onboarding` consents(현행 시행본)를 써서 `GET /public/api/v1/consents` · `/consents/{code}` · `/consents/{code}/versions` 를 지금 부르는 곳이 없어요 (개수에 그대로 셈). 가입을 마친 회원에게도 `GET /onboarding` 이 consents 를 늘 내려줄지 · 공개 약관 API 로 옮길지, 이전 버전 보기를 다시 열지
21. **라운지 번개 · 동아리 v2 (2026-11-28)**: 앱 번개 · 동아리 탭이 `GET /meet-lounge` · `GET /clubs/lounge` 로 바뀌어 예전 제안 `GET /lounge/map`(번개 · 동아리 지도 숫자) · `GET /hangouts?region=&date=` · `GET /clubs?category=&sort=` 의 라운지 쪽 쓰임이 없어졌어요 (개수에 그대로 셈 — 커뮤니티 지도에서 아직 `/lounge/map` 을 쓰는지 확인해서 뺄지). 지역 값은 한글 7곳 → 코드 18곳(`LoungeRegion` SEOUL …)으로 바꿨어요. `GET /clubs/lounge` 는 `page`(1부터) → `{rows, totalCount}` 라 새 목록 약속(cursor)과 달라요. 번개 모집 닫기는 `POST /hangouts/{id}/recruit/close`(되돌리기 없음)로 정해져 예전 `DELETE /hangouts/{id}/close` 는 뺐어요

22. **직원 역할 없앰 · 찜 · 이벤트 신청 (2026-11-30)**: 앱에서 직원(프로 · 매니저) 역할을 지워 일반 · 멤버십 유저만 남았어요 (지점 현황 화면 `app/branch/today.tsx` · 참여한 세션 시트 · 이벤트 바로 열기 없어짐). 그래서 '프로 · 직원' 태그 14개 · `GET /manager/branch/today` · `GET /me/pro-sessions` · `POST /events`(바로 열기) · `x-roles` · `x-demo-blocked` 표시는 지금 부르는 곳이 없어요 (개수에 그대로 셈) — 문서에서 뺄지, 직원 앱을 따로 둘지. 찜은 토글(`POST …/bookmark`) 대신 `PUT · DELETE …/save` 로 정해졌어요. 이벤트 신청은 본문 없이 바로 참여라 설문 · 빈자리 알림을 어떻게 붙일지(유료 입금 대기는 없음 — 2026-12-07 결정), 인사 지우기를 `DELETE` 로 따로 둘지(지금은 빈 값 PUT). 이용권 사용 내역 · 팔로우 목록은 `cursor · limit → {items, nextCursor}`, 신고 · 제재 · 지난 이벤트 · 저장함은 `page → {rows, totalCount}` 라 새 목록 약속(cursor · size → rows)과 달라요 (11번과 같이 정하기)

23. **v2 동아리 · 번개 · 출석 (2026-12-01)**: v2 동아리 게시판은 배열 하나예요 (category 필터 · 가입 인사 GREETING 은 12-03, 비멤버 미리보기 — 최신 글 2개 + 상세 boardPostCount — 는 12-09 에 생겼어요). 채팅은 웹소켓 없이 다시 받기 · `before → nextBefore`(새 목록 약속과 다름) · 채팅방 공지 · 입장 메시지 없음. 멤버 행은 `host` 하나라 코호스트(SUB_HOST) 표시가 없어요. 번개 후기는 `page → {rows, totalCount, reviewCount}`. 출석은 v2 에서 `/me/courses/{courseId}/pre-check-in`(본문 date) · `/me/sessions/{sessionId}/check-in`(qr 만, 자리는 서버 배정)으로 바뀌어 1번(출석 흐름)은 '테이블 QR' 쪽으로 정해진 것으로 볼지. 알림 설정이 `/me/notification-settings` 로 따로 나와 `/me/settings`(new)에는 공개 범위 · 하루 목표만 남았어요 — 그것도 따로 둘지. 프로 판정은 `/me` 의 `pro` 로 정해져 `role` 을 계속 둘지 (13번과 같이)

24. **스터디 맵 · 교재 퀴즈 세트 · 노트 쓰기 (2026-12-01)**: 홈 맵 과 목록이 `GET /study-map`(교재 · 퀴즈 세트)으로 정해져 3번(학습 콘텐츠)은 '퀴즈 세트 = 과' 쪽으로 기울었어요 — 세트에 레벨별 콘텐츠(`level_content`)가 들어가기 시작했으니 앱 과 콘텐츠(`GET /lessons/{id}` 제안)를 세트에서 내려줄지, 레벨 3 · 4 처럼 교재 id 가 곧 과인 경우 콘텐츠 열쇠를 무엇으로 할지. `GET /library/books`(책장 제안)는 일본어 · 라이브러리 섬에만 남아요. 노트 쓰기는 회원(리더)용 v2 `/me/…` 로 정해져 '프로 · 직원' 태그의 `/staff/pros-notes` 제안(태그 항목 · 마무리 인사)을 뺄지 (9번 · 22번과 같이)

25. **노트 쓰기 두 벌 (2026-12-01)**: ~~하나로 합칠지~~ → 2026-12-07 예전 화면(`write/[sessionId].tsx`) 삭제, 쓰기는 `app/me/notes/write.tsx`(`/pros-notes/*`) 하나. 예전 v2 API(`/me/sessions/{id}/pros-note` · `/me/pros-notes/*` 쓰기)는 서버에 그대로 두고 앱은 `GET /me/pros-notes/drafts` 만 씀. 자리 이동은 v1 `PUT /study/sessions/{id}/check-in/seat` 뿐이라 v2 출석(서버 배정)과 어떻게 맞출지, 보내기 예약 취소(`DELETE /pros-notes/{id}/send`)를 앱에 둘지

26. **장소 검색 (2026-12-01)**: 번개 · 이벤트 제안 장소가 카카오 검색(`GET /places?query=&page=`)으로 정해져, 이벤트 제안 폼 선택지 제안(`GET /events/form-options`)에서 장소 목록은 빠져요. 이벤트 제안(`POST /event-proposals`)에도 좌표(latitude · longitude) 칸을 둘지 (지금은 이름 · 주소만), 검색 결과가 `page → {places, last}` 라 새 목록 약속(cursor · size → rows)과 다른데 그대로 둘지 (11번과 같이)

27. **대표 카드 디자인 · Lv.4 복습 문장 (2026-12-01)**: 대표 카드(포스터) 디자인 · 색 · 분류 기본 포스터를 관리자 웹에서 관리하고 앱이 `GET /card-options`(new)로 받게 할지 — 경로 · 모양은 제안. 라운지 챌린지 목록에 카드마다 `card` 추가(`GET /challenges/lounge` x-gap). Lv.4 회차 콘텐츠에 복습 문장 `recall`(key 와 같은 순서)을 두고, 관리자 웹 회차 편집에서 AI 초안 → 운영자 확인으로 채울지 (pages/03-lesson.md · pages/05-challenge.md)

28. **Lv.4 복습 단계 id (2026-12-02)**: 복습 '편 바꾸기'(`swap`)가 'KEY EXPRESSIONS 다시 꺼내기'(`krecall`)로 바뀌었어요 (`StudyStepId` enum 고침). 이미 `swap` 으로 저장된 진행(`/me/progress/{lesson}/swap`)을 `krecall` 로 옮길지 · 버릴지

29. **스터디 맵 Lv.3 · 4 과 잇기 · 상황 맵 난이도 (2026-12-02)**: `GET /study-map` 교재에 앱 과 번호 `lessonNo` 를 실어 줄지(지금은 앱이 교재 제목으로 찾아요 — `existing` → `change`). 리스닝 룸 `GET /library/listen-items` 에 `quizLevel`(고른 난이도 미션 문장 먼저) 제안. 상황 맵 난이도가 언어별로 바뀌어(처음은 내 레벨) 이것을 서버(`/me` 설정)에 둘지

30. **라운지 고치기 · 추천 · 알림 (2026-12-02)**: 팔로우 추천 기준이 임시(내 팔로잉이 팔로우하는 사람 중 임의)라 겹치는 팔로잉 수 · 같은 지점 · 세션 · 동아리 순위 · 차단 빼기 · 숨긴 추천 저장을 언제 할지. 챌린지 참여 승인제를 없애 `CHALLENGE_JOIN_*` 알림 · app-hub 참여 승인 화면을 지울지. 동아리 요일 · 시간이 선택이 되어(모임마다 정함) 라운지 동아리 카드 · 상세의 '매주 ○요일' 표시를 무엇으로 채울지. 프로 노트에 온 고마워요 · 감사 인사 알림(`PROS_NOTE_THANKS` · `PROS_NOTE_MESSAGE`, 앱 가짜 서버만)을 서버 알림 종류로 만들지. 동아리 상세 '추천 동아리'는 `GET /clubs/lounge?category=&sort=REC` 첫 쪽에서 이 동아리를 빼고 3개 — 따로 API 를 둘지

31. **코호스트 없앰 · 이벤트 설문 (2026-12-02 저녁)**: 동아리 코호스트를 두지 않기로 해서 `PUT /clubs/{id}/staff` 제안을 뺐어요 — 예전 v1 모양 스키마(게시판 authorRole · 모임 참여자 role)에 남은 `SUB_HOST` 값도 지울지. 정기 모임 반복 일자(repeatDates)가 서버 · 앱에서 빠져 회차마다 하나씩 만들어요 — 여러 회차를 한 번에 만드는 것을 다시 둘지. 참여 후 설문(`GET · PUT /events/{id}/surveys…`)은 서버에 있는데 앱이 아직 안 불러요 — 상세 pendingSurveyCount 배지 · 답하기 화면을 언제 붙일지. 지점이 이벤트를 직접 열기 · 수정 · 마감 · 취소 · 삭제하는 것은 관리자 웹(`/branches/…/events`)에 생겨 앱 `POST /events`(바로 열기 제안, 22번)는 쓸 일이 없어졌어요 — 뺄지. 지점 진도 관리 API 도 관리자 웹 전용이라 이 문서에 넣지 않았어요

32. **자료 보기 · 상황 맵 난이도별 단어 (2026-12-03)**: 과 화면 자료 카드를 누르면 앱 안 자료 보기(`app/material.tsx`)가 쪽 그림(`LessonPdf.pages`, PDF 를 쪽마다 JPG 로 그린 것)을 보여 줘요 — 쪽 그림을 관리자 웹이 PDF 올릴 때 서버에서 만들지, 운영자가 따로 올릴지. 상황 장면 콘텐츠에 난이도별 KEY 표현 · Word Bank(`lvs` easy · mid · hard)가 생겼어요 — 관리자 웹 장면 편집에 난이도 세 칸을 둘지. 일본어 미션 카드 아래 작은 뜻(카드 글자 → 뜻 사전 924개)은 지금 앱에 든 사전이에요 — 장면 콘텐츠에 실어 줄지 앱에 둘지

33. **학습 진도 서버 저장 (2026-12-03)**: `/me/progress` 가 (교재 id, 퀴즈 세트 번호) · 장면 id 로 정해져 예전 제안의 진도 키('1:1:pat') · `?lesson=` · 화면 복원 snapshot · 단계 data(My Story 키워드 등) · 빠른 답 보너스(speed) · 짝 맞추기 · 상황 퀴즈 레벨별 최고 기록(best) · 상자 보상 내용은 서버에 없어요 — 기기에만 둘지 서버에 칸을 더할지. 건너뛰기 테스트 문제 받기(`GET /me/progress/skip-test`) · 퀘스트 성공 알리기(`POST /me/progress/events`)는 추후 업데이트로 보류(코드 삭제 2026-12-07). 보상 장부는 35번. 개인 설정이 `/me/preferences`(효과음 · 리스닝 · 함께 가자 쉬기)로 따로 나와 `/me/settings`(new)에는 공개 범위 · 하루 목표만 남았어요 — 이것도 preferences 로 합칠지. 차단 목록 · 일기 모아 보기는 `cursor · limit → {items, nextCursor, total(Count)}`, 이벤트 후기는 `page → {rows, totalCount}` (11번과 같이)

34. **동아리 가입 인사 (2026-12-03 저녁)**: 서버는 승인 대기 중인 신청에만 인사를 붙이고(`PUT /clubs/{id}/members/me/greeting`, 대기 중 아니면 409), 승인되면 게시판 GREETING 글로 옮겨요. 앱 club-home.tsx 멤버 줄의 '내 인사 고치기 · 지우기'(문서 `deleteClubGreeting` new)를 게시판 '가입 인사' 글 고치기 · 지우기로 대신할지, 멤버 목록에 인사를 실을지

35. **내 리워드 보상 (2026-12-04 · 서버 2026-12-06)**: 보상 규칙은 app-hub 보상 관리에서 정하고 밤 00:30 정산이 지급하는 것으로 정해졌어요 — `GET /me/rewards` 는 보상 아이템 목록이 되었고, 예전 제안 장부(`GET /me/rewards?currency=`)와 `GET /me/rewards/status` 는 `GET /me/sparks/history` · `GET /me/points` weekWays 로 바뀌어 뺐어요. 남은 것: 포인트 받은 기록(줄마다)이 필요하면 `/me/points/history` 를 따로 둘지 · 스파크 기록 reason 이 아직 `FIRST_POST`(앱 '이달의 소통') 이라 36번과 같이 이름을 바꿀지

36. **이달의 소통 스파크 (2026-12-05)**: 앱이 '게시판 첫 글 · 첫 인사 +20(한 사람 한 번)'을 '이달의 소통 +30(달마다 한 번)'으로 바꿨어요 — 그 달(KST) 라운지 글 · 동아리 게시판 글 · 가입 인사 · 댓글(라운지 · 동아리 · 모임) · 모임 · 이벤트 후기 · 프로 노트 고마워요 중 처음 하나 (멱등키 `talk:{memberId}:{YYYY-MM}`). 서버 `SparkEarnRules.FIRST_POST` · `SparkReason.FIRST_POST` 를 바꾸고 댓글 · 후기 · 고마워요 쓰기 응답에 `sparks` 를 더해야 해요(change 9개). 정할 것: 답글도 치는지 · 지운 글/댓글이면 회수하는지 · 고마워요를 끄면 회수하는지(문서는 안 함) · 챌린지 인증 댓글도 넣을지(앱은 안 넣음) · 장부 type 을 `post` 그대로 둘지 `talk` 로 새로 둘지

37. **AI 교정 · 이벤트 문의 (2026-12-05)**: `POST /ai/feedback` 이 v2 에 생겼지만 kind fix · better 만 받아요 — split · upgrade · debate-score · sharpness · journal · chal 도 서버로 옮길지, 계속 앱 규칙으로 둘지 정해 주세요 (text 최대 길이도 서버 1000 · 문서 2000). 이벤트 상세 `contact` 는 서버가 {phone, hours} 만 줘요 — 문서 `EventContact` 의 orgName · managerName 을 뺄지 서버가 더할지 정해 주세요.

38. **옮기기 전 계획 · 번개 인사 (2026-12-07)**: 팀 변경 · 지점 이동 신청의 `preMovePlan`(KEEP · HOLD)은 서버가 참고용으로 저장만 해요 — HOLD(홀딩)를 승인 때 자동으로 연기 처리할지, 계속 직원이 손으로 할지 → 2026-12-08 지점 이동은 최종 승인 때 이동일 전날까지 자동 홀딩으로 정해졌어요 · 팀 변경 HOLD 도 자동으로 할지는 남았어요. 번개 인사 지우기는 동아리 · 이벤트처럼 빈 글 PUT 이라 `DELETE …/participants/me/greeting`(new)를 뺄지.

39. **앱 튜토리얼 (2026-12-08)**: 처음 사용 가이드 · 멤버 가이드가 `GET /me` tutorials + `POST /me/tutorials/{kind}/complete`(계정 기록)로 정해졌고 내용은 앱에 들어 있어요 — 관리자가 판을 게시하는 사용 가이드 제안(`GET /me/guide` · `POST /me/guide/views` · `/admin/guides`, new 2개)을 뺄지, 나중에 다시 보여 주기용으로 남길지

## 앱 쪽에서 맞출 것 (프론트 할 일 — 참고)

- `api/errors.ts` 의 `{code,message}` → `{error,message}`, `api/client.ts` 의 `Page {items,nextCursor}` → `{rows,nextCursor}`
- 로그인 `/auth/login/:provider` → `POST /auth/login`, `isNewMember` → `GET /me` 의 `needsOnboarding`. 온보딩 화면(약관 → 닉네임) 새로 만들기
- 닉네임 · 소개는 v2 `PATCH /me` 로 정해졌어요 (2026-12-01 — 예전 제안 `PATCH /me/profile` 대신)
- 가입 끝내기는 `POST /onboarding` (palloloCode · path · member/trial/app 블록) · 지점 연동 반려는 `GET /me/branch-summary` + 반려 팝업 `GET /me/popups` · `POST /me/popups/dismiss` (2026-12-09, 옛 acknowledge 대신) (붙임 끝)

## 고치는 법

API 모양이 바뀌면 `openapi.yaml` 을 먼저 고치고 `npx -y @redocly/cli@1.34.0 lint docs/api/openapi.yaml` 로 확인해요.
화면이 바뀌면 `screens.md` 의 그 화면 표도 같이 고쳐요.
