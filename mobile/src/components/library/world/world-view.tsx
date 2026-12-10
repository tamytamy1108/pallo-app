import type { WorldSC } from './scenes';
import { WorldPhoto, hasPhotoMap } from './world-photo';
import { canTryWorld3D, photoWorld } from './world-support';
import type { QuizLevel } from '@/data/situation';

/** 바깥(library-world)에서 지도를 다루는 손잡이 */
export type WorldCtl = {
  /** 지금 바로 보여 줄 수 있어요 (만들어 그렸고 · GL 판이 살아 있어요) */
  ready: () => boolean;
  /** 이 지도로 바꿔 들어올 때: 처음 자리에서 도는 인트로를 다시 (dir: 1 시계 · -1 반대) */
  replay: (dir: number) => void;
};

export type WorldProps = {
  /** BUILD 이름 (study2 · travel · biz …) */
  id: string;
  sc: WorldSC;
  /** 아래 카드의 버튼 (교재 보기 · 장면 열기) */
  onOpen: (no: number, lv?: QuizLevel) => void;
  /** false 면 그리기를 멈춰요 (스크롤해서 지도가 화면 밖일 때) */
  visible?: boolean;
  /** false 면 미리 만들어 두기만 하는 숨은 지도: 그리기를 멈추고, 탭에 돌아와도 보일 때까지 GL 판을 새로 만들지 않아요 */
  active?: boolean;
  /** 첫 장면을 그렸어요 (GL 판을 새로 붙여 다시 그렸을 때도) */
  onDrawn?: () => void;
  /** 그렸던 지도가 다시 안 그려진 상태예요 (안드로이드: 앱으로 돌아와 GL 판을 새로 만드는 중) — 다시 onDrawn 이 올 때까지 */
  onUndrawn?: () => void;
  ctlRef?: { current: WorldCtl | null };
  /** 다음 장면으로 점프할 차례 (장면 연습을 다 끝내고 '다음 장면하러 가볼까요?') — 지도가 그려지면 from → to 로 뛰고 onHop(to) */
  hop?: { from: number; to: number; at: number } | null;
  /** 점프가 끝났어요 → 그 장면을 열어요 */
  onHop?: (to: number) => void;
};

/**
 * 섬 지도 한 장. 사진이 있는 지도는 찍어 둔 사진 지도(폰 · 웹 기본 — 3D 를 만들지 않아요).
 * 3D(world-gl · three.js · scenes.js)는 개발용 ?map=3d 이거나 사진이 없는 지도일 때만 그 자리에서 불러요 —
 * 맨 위에서 불러오면 사진 지도만 쓰는데도 라이브러리를 열 때 three.js 와 장면 2,000여 줄이 함께 실행됐어요 (리뷰 2026-12-10).
 */
export function WorldView(props: WorldProps) {
  if (hasPhotoMap(props.id) && (photoWorld() || !canTryWorld3D())) return <WorldPhoto {...props} />;
  const { WorldGL } = require('./world-gl') as typeof import('./world-gl');
  return <WorldGL {...props} />;
}
