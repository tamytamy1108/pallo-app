import { createContext, useContext } from 'react';

/**
 * 아래 탭 화면이 지금 보이는지 (components/tab-bar 가 탭마다 알려 줘요).
 * 다녀간 탭은 치우지 않고 뒤에 투명하게 두어서, 그 안의 반복 움직임(캐릭터 깜빡임 등)은 이걸 보고 쉬어요.
 * 탭 밖(시트 · 겹친 화면)에서는 늘 true 예요.
 */
export const TabFocusContext = createContext(true);

export const useTabVisible = () => useContext(TabFocusContext);
