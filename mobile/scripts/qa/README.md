# 화면 시나리오 테스트 (scripts/qa)

폰 크기 웹 앱(또는 Storybook 스토리)을 헤드리스 Chrome 으로 열어 사람처럼 누르고 넘기며 확인해요. 새 의존성은 없어요 (Node 22+ · 설치된 Chrome).

## 돌리기

1. 앱 웹 서버 (가짜 서버 · `?who=` 로 사람 바꾸기)
   ```bash
   EXPO_PUBLIC_DEV_PROFILE=linked npx expo start --web --port 8147
   ```
2. 스토리를 쓰는 시나리오(`story-*` · 일부 `agreed-*`)가 있으면 Storybook
   ```bash
   npm run storybook -- -p 6087
   ```
3. 시나리오
   ```bash
   npm run qa                      # 전부 (144번, 약 40분)
   npm run qa -- persona flow      # id 가 이 글자로 시작하는 것만
   npm run qa -- --list            # 목록
   ```
   환경 변수: `QA_APP_URL` · `QA_STORYBOOK_URL` · `QA_OUT`(스크린샷 폴더, 기본 `qa-shots`) · `QA_WIDTHS=360,430` · `QA_CONCURRENCY` · `QA_HEADFUL=1`

실패가 있으면 종료 코드 1이고, 시나리오 × 폭마다 이유와 스크린샷이 남아요.

## 시나리오 종류 (`scenarios.mjs`)

| id 앞부분 | 무엇을 봐요 |
|---|---|
| `lounge-*` · `story-*` · `my-*` | 폰 테스트에서 찾은 칸 크기 · 잘린 글자 (360 · 390 · 430) |
| `sweep-*` | 사람 9명 × 홈 · 마이 · 라운지 4탭 — 끝까지 넘기며 공통 검사 + 스크린샷 |
| `persona-<사람>-<탭>` | 그 사람에게 보여야 할 칸 · 보이면 안 되는 칸 (비회원 · 체험 예약 · 연동 확인 중 · 연동 안 됨 · 회원 · 멤버십 둘 · 프로+회원 · 프로 · 서포터 스텝) |
| `flow-*` | 누르면 맞는 곳으로 가는지 (연동 요청 · 다시 요청 · 체험 예약 시트 · 회원 안내 · 참여 · 찜 · 지점 고르기 · 설정 · 알림 · 탭 다섯 개 …) |
| `agreed-*` | 함께 정한 규칙이 다시 깨지지 않았는지 (숨긴 기능 · 커밍순 · Lv.N · 노트에 AI 표시 없음 · 챌린지 카드 프로필) |
| `sitmap-*` | 라이브러리 상황 맵 (영어 · 일본어 맵 8개): 지도 · 퀘스트 목록 · 아래 카드가 탭 바에 안 가림 · 시작 창 → 퀘스트 · 퀘스트 화면 64개 · 단계 첫 화면 × 초급 중급 고급 · 커밍순 칩 · 비회원 잠김 (212개 · 데이터는 jest `sitmap-scenarios.test.ts`) |

공통 검사(`BASIC`): 버튼 글자 안 잘림 · 화면 밖으로 안 삐짐 · 그림 다 뜸 · 버튼 안 버튼 없음 · 빨간 에러 없음.

## 새 시나리오 더하기

UI 버그를 고칠 때마다 시나리오를 하나 더해요. 실제 서버처럼 값이 빠진 경우는 스토리로(`story`), 사람마다 다른 경우는 `who` 로.

```js
{
  id: 'flow-예시',
  title: '누가 · 무엇을 누르면 · 무엇이 보여요',
  who: 'linked',                 // 사람 (lib/dev-profile)
  path: '/lounge',               // 또는 story: 'challenge-challengetab--default'
  widths: [360, 390, 430],
  steps: [['tap', '만들기'], ['wait', 900], ['shot', 'sheet']],
  expect: [['sameSize', 'create-tile-', { dim: 'wh' }], ...BASIC],
}
```

단계 · 검사 종류는 `scenarios.mjs` 맨 위 설명에 있어요 (`['js', 식]` 단계: 예 `localStorage.clear()` 로 처음 연 사람처럼). 칸을 재야 하면 컴포넌트에 `testID` 를 달아요 (웹에서 `data-testid`).

## 알아 둘 것

- 웹은 `adjustsFontSizeToFit` 이 안 돼요 → 칸에 맞춰 줄이는 글자는 `components/ui/fit-text` 의 `FitText`.
- 글꼴이 늦게 와서 러너가 `document.fonts` 를 기다린 뒤 검사해요.
- 홈 공지 팝업은 저절로 닫아요 (팝업을 볼 때는 `autoDismiss: false`).
- 일꾼마다 Chrome 을 따로 띄워요 (한 Chrome 의 뒤쪽 탭은 그리기를 멈춰 누르기가 안 끝나요).
- 한글 입력은 자판처럼 조합해서 쳐요 (Chrome IME 명령): `['ime', 칸 이름, '아침\n운동']` 은 한 칸에, `['imeAll', { allowFilter: [한글 안 받는 칸] }]` 은 화면에 보이는 글 칸 전부에 '아침' 을 쳐서 '앞 글 + 아침' 인지 봐요 (`ime-*` 시나리오 · `QA_IME_LOG=1` 이면 쳐 본 칸 이름을 보여 줘요). 사진을 골라야 나오는 칸은 `['pickFile', '앨범에서 고르기']` 로 웹 파일 창을 가로채 앱 그림 파일을 넣어요 (`ime-compose`). 일본어는 `{ lang: 'ja' }` 로 로마자 자판처럼 쳐요 (asagohan → あさごはん → 朝ご飯 · `imeja-*`). 읽기(가나)가 변환한 한자보다 길어서, 글자 수 한도를 손으로 재는 칸은 읽기를 잘라 변환을 막을 수 있어요 (카드 문구 · 말풍선 · 2026-12-07). 치는 중에 글을 바꾸는 칸은 'ㅇ' 이 따로 남아요 (챌린지 소개 '• ㅇ아침' · 2026-12-07).
