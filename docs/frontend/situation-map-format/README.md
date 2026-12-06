# 상황 맵 양식 기준

새 언어 상황 맵을 만들 때 맞춰 보는 기준표예요. 영어 · 일본어가 단계마다 문제를 어떻게 내는지, 틀렸을 때 · 대답한 뒤 · 끝 화면에 무엇이 나오는지를 실제 화면으로 나란히 놓았어요. 언어마다 정할 칸 · 채울 데이터 · 코드 손댈 곳도 함께 있어요.

- 보기: 이 폴더에서 `python3 -m http.server` 를 띄우고 `index.html` 을 열어요 (같은 폴더의 `format.json` · `rules.json` · 그림을 불러요)
- 온라인: https://claude.ai/artifact/1psPMQjLSNHWaL15Dg9ZJf
- 글 고치기: `format.json` (순서 · 입구 · 공통 · 언어별 칸 · 데이터 · 코드 · 남은 것), `rules.json` (단계별 · 레벨별 화면 규칙)
- 그림 이름: `<언어>-<레벨>-<단계>[-<문제 종류>]-<before|wrong|after|hint|select>.png` · 끝 화면 `<언어>-<단계>-end.png`
- 화면 다시 찍기: 헤드리스 크롬 390×844 @2x → 높이 780px 로 줄여요
