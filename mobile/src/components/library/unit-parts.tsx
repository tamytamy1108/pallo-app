import { router } from '@/lib/router';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { downloadPdf, hasPdf } from '@/components/library/pdf-files';
import { Pressable } from '@/components/ui/pressable';
import { Raised } from '@/components/ui/raised';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { coverName, isSessionKind, levelLabel, noLabel, type Lesson, type StudyLevel } from '@/data/library';
import { sfx } from '@/lib/feedback';

/** 교재 표지 (프로토타입 .mini-cover) — 과 화면은 76×102, 교재 소개는 110 폭 */
const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: '"DM Serif Display", Georgia, serif' });
/** 일본어 표지 이름을 한 줄로 맞추는 글자 수 · 레벨 알약에 원래 크기로 들어가는 글자 수 */
const JP_ONE_LINE = 5;
const PILL_CHARS = 7;

export function MiniCover({ color, n, l, s, width = 76, jp = false }: { color: string; n: string; l: string; s?: string; width?: number; jp?: boolean }) {
  const k = width / 76;
  // 일본어 표지 이름이 다섯 글자면 한 줄에 맞춰요 ('ジャーナ / ル' · '日本語の / 花' 처럼 한 글자만 다음 줄로 떨어지지 않게)
  const jpFit = jp && [...n].length === JP_ONE_LINE;
  // 레벨 알약은 한 줄: 'レベル 0/0.5' 처럼 길면 글자를 줄여요 (두 줄로 부풀지 않게)
  const lFit = Math.min(1, PILL_CHARS / [...l].length);
  return (
    <View style={[styles.cover, { width, height: (width * 102) / 76, backgroundColor: color, paddingTop: 10 * k, borderRadius: 8 }]}>
      {/* 일본어 교재도 위에 PALLO (영어 교재와 같게 · 사용자 결정 2026-12-03) */}
      {jp ? (
        <PText style={[styles.coverN, { fontSize: 18 * k, lineHeight: 18 * k }]} color={Colors.white} numberOfLines={1}>
          PALLO
        </PText>
      ) : null}
      <PText style={[jp ? styles.coverJp : styles.coverN, { fontSize: (jp ? (jpFit ? 10 : 11) : 18) * k, lineHeight: (jp ? 15 : 18) * k, letterSpacing: jp ? (jpFit ? 0.5 : 1.5) * k : 0, paddingHorizontal: jp ? 6 * k : 0, marginTop: jp ? 5 * k : 0 }]} color={Colors.white} numberOfLines={1}>
        {n}
      </PText>
      <View style={[styles.coverL, { marginTop: 7 * k, paddingHorizontal: (lFit < 1 ? 5 : 8) * k }]}>
        <PText style={[styles.coverLText, { fontSize: 10 * k * lFit, lineHeight: 14 * k }]} color={Colors.white} numberOfLines={1}>
          {l}
        </PText>
      </View>
      {s ? (
        // 시리즈 이름은 한 줄 — 길면 글자를 줄여요 ('FREE TALK & DEBATE' 가 두 줄로 끊기지 않게 · 사용자 결정 2026-12-03)
        <PText style={[styles.coverS, { fontSize: Math.min(6.5, 100 / [...s].length) * k, lineHeight: 9 * k, marginTop: 6 * k }]} color={Colors.white} numberOfLines={1}>
          {s}
        </PText>
      ) : null}
    </View>
  );
}

/** 위 머리: 표지 + LESSON 01 · 제목 · 한 줄 이야기 (프로토타입 .st-hero) */
export function UnitHero({ L, ls }: { L: StudyLevel; ls: Lesson }) {
  // 회차 번호는 스터디 맵 '1회' 와 같은 순서 번호 (예전엔 SESSION #101 · 2026-12-02)
  const kick = L.kind === 'jaFree' || L.kind === 'jaDebate' ? `UNIT ${ls.no}` : isSessionKind(L.kind) ? `SESSION ${noLabel(L, ls.no)}` : `LESSON ${String(ls.no).padStart(2, '0')}`;
  return (
    <View style={styles.hero}>
      <Raised radius={8} style={styles.coverShadow}>
        {L.lang === 'ja' ? <MiniCover color={L.c} n={coverName(L)} l={levelLabel(L)} jp /> : <MiniCover color={L.c} n="PALLO" l={levelLabel(L)} s={L.series} />}
      </Raised>
      <View style={styles.heroT}>
        <PText style={styles.kick}>{kick}</PText>
        <PText style={styles.h1}>{ls.title}</PText>
        <PText style={styles.heroP}>{ls.sub}</PText>
      </View>
    </View>
  );
}

/** 이번 과 핵심 (오늘의 패턴 · 이번 회차) 카드 (프로토타입 .st-sum) */
export function UnitSummary({ L, ls }: { L: StudyLevel; ls: Lesson }) {
  const d = ls.data;
  if (!d) return null;
  const rows: [string, string][] =
    d.kind === 'basic'
      ? d.bases.map((b) => [b.p, b.m])
      : d.kind === 'ja'
        ? d.rows.map((r) => [r.p, r.m])
        : d.kind === 'pattern'
        ? d.patterns.map((p) => [p.p, p.m])
        : d.kind === 'topic'
          ? [
              [`DAILY TOPIC · ${ls.title}`, '질문 6개 · 키워드 12개'],
              [`JOURNAL TOPIC · ${d.topicTitle}`, '지문 낭독 · USEFUL EXPRESSIONS 6개'],
            ]
          : [
              [`FREE TALK · ${ls.title}`, '질문 5 · SAY IT BETTER 5'],
              [d.q, 'DEBATE · 찬반 토론'],
            ];
  const given = d.kind === 'topic' || d.kind === 'debate' || d.kind === 'ja' ? d.pdf : undefined;
  const pdf = given && hasPdf(given.path) ? given : undefined;
  return (
    <Raised radius={22} style={styles.tight}>
      <View style={styles.sum}>
        <PText style={styles.sumH}>{d.kind === 'ja' ? d.head : L.kind === 'basic' ? '오늘의 기본 문장' : L.kind === 'pattern' ? '오늘의 패턴' : '이번 회차'}</PText>
        {rows.map(([b, s], i) => (
          <View key={i} style={styles.pl}>
            <View style={styles.plI}>
              <PText style={styles.plIText}>{i + 1}</PText>
            </View>
            <View style={styles.plT}>
              <PText style={styles.plB}>{b}</PText>
              <PText style={styles.plS}>{s}</PText>
            </View>
          </View>
        ))}
        {pdf && (
          // 누르면 앱 안에서 바로 자료 보기 · 오른쪽 ↓ 는 내려받기 (영어 · 일본어 Lv.3 · 4 · 사용자 요청 2026-12-03)
          <View style={styles.pdfRow}>
            <Pressable
              onPress={() => {
                sfx('tap');
                router.push({ pathname: '/material', params: { path: pdf.path, name: pdf.name, size: pdf.size } });
              }}
              accessibilityRole="button"
              accessibilityLabel="자료 보기"
              style={({ pressed }) => [styles.pdf, styles.pdfView, pressed && styles.pdfPressed]}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />
              </Svg>
              <View style={styles.pdfT}>
                <PText style={styles.pdfB}>자료 보기</PText>
                <PText style={styles.pdfS}>PDF · {pdf.size}</PText>
              </View>
            </Pressable>
            <Pressable onPress={() => downloadPdf(pdf)} accessibilityRole="button" accessibilityLabel="자료 다운받기" style={({ pressed }) => [styles.pdf, styles.pdfDl, pressed && styles.pdfPressed]}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
              </Svg>
            </Pressable>
          </View>
        )}
      </View>
    </Raised>
  );
}

/** 헤드폰 (프로토타입 ICO_HP) */
export function HeadphoneIcon({ size = 22, color = Colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z" />
    </Svg>
  );
}

/** 보라 리스닝 룸 카드 (프로토타입 .st-lrbtn) — 과 화면 · 상황 맵 퀘스트 화면이 같이 써요 */
export function ListenCard({ sub, onPress, accessibilityLabel }: { sub?: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (sub ? `리스닝 룸 · ${sub}` : '리스닝 룸')}>
      {({ pressed }) => (
        <Raised radius={22} pressed={pressed} style={styles.tight}>
          <View style={styles.lr}>
            <View style={styles.lrIc}>
              <HeadphoneIcon />
            </View>
            <View style={styles.lrT}>
              <PText style={styles.lrB} color={Colors.white}>
                리스닝 룸
              </PText>
              {sub ? (
                <PText style={styles.lrS} numberOfLines={1}>
                  {sub}
                </PText>
              ) : null}
            </View>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.white} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
              <Path d="m9 6 6 6-6 6" />
            </Svg>
          </View>
        </Raised>
      )}
    </Pressable>
  );
}

/**
 * 단계 카드 (프로토타입 .st-step): 번호(끝내면 체크) · 이름 · 설명 한 줄 · 다음/이어서/다시 하기 · +P.
 * 과 화면(unit/[id]) · 상황 맵 퀘스트 화면(scene/hub)이 같이 써요. 누르면 내용이 그림자 자리로 내려앉아요 (Raised).
 */
export function StepCard({
  no,
  title,
  desc,
  tag,
  xp,
  done,
  next,
  color,
  accessibilityLabel,
  onPress,
}: {
  no: number;
  title: string;
  desc: string;
  /** '이어서' · '다음' · '다시 하기' · '' */
  tag: string;
  xp: number;
  done: boolean;
  next: boolean;
  /** 다음 · 끝낸 단계 번호 바탕색 (구역 색) */
  color: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => (
        <Raised radius={22} pressed={pressed} style={styles.tight}>
          <View style={[styles.step, next && styles.stepNext]}>
            <View style={[styles.sn, (next || done) && { backgroundColor: color }]}>
              {done ? (
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="m5 12 5 5 9-10" />
                </Svg>
              ) : (
                <PText style={styles.snText}>{no}</PText>
              )}
            </View>
            <View style={styles.stepT}>
              <PText style={styles.stepB}>{title}</PText>
              <PText style={styles.stepS} numberOfLines={1}>
                {desc}
              </PText>
            </View>
            <View style={styles.min}>
              {tag ? <PText style={styles.minB}>{tag}</PText> : null}
              <PText style={styles.minText}>+{xp}P</PText>
            </View>
          </View>
        </Raised>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 그림자는 간격 안으로 (CSS box-shadow 처럼 자리를 차지하지 않게)
  tight: { marginBottom: 0 },
  cover: { borderWidth: 2, borderColor: Colors.ink, alignItems: 'center' },
  coverShadow: { marginRight: 0, marginBottom: 0 },
  coverN: { fontFamily: SERIF },
  coverJp: { fontFamily: Font.body700, textAlign: 'center' },
  coverL: { borderWidth: 1, borderColor: Colors.white, borderRadius: 999 },
  coverLText: { fontFamily: SERIF },
  coverS: { fontFamily: SERIF, letterSpacing: 0.5, textAlign: 'center', paddingHorizontal: 4 },
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  heroT: { flex: 1, minWidth: 0 },
  kick: { fontFamily: Font.display, fontSize: 11, lineHeight: 14, letterSpacing: 0.3, color: Colors.inkSub },
  h1: { marginTop: 4, fontFamily: Font.display, fontSize: 24, lineHeight: 27.6, letterSpacing: -0.8 },
  heroP: { marginTop: 5, fontFamily: Font.body600, fontSize: 13, lineHeight: 18.2, color: Colors.inkSub },
  sum: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  sumH: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  pl: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  plI: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  plIText: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14 },
  plT: { flex: 1, minWidth: 0 },
  plB: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 19.6 },
  plS: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  pdfRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  pdfView: { flex: 1 },
  pdfT: { flex: 1, minWidth: 0 },
  pdfDl: { width: 52, justifyContent: 'center', paddingHorizontal: 0, backgroundColor: Colors.white },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, boxShadow: `0 3px 0 ${Colors.ink}` },
  pdfPressed: { transform: [{ translateY: 3 }], boxShadow: `0 0 0 ${Colors.ink}` },
  pdfB: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  pdfS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: '#5A4A00' },
  lr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.purple },
  lrIc: { width: 44, height: 44, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, alignItems: 'center', justifyContent: 'center' },
  lrT: { flex: 1, minWidth: 0, gap: 2 },
  lrB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 19.5 },
  lrS: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: 'rgba(255,255,255,0.75)' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  stepNext: { backgroundColor: Colors.nextSoft },
  sn: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  snText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16 },
  stepT: { flex: 1, minWidth: 0, gap: 2 },
  stepB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 19.5, letterSpacing: -0.2 },
  stepS: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  min: { alignItems: 'flex-end' },
  minB: { fontFamily: Font.body900, fontSize: 12, lineHeight: 18 },
  minText: { fontFamily: Font.body800, fontSize: 11, lineHeight: 16.5, color: Colors.inkSub },
});
