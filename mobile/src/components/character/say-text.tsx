import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';

/** 앱 글꼴(Noto Sans KR)에 없는 중국어 글자 — 이 글자만 你好 글꼴로 (없으면 기기 기본 글꼴이 가늘게 섞여 보여요) */
const ZH = new Set(['你', '好']);

/** 말풍선 글을 n 글자까지 (이모지가 반으로 잘리지 않게) */
export const sayClip = (t: string, n: number) => Array.from(t).slice(0, n).join('');

/**
 * 말풍선 · 한마디 칩 글: 你好 는 중국어 글꼴, 나머지는 바깥 글꼴 그대로.
 * 바깥 PText 안에 넣어서 써요 (<PText style={…}>{sayRuns(text)}</PText>).
 */
export function sayRuns(text: string) {
  if (!Array.from(text).some((c) => ZH.has(c))) return text;
  const out: (string | ReactElement)[] = [];
  let buf = '';
  let zh = '';
  const flush = () => {
    if (buf) out.push(buf);
    buf = '';
  };
  const flushZh = () => {
    if (zh)
      out.push(
        <PText key={out.length} style={styles.zh}>
          {zh}
        </PText>,
      );
    zh = '';
  };
  for (const c of Array.from(text)) {
    if (ZH.has(c)) {
      flush();
      zh += c;
    } else {
      flushZh();
      buf += c;
    }
  }
  flush();
  flushZh();
  return out;
}

const styles = StyleSheet.create({ zh: { fontFamily: Font.zhHello } });
