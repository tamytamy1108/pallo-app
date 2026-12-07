import { forwardRef, useCallback, useLayoutEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Keyboard, Platform, StyleSheet, TextInput, useWindowDimensions } from 'react-native';

import { Colors } from '@/constants/theme';
import { ImeTextInput } from '@/components/ui/ime-text-input';

import { CARET_ROOM, useKeepVisible } from './form-scroll';

type Props = ComponentProps<typeof TextInput> & {
  /**
   * 아래에 붙은 입력 띠(댓글 · 답글 · 채팅)처럼 화면을 다 덮으면 안 되는 곳: 이 줄 수까지만(화면 높이 40% 넘지 않게) 늘고,
   * 넘으면 칸 안에서 스크롤해요 (스크롤 막대는 안 보여요). 없으면 끝없이 늘어요 (양식 칸 — 화면이 스크롤해요).
   */
  maxLines?: number;
  /** 포커스 때 보라 테두리 링 (웹 · 새 구조 네이티브). 칸이 따로 포커스 모양을 그리면 false */
  ring?: boolean;
  /** 레슨 '내 답' 칸: 포커스 때 테두리가 노랑 · 주황 (ANSWER_FOCUS · 모든 레슨 답 칸 같은 색) */
  answer?: boolean;
};

const isWeb = Platform.OS === 'web';
/** 보내고 비운 뒤 키보드가 같은 글을 다시 넣는 걸 막는 시간 */
const CLEAR_GUARD_MS = 800;
/**
 * 아이폰(새 구조): 높이를 직접 정하면 글이 늘어도 칸 크기가 안 바뀌어서 onContentSizeChange 가 다시 안 와요 (칸 크기가 바뀔 때만 알려 줘요)
 * — 그래서 칸이 한 줄에 멈춰 있었어요. 아이폰은 높이를 정하지 않고 minHeight · maxHeight 사이에서 글 높이대로 스스로 늘게 둬요.
 */
const selfSizing = Platform.OS === 'ios';

type FocusEvents = Pick<ComponentProps<typeof TextInput>, 'onFocus' | 'onBlur'>;

/**
 * 입력칸 포커스 링: 브라우저 기본 포커스 테두리 대신 앱의 보라 링 (닉네임 칸과 같은 색).
 * 한 줄 칸(TextField · OnbInput)도 같이 써요. ring 이 false 면 링 없이 (칸이 따로 포커스 모양을 그릴 때).
 */
/** 답 쓰는 칸 포커스 색 (노랑 · 주황 · 2026-12-02 사용자 요청 — 모든 레슨 답 칸 같은 색) */
export const ANSWER_FOCUS = '#F5A400';

export function useFocusRing({ onFocus, onBlur }: FocusEvents, ring = true, answer = false) {
  const [focused, setFocused] = useState(false);
  return {
    onFocus: ((e) => {
      setFocused(true);
      onFocus?.(e);
    }) satisfies FocusEvents['onFocus'],
    onBlur: ((e) => {
      setFocused(false);
      onBlur?.(e);
    }) satisfies FocusEvents['onBlur'],
    ringStyle: answer ? (focused ? styles.answerOn : styles.noRing) : ring && focused ? styles.ring : styles.noRing,
    focused,
  };
}

// 웹: 최대 줄 수를 넘겨 칸 안에서 스크롤할 때도 스크롤 막대는 안 보이게 (RN style 로는 못 정해서 한 번만 규칙을 넣어요)
if (isWeb && typeof document !== 'undefined' && !document.getElementById('grow-input-css')) {
  const css = document.createElement('style');
  css.id = 'grow-input-css';
  css.textContent = 'textarea{scrollbar-width:none}textarea::-webkit-scrollbar{display:none}';
  document.head.appendChild(css);
}

/**
 * 웹 · 스크롤을 가진 쪽(Context)이 없을 때: 가장 가까운 스크롤 칸을 찾아 칸 아래 끝이 보이게 내려요 (위로는 안 올려요).
 */
function keepInViewWeb(el: HTMLElement | null, room: number) {
  let box = el?.parentElement ?? null;
  while (box && !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!el || !box) return;
  const over = el.getBoundingClientRect().bottom + room - box.getBoundingClientRect().bottom;
  if (over > 1) box.scrollTop += over;
}

/** 웹: RN-web TextInput 의 바탕은 <textarea> 예요 */
const textareaOf = (node: unknown) => (typeof HTMLTextAreaElement !== 'undefined' && node instanceof HTMLTextAreaElement ? node : null);

const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
/** 웹 키 이벤트의 shiftKey (RN 타입에는 없어요) */
const shiftKeyOf = (ev: object) => 'shiftKey' in ev && ev.shiftKey === true;

/**
 * 여러 줄 입력칸 (레슨 '내 답' 칸 모양 그대로 · 앱의 모든 긴 글 칸이 이걸 써요): 길게 쓰면 줄이 바뀌고 칸이 한 줄씩 저절로 늘어나요.
 * 안에 스크롤 막대가 생기거나 옆으로 이어지지 않아요. style 의 minHeight 아래로는 줄지 않고, 지우면 다시 줄어요.
 * 네이티브는 onContentSizeChange, 웹은 글이 바뀔 때마다 <textarea> 의 scrollHeight 를 재요 (RN-web 은 스스로 늘지 않아요).
 * 모양(테두리 · 둥글기 · 안쪽 여백)은 각 자리 style 그대로 — 댓글 알약은 알약대로, 양식 칸은 네모대로.
 */
export const GrowInput = forwardRef<ComponentRef<typeof TextInput>, Props>(function GrowInput({ style, onContentSizeChange, onChangeText, onLayout, onFocus, onBlur, onKeyPress, maxLines, ring = true, answer = false, ...rest }, ref) {
  const inner = useRef<ComponentRef<typeof TextInput>>(null);
  const setRef = (node: ComponentRef<typeof TextInput> | null) => {
    inner.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };
  const { height: screenH } = useWindowDimensions();
  const keep = useKeepVisible();
  /**
   * 쓰는 줄 따라가기: 포커스 중인 칸이 아래 버튼 · 흐림 · 키보드 뒤로 내려가면 스크롤을 그만큼 내려요.
   * 아래에 붙은 입력 띠(maxLines)는 스크롤 칸 밖이라 빼요.
   */
  const keepCaret = useCallback(() => {
    if (maxLines) return;
    if (keep) return keep(inner.current);
    if (isWeb) keepInViewWeb(textareaOf(inner.current), CARET_ROOM);
  }, [keep, maxLines]);

  const focus = useFocusRing(
    {
      onFocus: (e) => {
        onFocus?.(e);
        // 키보드가 이미 떠 있는 채로 칸을 옮기면 (키보드 알림이 안 와요) 이 칸이 키보드 위로 보이게
        if (!isWeb && Keyboard.isVisible()) setTimeout(() => keepCaret(), 60);
      },
      onBlur,
    },
    ring,
    answer,
  );
  const [contentH, setContentH] = useState(0);

  const flat = StyleSheet.flatten(style) ?? {};
  const minH = num(flat.minHeight) ?? 0;
  // 테두리는 글 높이(contentSize · scrollHeight)에 안 들어가서 따로 더해요
  const border = (num(flat.borderTopWidth) ?? num(flat.borderWidth) ?? 0) + (num(flat.borderBottomWidth) ?? num(flat.borderWidth) ?? 0);
  const padV = (num(flat.paddingTop) ?? num(flat.paddingVertical) ?? num(flat.padding) ?? 0) + (num(flat.paddingBottom) ?? num(flat.paddingVertical) ?? num(flat.padding) ?? 0);
  const lineH = num(flat.lineHeight) ?? Math.round((num(flat.fontSize) ?? 16) * 1.4);
  const cap = Math.min(num(flat.maxHeight) ?? Infinity, maxLines ? Math.min(maxLines * lineH + padV + border, Math.round(screenH * 0.4)) : Infinity);
  const want = contentH ? contentH + border : minH;
  const height = Math.min(Math.max(minH, want), cap);
  // 아이폰은 칸이 최대 높이에 닿으면 더는 크기가 안 바뀌어 글 높이 알림도 멈춰요 — 닿은 순간부터 칸 안에서 스크롤해요
  const capped = selfSizing ? cap !== Infinity && want >= cap - 1 : want > cap;

  // 웹: 잠깐 height:auto 로 두고 글 높이를 잰 뒤 바로 되돌려요 (그려지기 전이라 깜빡이지 않아요)
  const measureWeb = useCallback(() => {
    const el = textareaOf(inner.current);
    if (!el) return;
    const prev = el.style.height;
    el.style.height = 'auto';
    const h = el.scrollHeight;
    el.style.height = prev;
    setContentH((p) => (p === h ? p : h));
  }, []);

  // 칸이 늘어난 순간 (줄이 하나 더 생겼을 때)
  const prevHeight = useRef(height);
  useLayoutEffect(() => {
    const grew = height > prevHeight.current;
    prevHeight.current = height;
    if (grew && focus.focused) keepCaret();
  }, [height, focus.focused, keepCaret]);

  // 값이 밖에서 바뀌어도(보내고 비우기 · 미리 채우기) 다시 재요
  useLayoutEffect(() => {
    if (isWeb) measureWeb();
  }, [rest.value, measureWeb]);

  /**
   * 보내고 비운 글이 되살아나지 않게: 아이폰은 키보드가 내려가며 쓰던 낱말을 확정하면서 onChangeText 로 보낸 글을 다시 넣어요
   * ('Yes ues' 가 보낸 뒤에도 칸에 남던 것 · 수정 메모 3 #71). 밖에서 '' 로 비운 직후 잠깐은 비우기 전 글과 똑같은 글이 오면 무시해요.
   */
  const lastVal = useRef(rest.value);
  const cleared = useRef<{ v: string; at: number } | null>(null);
  // 사용자가 직접 지운 건 막지 않아요 — 'I' 지우고 다시 'I' · 전체 잘라 내고 다시 붙이기가 사라졌어요 (2026-12-07 점검).
  // 사용자가 지우면 onChangeText('') 가 먼저 와요(typedEmpty) → 그때는 지킴 없이
  const typedEmpty = useRef(false);
  useLayoutEffect(() => {
    if (rest.value === '' && lastVal.current && !typedEmpty.current) cleared.current = { v: lastVal.current, at: Date.now() };
    typedEmpty.current = false;
    lastVal.current = rest.value;
  }, [rest.value]);

  return (
    <ImeTextInput
      {...rest}
      ref={setRef}
      multiline
      // 웹 <textarea> 기본 2줄 대신 1줄부터 (높이는 글에 맞춰 늘어요). 아이폰은 rows 가 '최대 1줄'이 돼서 빼요
      rows={selfSizing ? undefined : 1}
      scrollEnabled={capped}
      onChangeText={(t) => {
        const c = cleared.current;
        if (c && Date.now() - c.at < CLEAR_GUARD_MS && t.trim() === c.v.trim()) {
          // 칸 안 글자도 다시 비워요 (값은 이미 '' 라 다시 그려도 칸이 안 지워져요)
          inner.current?.clear();
          return;
        }
        cleared.current = null;
        if (t === '') typedEmpty.current = true;
        onChangeText?.(t);
        if (isWeb) {
          measureWeb();
          // 끝에서 쓰는 중이면 (위로 올려 봤다가 이어 쓸 때도) 쓰는 줄이 보이게
          const el = textareaOf(inner.current);
          if (el && el.selectionEnd === el.value.length) keepCaret();
        }
      }}
      onContentSizeChange={(e) => {
        if (!isWeb) setContentH(Math.ceil(e.nativeEvent.contentSize.height));
        onContentSizeChange?.(e);
      }}
      // 폭이 바뀌면 줄 바뀜도 바뀌어요
      onLayout={(e) => {
        if (isWeb) measureWeb();
        onLayout?.(e);
      }}
      // 보내기 칸(submitBehavior 'submit'): 웹에서도 Enter 는 보내기, Shift+Enter 는 줄 바꿈 (RN-web 여러 줄 칸은 Enter 가 줄 바꿈이라)
      onKeyPress={(e) => {
        onKeyPress?.(e);
        if (isWeb && rest.submitBehavior && rest.submitBehavior !== 'newline' && e.nativeEvent.key === 'Enter' && !shiftKeyOf(e.nativeEvent)) {
          e.preventDefault();
          rest.onSubmitEditing?.({ ...e, nativeEvent: { text: textareaOf(inner.current)?.value ?? '', target: e.nativeEvent.target ?? 0, eventCount: 0 } });
        }
      }}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={[style, selfSizing ? { height: undefined, minHeight: minH, maxHeight: cap === Infinity ? undefined : cap } : { height }, { textAlignVertical: 'top' }, focus.ringStyle]}
    />
  );
});

const styles = StyleSheet.create({
  // 브라우저 기본 포커스 테두리 대신 앱의 보라 링 (닉네임 칸과 같은 색)
  ring: { outlineStyle: 'solid', outlineWidth: 2, outlineColor: Colors.purple, outlineOffset: 2 },
  // 'auto' 외곽선은 굵기 0 이어도 브라우저가 주황 링을 그려서 solid · 투명으로 덮어요
  noRing: { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent' },
  // 답 쓰는 칸: 테두리 자체가 노랑 · 주황으로 (아이폰 · 안드로이드 · 웹 같은 모양 · 브라우저 기본 테두리 없이)
  answerOn: { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent', borderColor: ANSWER_FOCUS, borderWidth: 2 },
});
