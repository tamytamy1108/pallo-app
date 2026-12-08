# 앱의 API 층 (`mobile/src/api`) · 옮기기 체크리스트

서버가 아직 없어서 모든 API 함수는 **가짜 데이터(mock)** 를 돌려줘요. 서버가 생기면 설정 한 줄만 바꾸면 같은 함수가 진짜 서버에 요청해요.
화면은 `data/*.ts` 를 직접 읽지 않고, `api/` 함수 → TanStack Query 를 거쳐서 받아요.

## 구조

| 파일 | 하는 일 |
|---|---|
| `api/config.ts` | 어느 서버(dev · staging · prod)인지, mock 을 쓸지. `app.json › expo.extra.api` 와 `.env` 의 `EXPO_PUBLIC_API_ENV` · `EXPO_PUBLIC_API_MOCK` |
| `api/client.ts` | 공용 `@academy/api-client` 의 `createHttpClient` 로 만든 `http`. 주소 = 오리진 + `/app/api/v2`, 토큰 붙이기, 401 이면 `/auth/refresh` 한 번(동시 401 도 한 번) → 원 요청 재시도, 15초 시간 초과. 목록 모양 `Page<T>` |
| `api/errors.ts` | 공용 `ApiError { code, message, status }`(code = 서버 `error`) · `apiErrorMessage(e)` · `isNotFound(e)`(404) 를 화면에 내보내요 |
| `api/token.ts` | 공용 `tokenStorage` 에 꽂는 저장소 (메모리 + 폰: expo-secure-store · 웹 미리보기: localStorage `pallo-tokens`). 시작 때 `hydrateTokens()` |
| `api/mock.ts` | 가짜 응답 · 늦추기 · 실패시키기 |
| `api/auth.ts` · `me.ts` · `home.ts` · `learn.ts` | API 하나 = 함수 하나 (번호는 `api-inventory.md` · `api-additions.md`) |
| `api/queries.ts` | 화면이 쓰는 Query 키 · 옵션 (`meQuery()`, `noticesQuery()` …) |
| `api/query-client.ts` | QueryClient 하나 · 앱으로 돌아오면 다시 받기 |
| `api/session.tsx` | 로그인 상태 `useSession()` = `restoring` · `signedOut` · `signedIn { needsOnboarding }` · `error { retry }` (토큰 유무 + `/me`). 토큰이 사라지면 캐시를 비우고, 받은 `/me` 를 `state/me` 에 넣어요. 가입 끝내기 `useCompleteOnboarding()` |
| `api/provider.tsx` | `ApiProvider` (app/_layout.tsx) = QueryClientProvider + SessionProvider |

## 화면에서 쓰는 법

```tsx
const { data, isPending, isError, error, refetch } = useQuery(noticesQuery());
if (isPending) return <LoadingState />;
if (isError) return <ErrorState message={apiErrorMessage(error)} onRetry={() => refetch()} />;
if (data.items.length === 0) return <EmptyState title="아직 공지가 없어요." />;
```

## 로그인 상태와 화면 묶음

`app/_layout.tsx` 가 `useSession()` 으로 화면 묶음(그룹 폴더, 주소엔 안 나와요)을 열고 닫아요 (`Stack.Protected`). 화면은 로그인 · 로그아웃 뒤에 직접 이동하지 않아요 — 토큰을 저장하거나 지우면 상태가 바뀌고 알맞은 첫 화면으로 가요.

| 묶음 | 열리는 때 | 첫 화면 |
|---|---|---|
| `(auth)` | 로그아웃 | `/` |
| `(onboarding)` | 로그인 · 가입 전 | `/onboarding/terms` |
| `(app)` | 로그인 · 가입 끝 | `/` (탭) |
| `(link)` | 로그인 (가입 중 · 뒤 모두) | — |

- 막힌 화면을 열면 지금 상태의 첫 화면으로 보내요 (`redirectTo`). guest 는 없어요
- `/me` 가 인터넷 · 서버 오류로 실패하면 로그아웃시키지 않고 다시 시도 화면
- 가입 끝 여부는 서버 `/me` 의 `needsOnboarding` (mock 은 기기에 저장한 `onboarding.done`). v2 가입 완료 API 는 아직 없어요

바꾸는 요청은 `useMutation` → 성공하면 관련 Query 를 다시 받아요 (`queryClient.invalidateQueries({ queryKey: queryKeys.me })`).

## 확인하는 법 (웹 미리보기 주소 뒤에)

- `?mockDelay=1500` — 모든 가짜 응답을 1.5초 늦게 (불러오는 중 화면)
- `?mockFail=notices` — 그 API 만 오류 (오류 화면 · 다시 시도). 여러 개는 `,` · 전부는 `all`
- 이름은 각 api 함수의 `mock('이름', …)` 첫 글자 (`me` · `notices` · `notice` · `loungeHighlights` · `popups` · `sessionsToday` · `rsvp` · `attendance` · `login` · `maps` · `books` · `lesson` …)

## 서버가 생기면

1. `app.json › expo.extra.api.baseUrls` 에 dev · staging · prod **오리진**만 (예: `https://api.example.com`). 경로 접두사 `/app/api/v2` 는 `client.ts` 의 `APP_API_PREFIX` 가 붙여요 (옛 앱의 `/app/api/v1` 과 따로 가요. 백엔드에 v2 접두사가 생기면 그 값과 같아야 해요)
2. `.env.local` 에 `EXPO_PUBLIC_API_MOCK=0` (또는 `app.json` 의 `mock: false`) — 이것만으로 모든 함수가 `http.*` 쪽으로 가요
3. 응답 타입을 OpenAPI 에서 만든 타입으로 바꾸기 (B2) — 지금은 `data/*.ts` 의 타입을 그대로 써요
4. 토큰 갱신: 됐어요 (`client.ts` `refreshSession`, 우리 백엔드 `POST /auth/refresh` = access 15분 · refresh 30일). 갱신까지 실패하면 토큰을 지우고, 로그인 상태가 `signedOut` 이 돼 첫 화면으로 가요
5. `expo-secure-store` 는 네이티브 모듈이라 폰에서 보려면 **개발 빌드를 다시** 만들어야 해요 (`npx expo run:ios` 또는 `eas build --profile development`)

## 옮기기 체크리스트

순서는 backend-kickoff 3번(로그인 · /me → 홈 · 출석 → 학습 → 라운지 · 이벤트 · 마이)과 같아요.
✅ 옮김 · ◐ api 함수만 있음(화면은 아직 data 직접) · ☐ 아직

### 1. 로그인 · /me (1 ~ 7)

- ✅ 1 로그인 — `app/(auth)/index.tsx` · `(auth)/login/index.tsx` → `loginWithProvider` (useMutation) → 토큰 저장 → 로그인 상태가 `/me` 를 받아 가입 · 홈으로
- ✅ 3 `/me` — `api/session.tsx` 가 받아서 로그인 상태를 정하고 `state/me` 에 넣어요. 실패하면 다시 시도 화면
- ◐ 4 `PATCH /me` · 5 로그인 수단 연결 · 6 탈퇴 — `api/me.ts` 함수만. 설정 화면(`app/(app)/me/settings/*`, `me/delete.tsx`)은 아직 (로그아웃 버튼 · 탈퇴 끝 `처음으로` 는 `logout()`)
- ☐ 7 `/members/:id` — `app/me/profile/[id].tsx`
- ✅ 로그인 안 했으면 `/`, 가입 전이면 가입 화면으로 (`api/session.tsx` + `Stack.Protected`) · 로그아웃 = `logout()` (캐시 비우기는 로그인 상태가)
- ☐ 가입 완료 API (v2) — 지금은 mock 만

### 2. 홈 · 출석 (8 ~ 15)

- ◐ 8 오늘 세션 — `fetchTodaySessions` 있음. 출석 카드(`session-card.tsx` · `attendance.ts`)는 아직 `data/home.ts` 의 `SLOTS` 를 직접 읽어요 → 규칙 함수가 slots 를 인자로 받게 바꿔야 해요
- ✅ 9 사전 출석 — 홈 `rsvp` useMutation
- ✅ 10 QR 출석 — 홈 `attendance` useMutation (응답 `points` · `weekCount` 는 아직 화면에 안 씀)
- ☐ 11 이번 주 진도 — `data/mock.ts` `MY_BOOK.weekLessons`
- ✅ 12 공지 — 홈 Notice board 띠(`limit=3`) · 공지 목록 · 공지 상세 (없는 공지 = `NOT_FOUND`)
- ☐ 12 설정 › 공지사항 (`app/me/settings/notices.tsx`) — 아직 `NOTICES` 직접
- ◐ 13 · 14 알림함 · 읽음 — 함수만. `app/notifications.tsx` · `noti-state.ts`(종 빨간 점)는 아직
- ✅ 15 라운지 미리보기 — `LoungePreview`
- ✅ A1 시작 팝업 — `LaunchPopup` (‘오늘은 그만 보기’ 저장 `POST /popups/:id/dismiss` 는 아직)

받기 전 · 실패 · 0개일 때: 공지 띠 · 라운지 미리보기 · 팝업은 **칸을 그리지 않아요** (홈의 다른 칸은 그대로). 프로토타입에 정해진 모양이 생기면 맞춰요.

### 3. 학습 (16 ~ 30)

- ✅ 16 상황 맵 · 장면 콘텐츠 — **서버에 묻지 않고 늘 앱에 든 값** (2026-12-06 결정: 바뀌지 않는 콘텐츠). `situationMapsQuery()` · `sceneContentQuery()` 는 그대로 쓰고, `fetchSituationMaps` · `fetchSceneContent` 가 `data/maps` · `data/situation-content` 를 돌려줘요. 서버는 장면을 깼을 때 보상(진도 · 스탬프 — `api/learn-progress`)만 받아요
- ✅ 17 책장 · 과 목록 — `bookShelfQuery()`. 책장 틀(교재 이름 · 표지 · 단계 · 차례)은 앱에 든 `BOOKS`, **영어 Lv.0 ~ 2 과 목록 · 요약은 서버** `GET /study-map?language=&level=` 의 `units[].summary` (레벨 셋을 한 번에, `mergeServerLessons`). 서버에 있는 과만 열리고 차례에만 있는 과는 커밍순. Lv.3 · 4 · 일본어는 아직 앱에 든 값
- ✅ 18 과 콘텐츠 — 영어 Lv.0 ~ 2 는 **서버** `GET /study-map/lessons/:setNumber?language=&level=` (콘솔 교재 퀴즈 세트 전체, 콘솔 상세와 같은 모양) → `api/study-lesson` 이 `Lesson0` · `LessonData` 로 바꿔요. 콘솔에 칸이 없는 것(워밍업 질문 뜻 · 예시 답, Bank 짝 맞추기 뜻, 프리토킹 연습 대본, Lv.0 우리말 제목)은 비우고, 패턴 · 미션 정규식은 형광펜 · 미션 낱말로 만들어요. 스피킹 퀴즈는 콘솔에 등록한 문항(없으면 패턴 예문 · Bank). Lv.3 · 4 (`fetchUnit34`) · 일본어(`fetchJaLesson`)는 서버 콘텐츠가 아직 없어 앱에 든 값. 없는 과 = `NOT_FOUND` → '준비 중'
- ✅ 홈 스터디 맵 과 목록 — `useStudyMapUnits(lv)` (`api/use-study-map.ts`) → `GET /study-map?language=ENGLISH&level=` (백엔드 `MobileStudyMapController`, 콘솔 교재 · 퀴즈 세트 · 앱 공개만). 레벨 0 ~ 2 = 그 레벨 교재 한 권의 세트(과 = 세트 번호), 3 · 4 = 최근 등록 교재 10권(교재마다 세트 하나 · 과 = 교재 id · 최신이 1회). 레벨 5 · 일본어는 아직 없어요(일본어 맵은 앱에 든 목록). 정류장(단계) · 진도 · 이번 주 진도 · 보상 상자는 아직 앱 값
- 미리 받기는 없어요 (화면이 열릴 때 받아요). 교재 · 맵 · 과 콘텐츠는 10분 동안 다시 받지 않아요
- ☐ 19 · 20 · 21 진도 · 저장 · 완료 — `state/progress.ts` · 포인트 장부(`state/ledger.ts`)와 같이 옮겨요 (다음 차례)
- ☐ 22 건너뛰기 테스트 · A5 문제 받기
- ☐ 23 · 26 · 27 · 28 답변 저장 · 음성 · AI — 엔진 정해지면 (Q-T4)
- ☐ 24 · 25 리스닝 문장 · 음원 — 리스닝 룸 문장은 아직 앱에 든 값 (`listenItemsOf` · `localSceneListenItems`)
- ☐ 29 표현함 — `state/expressions.ts`
- ☐ 30 설정 — `state/learn-prefs.ts` (A17 결정 먼저)

### 4. 라운지 · 이벤트 · 챌린지 · 마이 (31 ~ 96)

- ☐ 전부. 순서 제안: 31 랭킹 · 32 마이 숫자 · 33 배지 → 86 이벤트 목록 · 상세 → 49 라운지 피드 → 79 챌린지 → 나머지

## 기기 저장 (서버가 생기기 전까지)

내 기록은 모두 기기에 남아서 앱을 껐다 켜도 이어져요 — `createStore(초기값, { persist: { key } })` (`lib/store.ts` · `lib/device-storage.ts`).
폰은 문서 폴더 `pallo/<key>.json`, 웹 미리보기는 localStorage `pallo-<key>` — 폰과 웹이 같은 키 · 같은 모양으로 저장해요. 회원 탈퇴 · 마이 맨 아래 개발용 버튼이 `clearSavedData()` 로 모두 지워요.

| key | 무엇 | 서버가 생기면 |
|---|---|---|
| `me` · `ledger` | 내 정보 · 포인트 · 스파크 장부 (이번 주 포인트는 주가 바뀌면 0) | 3 `/me` · 장부 API |
| `progress` · `progress-snaps` · `step-data` · `today-goal` · `scene` · `lesson34-answers` | 진도 · 이어서 하기 · 오늘 목표 · 상황 퀴즈 · Lv.3·4 내 답 | 19 · 20 · 21 · 23 |
| `expressions` · `avatar` | 표현함 · 꾸미기 | 29 · 34 · 36 |
| `attendance` | 오늘 사전 출석 · 출석 (날이 바뀌면 처음부터) · 이번 주 횟수 | 8 · 9 · 10 |
| `settings` · `logins` · `asks` · `level-request` · `change-request` · `pro-notes` · `notice-read` · `noti-read` · `notice-dot` | 마이 B · 알림 · 공지 읽음 | 30 · 13 · 14 · 39 · 44 · 45 · 46 · 94 |
| `lounge` · `meets` · `challenges` · `blocks` · `my-reports` | 라운지 · 번개 · 동아리 · 이벤트 · 챌린지 · 차단 · 신고 (라운지 예시 글은 저장하지 않고 내가 바꾼 것만) | 49 ~ 92 |
| `sound` · `listen-prefs` · `learn-prefs` · `library` · `stage-line` · `popup-hidden` | 기기 설정 · 화면 기억 | 기기에 그대로 둬도 돼요 (A17) |

- 저장 모양을 바꾸면 `persist.version` 을 올려요 → 예전 저장은 버리고 처음 값으로 시작해요
- 레슨 · 스피킹 퀴즈 · 상황 퀴즈는 문제를 넘길 때마다 멈춘 곳을 남겨요 → '그만하기' 없이 앱이 꺼져도(쓸어 닫기 · 시스템 종료) 이어서 해요
- Lv.3·4 '그만둔 곳'의 문제 목록은 함수가 들어 있어 못 남겨요 → 다시 켜면 처음 목록에서 멈춘 번호부터
- 내 기록은 아니지만 3D 지도 텍스처 그림도 기억해요 (`components/library/world/texture-cache.ts`): 메모리 72MB · 폰 캐시 폴더 `pallo-tex-v<판>/` 96MB 까지 (가벼운 폰은 24 · 32MB), 운영체제가 비워도 다시 칠하면 돼요. soft-canvas 칠하는 결과가 바뀌면 `VER` 를 올려요
- 처음 들어올 때는 3D 지도를 만드는 동안 빈 지도 판에 도는 표시를 띄우고, 3D 가 그려지면 바로 보여 줘요 (3D 는 인트로 없이 시작). 늦어도 3D 를 찍은 사진판은 쓰지 않아요 (2026-12-08 사용자 요청 · 사진판 파일은 지웠어요). 그리기 판이 30초 넘게 끝내 안 오는 기기(GL 이 안 됨)만 그린 2D 지도로
- 맵을 바꿀 때(`library-world.tsx`)는 프로토타입처럼 새 3D 가 인트로(옆으로 0.42 라디안 돌며 0.78 → 1 배, 0.38초 · 시계로 세요)와 함께 0.2초 동안 떠요. 그동안 아래 지도는 그리기를 멈춰요. 바로 바뀌게 지금 지도가 다 뜬 뒤 한 번에 갈 수 있는 지도를 다음에 누를 것 같은 것부터(스터디 맵에서는 상황 맵 탭의 맵 · 상황 맵에서는 옆 맵 → 스터디 맵) 하나씩 이어서 미리 만들어 숨겨 둬요(그리기 멈춤 · 메모리가 적은 폰은 두 장만). 한 장 만드는 동안 JS 가 0.3~1.3초 멈춰서, 미리 만들 지도가 남은 동안 보이는 지도는 첫 장면 그대로 멈춰 있다가 다 만들면 움직여요 (처음 들어올 때 2초 남짓 · 사이사이 움직이면 뚝뚝 끊겨 보여서). 움직임 시계는 프레임 사이에 0.05초까지만 흘러서 잠깐 멈춰도 건너뛰지 않아요. 아직 안 만든 지도면 그려질 때까지 앞 지도가 그대로 있고(위에 도는 표시), 그려지는 순간 인트로와 함께 떠요
- 간판 글자는 soft-canvas 가 글꼴 모양(`world/glyph-data.json` · Lexend · DM Serif Display, OFL)을 경로로 칠해요. 새 글자(한글 등)가 필요하면 글꼴에서 모양을 다시 뽑아요

## 지켜야 할 것

- 화면 모양은 바꾸지 않아요. 데이터를 받는 곳만 바꿔요 (앱 = 프로토타입)
- Query 키는 `queries.ts` 에서만 만들어요
- 오류 문구는 서버 `message` 를 그대로, 화면 분기는 `code` 로
- 큰 교재 데이터는 쓸 때 불러와요 (2026-12-08 · 앱 켜기가 느려서): 일본어 스터디 맵 과 콘텐츠(`data/ja/levels.ts` 의 `all()` · 책장 `JA_LEVELS[].lessons` 는 처음 읽을 때 만들어요), 상황 맵 장면 콘텐츠(`situation-content` · `situation.ts` · `staff-looks.ts` · `api/learn.ts`), 일본어 뜻 표(`ja-gloss-scenes.json`), 읽기 사전(`scene-yomi`). 이 파일들은 홈 · 진도 동기화가 앱을 켤 때 거쳐 가서, 맨 위에서 `import` 하면 첫 화면 전에 다 실행돼요(켤 때 실행되는 코드 8.6MB → 4.4MB). 새로 쓸 때도 값은 함수 안에서 `require(...) as typeof import(...)` 로, 타입만 필요하면 `import type` 으로 써요
- 앱을 켤 때 서버 왕복을 줄여요 (2026-12-09 · 홈 첫 화면): 학습 진도 `GET /me/progress` 는 로그인 상태(`session.tsx`)가 `/me` 와 같이 미리 받아요(`learnProgressQuery` · 진도 동기화는 받아 둔 값을 써요). `/me` 뒤에 보내면 홈이 뜰 때 한꺼번에 나가는 요청 10여 개와 줄을 서요 — 안드로이드는 한 서버에 동시에 5개까지만 보내요. 홈 첫 화면이 기다리는 요청은 이렇게 앞으로 당기고, 첫 화면 밖(라운지 미리보기 등)은 뒤로 미뤄요
- 끝난 access 토큰(JWT `exp` · 30초 여유)은 없는 것으로 알려서(`client.ts` `hasAccessToken` · `token.ts` `accessTokenFresh`) 첫 요청 전에 갱신부터 해요 — 15분 넘게 지나 켜면 `/me` 가 401 로 한 번 거절된 뒤에야 갱신하던 왕복이 줄어요. 읽을 수 없는 토큰(가짜 서버)은 그대로 보내요
