/**
 * 웹에서만: 아이폰(사파리 · 크롬)은 글자 16px 보다 작은 입력 칸을 누르면 화면을 저절로 확대하고,
 * 키보드를 닫아도 확대된 채로 남아요. 그러면 화면 양옆이 잘려 양옆 여백(20)이 8 쯤으로 좁아 보이고
 * 위 머리줄(닫기 · 진행 막대)도 화면 밖으로 밀려나요.
 * viewport 에 maximum-scale=1 을 붙이면 이 저절로 확대만 막혀요 (iOS 10 부터 손가락으로 벌려 확대하기는 그대로 돼요).
 * 폰 앱에는 아무 일도 안 해요.
 */
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';

const VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, shrink-to-fit=no';

export function blockWebInputZoom() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }
  meta.content = VIEWPORT;
  // 화면이 앱보다 길게 보일 때(확대 · 주소창 접힘) 아래로 흰 띠가 보이지 않게 페이지 바탕도 앱과 같은 크림색으로
  document.documentElement.style.backgroundColor = Colors.cream;
  document.body.style.backgroundColor = Colors.cream;
}
