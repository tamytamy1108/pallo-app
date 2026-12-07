import { forwardRef, type ComponentProps, type ComponentRef } from 'react';
import { Platform, TextInput } from 'react-native';

import { clipChars, limitChars } from '@/lib/money-input';

type Props = ComponentProps<typeof TextInput>;

/**
 * 글자 수 한도(maxLength)가 있는 글 칸 — 폰 앱(iOS · Android)에서는 한도를 기기에 맡기지 않고 앱이 재요.
 * 기기 maxLength 는 일본어 자판의 변환 전 읽기(あさごはん)까지 글자로 세서, 한도 끝에서 'Tammyあさごはn' 처럼 읽기가 잘리고
 * 변환(朝ご飯)을 못 했어요 (아이폰 시뮬레이터 일본어 자판으로 확인 · 2026-12-08). 그래서:
 * - 칠 때: lib/money-input limitChars — 넘치면 앞 글 그대로, 끝에 붙인 글은 한도까지, 일본어 읽기는 변환할 때까지 잠깐 받아요
 * - 칸을 떠날 때: clipChars 로 한도까지
 * 웹은 브라우저 maxlength 가 조합 중엔 막지 않아서(크롬 확인) 그대로 둬요. 값이 없는 칸(defaultValue)도 그대로.
 */
export const ImeTextInput = forwardRef<ComponentRef<typeof TextInput>, Props>(function ImeTextInput({ maxLength, onChangeText, onBlur, value, ...rest }, ref) {
  if (Platform.OS === 'web' || !maxLength || typeof value !== 'string' || !onChangeText) {
    return <TextInput {...rest} ref={ref} value={value} maxLength={maxLength} onChangeText={onChangeText} onBlur={onBlur} />;
  }
  return (
    <TextInput
      {...rest}
      ref={ref}
      value={value}
      onChangeText={(t) => onChangeText(limitChars(value, t, maxLength))}
      onBlur={(e) => {
        const clipped = clipChars(value, maxLength);
        if (clipped !== value) onChangeText(clipped);
        onBlur?.(e);
      }}
    />
  );
});
