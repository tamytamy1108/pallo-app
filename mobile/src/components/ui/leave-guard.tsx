import { usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';

import { ConfirmDialog } from './dialog';
import { runAfterSheetClose } from './sheet';

type Leave = { run: () => void };

/**
 * 처음 값과 달라졌나요 (적거나 고른 게 있나요) — 값은 JSON 으로 비교해요.
 * since 가 바뀌면(시트를 다시 열 때 open) 그때 값을 새 처음 값으로 잡아요 (닫은 뒤 칸을 비우는 시트 · 남겨 두는 칸이 있는 시트).
 */
export function useEdited(now: unknown, since: unknown = null) {
  const json = JSON.stringify(now);
  const [base, setBase] = useState({ json, since });
  if (base.since !== since) {
    setBase({ json, since });
    return false;
  }
  return json !== base.json;
}

/**
 * 적던 폼을 실수로 닫지 않게 (사용자 요청 2026-12-08: 뒤로 가기나 다른 버튼을 잘못 눌러도 바로 사라지지 않게).
 * 적거나 바꾼 게 있으면(dirty) 닫기 전에 '작성을 그만할까요?' 를 한 번 물어요 — [계속 쓰기] 면 그대로, [나가기] 면 닫아요.
 * - hold(run): 닫으려 할 때 (바깥 누르기 · 끌어내리기 · 안드로이드 뒤로) — 물어야 하면 창을 띄우고 false, 아니면 true (그냥 닫아요)
 * - leave(run): 올리기 · 저장을 마치고 묻지 않고 나갈 때 — 막기를 먼저 끈 뒤(다음 그리기) run
 * - dialog: 폼과 같이 그려요
 * 주소가 있는 화면(SheetPage: 번개 열기 · 동아리 만들기 · 이벤트 제안)은 useRouteLeaveGuard 로 화면 뒤로 가기도 막아요.
 * 시트 폼(글쓰기 · 챌린지 열기 · 동아리 일정)은 시트가 안드로이드 뒤로를 먼저 받아서 Sheet beforeClose 로 충분해요.
 */
export function useLeaveGuard(dirty: boolean) {
  const [ask, setAsk] = useState<Leave | null>(null);
  const [leaving, setLeaving] = useState<Leave | null>(null);
  // 나가기를 실제로 실행한 것 — 실행 전에 칸이 비워져도(저장 성공 뒤 초기화) 나가기가 사라지지 않게
  const [ran, setRan] = useState<Leave | null>(null);
  // 나간 뒤 칸을 다 비우면(닫은 뒤 처음으로 · 다시 열기) 다시 지켜요
  if (!dirty && leaving && ran === leaving) setLeaving(null);
  const blocking = dirty && !leaving;
  useEffect(() => {
    if (!leaving) return;
    leaving.run();
    // 실행했다는 표시는 한 틱 뒤에 (효과 안에서 바로 바꾸면 한 번 더 그려요 · react-hooks/set-state-in-effect)
    const t = setTimeout(() => setRan(leaving), 0);
    return () => clearTimeout(t);
  }, [leaving]);

  const hold = (run: () => void) => {
    if (!blocking) return true;
    setAsk({ run });
    return false;
  };
  // 바뀐 게 없으면(막고 있지 않으면) 바로 나가요 — 수정 없이 저장해도 화면이 남아 있지 않게
  const leave = (run: () => void) => {
    if (!blocking) run();
    else setLeaving({ run });
  };
  const dialog = (
    <ConfirmDialog
      open={!!ask}
      title="작성을 그만할까요?"
      message="적은 내용은 사라져요."
      confirmLabel="나가기"
      cancelLabel="계속 쓰기"
      destructive
      onCancel={() => setAsk(null)}
      onConfirm={() => {
        const a = ask;
        setAsk(null);
        // 확인 창이 다 내려간 뒤에 닫아요 (아이폰은 창이 내려가는 중에 다른 창 · 화면을 못 움직여요)
        if (a) runAfterSheetClose(() => setLeaving(a));
      }}
    />
  );
  return { blocking, hold, leave, dialog };
}

/** 주소가 있는 폼 화면: 화면 뒤로 가기(안드로이드 뒤로 · 밀어서 뒤로)도 같은 확인 창으로 막아요 */
export function useRouteLeaveGuard(dirty: boolean) {
  const guard = useLeaveGuard(dirty);
  usePreventRemove(guard.blocking, ({ repeat }) => guard.hold(repeat));
  return guard;
}
