/**
 * 아래 탭 5개의 주소 (app/(app)/(tabs)). 튜토리얼은 맨 바깥 틀(app/_layout)에 있어서 탭 화면의 '맨 앞인지'(useIsFocused)를 못 써요 —
 * 지금 주소가 탭이면 맨 앞, 아니면 레슨 · 알림 같은 화면이 위에 열린 거예요.
 */
const TAB_PATHS: readonly string[] = ['/home', '/library', '/lounge', '/event', '/my'];

export const isTabPath = (pathname: string) => TAB_PATHS.includes(pathname);
