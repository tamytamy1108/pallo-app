import { useContext, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { editsOnly, FeedbackChip, FixText, normQ, punctOnly, WRONG_PINK_BG, WRONG_PINK_DARK } from '@/components/lesson/fix-text';
import { diffWords } from '@/lib/talk';
import { Appear } from '@/components/ui/appear';
import { PText } from '@/components/ui/text';
import type { AiBetterResult } from '@/api/ai';
import { AnswerCards } from '@/components/lesson/word-bank';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

import { KoReveal } from './ko-reveal';
import { fullPhraseRe, markParts, type Split } from './text';
import type { Ask, CardBlock, Head, SayExtra } from './types';
import { RunnerCtx } from './frame';
import { AskBubble, BgText, CardHead, ChkRow, CmpBox, IMG, MarkBtn, PINK_INK, sayEn, Spk, SUB, TkHead } from './ui';

/** 문제 윗부분 (프로토타입 tkHead): 머리 · 묻는 말풍선 · 카드 */
export function TopPart({ head, ask, card, soundOff, kws }: { head?: Head; ask?: Ask; card?: CardBlock; soundOff: boolean; kws?: ReactNode }) {
  return (
    <>
      {head ? <TkHead head={head} /> : null}
      {ask ? <AskBubble ask={ask} soundOff={soundOff} kws={kws} /> : null}
      {card ? <CardView card={card} soundOff={soundOff} /> : null}
    </>
  );
}

export function CardView({ card, soundOff }: { card: CardBlock; soundOff: boolean }) {
  switch (card.kind) {
    case 'kw2':
      // .tk-kw2: 키워드 두 장 (두 번째는 연분홍) · ★ 다음 회차 복습 단어
      return (
        <View style={styles.kw2}>
          {card.items.map((x, i) => (
            <View key={x.w} style={StyleSheet.flatten([styles.kwCard, i === 1 && styles.kwCard2])}>
              <PText style={styles.kwW}>
                {x.w}
                {x.star ? <PText style={styles.kwW} color="#C9A800">{' ★'}</PText> : null}
              </PText>
              <PText style={styles.kwM} color={SUB}>
                {x.m}
              </PText>
            </View>
          ))}
        </View>
      );
    case 'chips':
      return <ChkRow center label={card.label} items={card.items.map((t) => ({ t, on: card.on }))} />;
    case 'bg':
      return <BgText text={card.text} />;
    case 'logs':
      return <LogsCard label={card.label} prefix={card.prefix} />;
    case 'before':
      return <CmpBox label={card.label} text={card.text} />;
    case 'plain':
      return (
        // 평소 표현: 위 작은 이름 줄 없이 취소선 문장이 바로 제목 · 스피커는 문장 줄 맨 오른쪽 끝
        <View style={styles.plainRow} accessibilityLabel={`${card.label} · ${card.en}`}>
          <PText style={[styles.plain, styles.plainT]}>{card.en}</PText>
          <Spk text={card.en} soundOff={soundOff} />
        </View>
      );
    case 'guide':
      // JOURNAL 순서 안내: 번호 동그라미 · 할 말 · 시작 문장
      return (
        <View style={styles.guide}>
          {card.steps.map(([k, en], i) => (
            <View key={k} style={styles.gRow}>
              <View style={styles.gNum}>
                <PText style={styles.gNumT}>{i + 1}</PText>
              </View>
              <View style={styles.gText}>
                <PText style={styles.gK}>{k}</PText>
                <PText style={styles.gEn} color={SUB}>
                  {en}
                </PText>
              </View>
            </View>
          ))}
          {card.chips ? <ChkRow center label={card.chips.label} items={card.chips.items.map((t) => ({ t }))} /> : null}
        </View>
      );
    case 'useful':
      return (
        <View style={styles.ex}>
          <PText style={styles.exKo} color={SUB}>
            {card.label}
          </PText>
          <PText style={styles.exEn}>{card.en}</PText>
        </View>
      );
  }
}

/** 형광펜 글 (키워드 · 표현 부분) */
export function Marked({ text, marks, style, fixed }: { text: string; marks?: RegExp[]; style?: object; /** 바른 문장 — 주면 틀린 낱말에 분홍 밑줄 (2026-12-02) */ fixed?: string }) {
  // 틀린 낱말을 자리(몇 번째 낱말)로 찾아요 — 같은 낱말이 맞게 쓰인 곳까지 밑줄 그어지지 않게
  const wrong = wrongAt(text, fixed);
  let at = 0;
  const under = (t: string, k: string | number) =>
    t.split(/(\s+)/).map((w, n) => {
      if (!w || /^\s+$/.test(w)) return w;
      const bad = wrong.has(at++);
      return bad ? (
        <PText key={`${k}-${n}`} style={StyleSheet.flatten([styles.mine, style, styles.wrong])}>
          {w}
        </PText>
      ) : (
        w
      );
    });
  return (
    <PText style={StyleSheet.flatten([styles.mine, style])}>
      {markParts(text, marks).map((p, i) =>
        p.on ? (
          <PText key={i} style={StyleSheet.flatten([styles.mine, style, styles.hl])}>
            {under(p.t, i)}
          </PText>
        ) : (
          under(p.t, i)
        ),
      )}
    </PText>
  );
}

/** 내 말에서 틀린 낱말의 자리 (0부터 · 문장부호만 다른 낱말 · 바뀐 조각 안에서도 그대로인 낱말은 빼요) */
function wrongAt(text: string, fixed?: string) {
  const out = new Set<number>();
  if (!fixed || fixed.trim() === text.trim()) return out;
  const key = (w: string) => normQ(w).replace(/[.,!?;:]+$/, '');
  let at = 0;
  for (const p of diffWords(text, fixed)) {
    const was = p.t.split(/\s+/).filter(Boolean);
    if (p.fix != null && !punctOnly(p.t, p.fix)) {
      const now = new Set(p.fix.split(/\s+/).map(key));
      was.forEach((w, k) => {
        if (!now.has(key(w))) out.add(at + k);
      });
    }
    at += was.length;
  }
  return out;
}

/** 칸 나누기 결과 .tk-split — 빈 칸은 분홍 점선 */
const SPLIT_BG = [Colors.yellow, '#F6CBD6', '#D9CDF3', '#C9D6F2'];
export function SplitView({ split }: { split: Split }) {
  // 채운 문장은 카드로, 빈 문장은 카드 대신 한 줄 작은 칩으로 모아요 (자리를 덜 차지하게)
  const empty = split.slots.map((x, i) => ({ ...x, i })).filter((x) => !x.text);
  return (
    <View style={styles.split}>
      {split.slots.map((x, i) =>
        x.text ? (
          <Appear key={x.key} kind="tkRise" delay={i * 90}>
            <View style={StyleSheet.flatten([styles.slot, { backgroundColor: SPLIT_BG[i], boxShadow: `3px 3px 0px ${Colors.ink}` }])}>
              <PText style={styles.slotK}>{`문장 ${i + 1} · ${x.label}`}</PText>
              <PText style={styles.slotT}>{x.text}</PText>
            </View>
          </Appear>
        ) : null,
      )}
      {empty.length ? (
        <Appear kind="tkRise" delay={split.slots.length * 90}>
          <View style={styles.emptyRow} accessibilityLabel={`비어 있는 문장 · ${empty.map((x) => x.label).join(', ')}`}>
            <PText style={styles.emptyK} color={SUB}>
              더 말해 봐요
            </PText>
            {/* 빈 칸 칩: 모든 레벨 '아직 안 쓴 패턴' 칩과 같은 모양 (흰 바탕 · 베이지 점선) */}
            {empty.map((x) => (
              <View key={x.key} style={styles.emptyChip}>
                <PText style={styles.emptyT} color={SUB}>{`${x.i + 1} · ${x.label}`}</PText>
              </View>
            ))}
          </View>
        </Appear>
      ) : null}
    </View>
  );
}

/** 일본어 문장인지 (가나가 있으면) — Lv.3·4 콘텐츠는 지금 영어뿐이지만 일본어가 와도 영어 규칙으로 거르지 않게 (2026-12-07) */
export const jaOf = (...xs: (string | null | undefined)[]) => xs.some((x) => !!x && /[ぁ-んァ-ヶ]/.test(x));

/**
 * 바른 문장 (보라 칸 · 모든 레벨 같은 이름 '바른 문장' · 2026-12-02).
 * kind 를 주면 이름을 그대로 ('fix' 바른 문장 · 'nat' 자연스럽게 말하기 — 두 칸을 따로 보여 줄 때 · 2026-12-07), 안 주면 예전처럼 덧붙인 답인지 보고 골라요
 */
export function BetterBox({ r, soundOff, from, kind }: { r?: AiBetterResult; soundOff: boolean; /** 내가 한 말 — 주면 고친 낱말이 초록 */ from?: string; kind?: 'fix' | 'nat' }) {
  // 내 말 뒤에 문장을 덧붙인 답(키워드 예문 'For example, …')은 '바른 문장'이 아니라 '자연스럽게 말하기' — 맞게 쓴 답을 틀린 것처럼 보이지 않게 (2026-12-02)
  const nWords = (x: string) => x.trim().split(/\s+/).filter(Boolean).length;
  const added = kind ? kind === 'nat' : !!(r && from && nWords(r.better) - nWords(from) >= 4 && r.better.toLowerCase().startsWith(from.trim().replace(/[.!?]$/, '').toLowerCase().slice(0, 12)));
  const note = r ? (added ? r.why.filter((w) => !editsOnly([w]).length) : editsOnly(r.why)) : [];
  return (
    <View style={styles.better} accessibilityLabel={kind === 'nat' ? '자연스럽게 말하기' : '바른 문장'}>
      <View style={styles.betterH}>
        {/* 이름: 바른 문장 스티커 알약 (고치는 동안엔 글씨만) */}
        <View style={styles.flex1}>
          {r ? (
            <FeedbackChip kind={added ? 'nat' : 'fix'} />
          ) : (
            <PText style={styles.betterK} color={Colors.purple}>
              고치는 중…
            </PText>
          )}
        </View>
        {r ? <Spk text={r.better} soundOff={soundOff} /> : null}
      </View>
      {r ? (
        <>
          <FixText text={r.better} from={added ? undefined : from} style={styles.betterT} />
          {/* 어떻게 고쳤나만 (cuz → because) — 갈래 이름은 빼요 (2026-12-02) · 덧붙인 답이면 무엇을 더했는지 */}
          {note.length ? (
            <PText style={styles.betterW} color="#6E6585">
              {note.join(' · ')}
            </PText>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** 모범 답 · 예문 카드 — 모든 레벨 같은 모양 (Lv.1·2 챌린지 모범 답: 보라 머리 줄 + 흰 카드) · 듣기 + 표현 저장 */
/** 좋은 표현 목록 → 형광펜 정규식 (모범 답 · 예문에서 표현 자리를 통째로) */
export const phraseMarks = (list: string[] = []) => list.map((w) => fullPhraseRe(w));

/** 모범 답 카드 — marks 를 주면 좋은 표현에 노랑 형광펜 (사용자 결정 2026-12-02) */
export function ModelCard({ label, en, ko, soundOff, source, marks }: { label: string; en: string; ko?: string; soundOff: boolean; source: string; marks?: RegExp[] }) {
  return (
    <View style={styles.model}>
      <View style={styles.modelH}>
        <PText style={styles.modelN} color={Colors.white}>
          {label}
        </PText>
        <View style={styles.modelTools}>
          <Spk text={en} soundOff={soundOff} />
          <MarkBtn en={en} ko={ko ?? label} source={source} />
        </View>
      </View>
      <View style={styles.modelB}>
        <PText style={styles.modelT}>
          {markParts(en, marks).map((p, i) =>
            p.on ? (
              <PText key={i} style={StyleSheet.flatten([styles.modelT, styles.hl])}>
                {p.t}
              </PText>
            ) : (
              p.t
            ),
          )}
        </PText>
        {/* 모범 답 번역도 눌러야 보여요 (Lv.3 · 4 같은 규칙 · 2026-12-02) */}
        <KoReveal key={en} text={ko} style={styles.ko} color={SUB} />
      </View>
    </View>
  );
}

/** 문장 업그레이드 .tk-upg */
export function UpgradeCard({ from, to, ko, soundOff, source }: { from: string; to: string; ko: string; soundOff: boolean; source: string }) {
  return (
    <View style={styles.card}>
      <CardHead label="문장 업그레이드">
        <Spk text={to} soundOff={soundOff} />
        <MarkBtn en={to} ko={ko} source={source} />
      </CardHead>
      <PText style={styles.upFrom} color={SUB}>
        {from}
      </PText>
      <PText style={styles.upTo} color={Colors.purple}>
        {to}
      </PText>
      <PText style={styles.upKo} color={SUB}>
        {ko}
      </PText>
    </View>
  );
}

/** 팔로의 꼬리 질문 .tk-fq */
export function FollowBubble({ en, ko }: { en: string; ko: string }) {
  return (
    <View style={styles.fq}>
      <Image source={IMG.purple} style={styles.fqImg} contentFit="contain" />
      <View style={styles.fqBub}>
        <PText style={styles.fqK} color={Colors.purple}>
          팔로로의 꼬리 질문
        </PText>
        <PText style={styles.fqB}>{en}</PText>
        {/* 한국어는 눌러야 보여요 (Lv.3 · 4 같은 규칙 · 2026-12-02) */}
        <KoReveal key={en} text={ko} style={styles.fqS} />
        <View style={styles.fqTail} />
      </View>
    </View>
  );
}

/** 정답 카드: 정답 문장이 단어 카드로 하나씩 날아와요 — 모든 레벨 같은 카드 (Lv.0~2 AnswerCards 그대로) */
export function AnsCards({ sentence, label, soundOff }: { sentence: string; label?: string; soundOff: boolean }) {
  return <AnswerCards sentence={sentence} label={label} soundOff={soundOff} onSay={() => sayEn(sentence, soundOff)} />;
}

/** 말한 뒤 결과 아래 더 보여 줄 것: AI가 정리한 저널 · 질문 날카로움 */
/** 이번 판에 내가 한 말 다시 보기 (DEBATE 정리 때 '내가 받아친 말') — 쓴 말이 없으면 안 그려요 */
function LogsCard({ label, prefix }: { label: string; prefix: string }) {
  // 진행기 밖(스토리북)에서는 기록이 없어요
  const rt = useContext(RunnerCtx);
  if (!rt) return null;
  const logs = rt.logs();
  // 라운드마다 마지막 답 하나만 (한 번 더 하면 같은 라운드가 두 번 남았어요) · 그 라운드에서 고른 상대 말(DEBATE · 고르기 n)과 짝지어요
  const rounds: { k: string; v: string; them?: string }[] = [];
  logs.forEach((x) => {
    if (!x.k.startsWith(prefix) || !x.v.trim()) return;
    const n = /(\d+)\s*$/.exec(x.k)?.[1];
    const them = n ? [...logs].reverse().find((y) => y.k === `DEBATE · 고르기 ${n}`)?.v : undefined;
    const row = { k: x.k, v: x.v.trim(), them };
    const at = rounds.findIndex((r) => r.k === x.k);
    if (at >= 0) rounds[at] = row;
    else rounds.push(row);
  });
  if (!rounds.length) return null;
  return (
    <View style={styles.logs}>
      <PText style={styles.logsK} color={Colors.purple}>
        {label}
      </PText>
      {rounds.map((r, i) => (
        <View key={r.k} style={styles.logRow}>
          {/* 어떤 말에 받아쳤는지: 상대(Logan) 말 → 내 말 (사용자 요청 2026-12-02) */}
          {r.them ? (
            <PText style={styles.logThem} color={SUB}>
              {`Logan · ${r.them}`}
            </PText>
          ) : null}
          <PText style={styles.logT}>{`${'①②③④⑤'[i] ?? `${i + 1}.`} ${r.v}`}</PText>
        </View>
      ))}
    </View>
  );
}

export function ExtraView({ extra, soundOff }: { extra: SayExtra; soundOff: boolean }) {
  if (extra.kind === 'journal')
    return (
      <>
        <View style={styles.card}>
          <CardHead label={`AI가 정리한 저널 · ${extra.date}`}>
            <Spk text={extra.text} soundOff={soundOff} />
          </CardHead>
          <Marked text={extra.text} marks={extra.marks} />
          <ChkRow label="오늘 단어" items={extra.use.map((w) => ({ t: w, on: extra.used.includes(w) }))} />
        </View>
        {/* 고칠 문장: 한 줄씩 그대로 (틀린 것 → 고친 것) */}
        <View style={styles.fixes}>
          <PText style={styles.fixesK} color={SUB}>
            {extra.fixes.length ? `고칠 문장 ${Math.min(2, extra.fixes.length)}개` : '고칠 곳이 없어요! 키워드를 하나 더 넣어 볼까요?'}
          </PText>
          {extra.fixes.slice(0, 2).map(([a, b]) => (
            <FixLine key={a} a={a} b={b} />
          ))}
        </View>
      </>
    );
  if (extra.kind === 'next')
    return (
      <View style={styles.nextWrap}>
        <PText style={styles.nextK} color={SUB}>
          {extra.label}
        </PText>
        <AskBubble ask={{ who: extra.who, c: extra.c, en: extra.en }} soundOff={soundOff} />
      </View>
    );
  return (
    <>
      {/* 질문 날카로움: 별 한 줄만 (큰 점수 카드 대신 · 2026-12-02) */}
      <View style={styles.stars} accessibilityLabel={`질문 날카로움 ${extra.n}점 / 5점`}>
        <PText style={styles.starsK}>질문 날카로움</PText>
        <PText style={styles.starsV}>
          <PText style={styles.starsV} color="#E0B400">
            {'★'.repeat(Math.max(0, Math.min(5, extra.n)))}
          </PText>
          <PText style={styles.starsV} color="#D6CDBA">
            {'★'.repeat(5 - Math.max(0, Math.min(5, extra.n)))}
          </PText>
        </PText>
      </View>
      <AskBubble ask={{ who: extra.who, c: extra.c, en: extra.en, ko: extra.ko }} soundOff={soundOff} />
    </>
  );
}
const FixLine = ({ a, b }: { a: string; b: string }) => (
  <PText style={styles.fix}>
    <PText style={StyleSheet.flatten([styles.fix, styles.strike])} color={SUB}>
      {a}
    </PText>
    {' → '}
    <PText style={StyleSheet.flatten([styles.fix, styles.bold])}>{b}</PText>
  </PText>
);

const styles = StyleSheet.create({
  logs: { gap: 6 },
  logsK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  logRow: { gap: 4, borderWidth: 1.5, borderColor: '#E3DCCB', borderRadius: 14, backgroundColor: Colors.white, paddingVertical: 9, paddingHorizontal: 12 },
  logThem: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  logT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19 },
  // 'Logan이 다시 말해요' 줄과 말풍선 사이 · 위 카드와 사이를 넉넉히 (너무 붙어 보였어요 · 2026-12-02)
  nextWrap: { gap: 10, marginTop: 10 },
  nextK: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  flex1: { flex: 1, minWidth: 0 },
  guide: { gap: 6 },
  gRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 14, backgroundColor: Colors.white },
  gNum: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  gNumT: { fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  gText: { flex: 1, minWidth: 0 },
  gK: { fontSize: 14, lineHeight: 20, fontFamily: Font.body900 },
  gEn: { fontSize: 12.5, lineHeight: 18, fontFamily: Font.body700 },
  card: { gap: 10 },
  // 대화 중 피드백 칸과 같게 (2026-12-02): 베이지 바탕 + 베이지 테두리 · 문장 진한 잉크 · 고친 낱말 민트 형광펜
  better: { gap: 6, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 14, borderRadius: 18, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  betterH: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  betterK: { flex: 1, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18 },
  betterT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22.5 },
  betterW: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  model: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}`, overflow: 'hidden' },
  modelH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8, paddingLeft: 16, paddingRight: 10, backgroundColor: Colors.purple, borderBottomWidth: 2, borderBottomColor: Colors.ink },
  modelN: { flexShrink: 1, fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  modelTools: { flexDirection: 'row', gap: 6 },
  modelB: { gap: 6, paddingVertical: 14, paddingHorizontal: 16 },
  modelT: { fontFamily: Font.body800, fontSize: 17, lineHeight: 27 },
  kw2: { flexDirection: 'row', gap: 10 },
  kwCard: { flex: 1, paddingVertical: 14, paddingHorizontal: 12, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, boxShadow: `3px 3px 0px ${Colors.ink}`, gap: 4 },
  kwCard2: { backgroundColor: '#FBE1E8' },
  kwW: { fontFamily: Font.body900, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  kwM: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17.5 },
  plainRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  plainT: { flex: 1, minWidth: 0 },
  plain: { fontFamily: Font.display, fontSize: 22, lineHeight: 31.9, letterSpacing: -0.3, color: SUB, textDecorationLine: 'line-through' },
  ex: { backgroundColor: '#F6F1E4', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 3 },
  exKo: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  exEn: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 21.75 },
  mine: { fontFamily: Font.body800, fontSize: 16, lineHeight: 24.8 },
  stars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  starsK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  starsV: { fontSize: 16, lineHeight: 20, letterSpacing: 1 },
  hl: { backgroundColor: '#FFF1A8' },
  // 틀린 낱말: 분홍 글씨 + 밑줄 (AI 대화 내 말과 같은 약속)
  // 틀린 낱말: 빨간 글 + 분홍 형광펜 (바른 문장 초록 형광펜과 짝 · 밑줄 대신 2026-12-02)
  wrong: { color: WRONG_PINK_DARK, backgroundColor: WRONG_PINK_BG },
  split: { gap: 8 },
  emptyRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  emptyK: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, marginRight: 2 },
  emptyChip: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CFC7B6', backgroundColor: Colors.white },
  emptyT: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  slot: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink },
  slotOff: { borderStyle: 'dashed', borderColor: PINK_INK, backgroundColor: Colors.white },
  slotK: { fontFamily: Font.display, fontSize: 10, lineHeight: 14, letterSpacing: 0.3, marginBottom: 2 },
  slotT: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20.3 },
  slotEm: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19 },
  slotEx: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19.5, marginTop: 4 },
  sent: { fontFamily: Font.display, fontSize: 17, lineHeight: 24.65, letterSpacing: -0.3 },
  ko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 18.85 },
  upFrom: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19, textDecorationLine: 'line-through', textDecorationColor: 'rgba(194,65,107,0.6)' },
  upTo: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  upKo: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  fq: { flexDirection: 'row', alignItems: 'flex-end', gap: 18, marginTop: 4 },
  fqImg: { width: 72, height: 62 },
  fqBub: { flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, boxShadow: `3px 3px 0px ${Colors.ink}` },
  fqTail: { position: 'absolute', left: -8, bottom: 14, width: 14, height: 14, backgroundColor: Colors.white, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: Colors.ink, transform: [{ rotate: '45deg' }] },
  fqK: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15 },
  fqB: { fontFamily: Font.body900, fontSize: 16, lineHeight: 20.8 },
  fqS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17.5, marginTop: 2 },
  score: { padding: 16, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}`, gap: 4 },
  scoreK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  scoreN: { fontFamily: Font.display, fontSize: 30, lineHeight: 36 },
  scoreOf: { fontFamily: Font.display, fontSize: 15, lineHeight: 20 },
  fixes: { gap: 6 },
  fixesK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  fix: { fontFamily: Font.body700, fontSize: 14, lineHeight: 20 },
  strike: { textDecorationLine: 'line-through' },
  bold: { fontFamily: Font.body900 },
});
