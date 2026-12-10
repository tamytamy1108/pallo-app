import { useQuery } from '@tanstack/react-query';
import { joinDots } from '@/lib/join-dots';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { faqQuery, myInquiriesQuery } from '@/api/queries';
import { crashSourceOf, INQUIRY_MAX, INQUIRY_STATUS_LABEL, inquiryChoices, inquiryContentOk, inquiryDate, type BugReportCrashSource } from '@/api/support';
import { useBugReportDiagnostics } from '@/api/use-bug-report-diagnostics';
import { useMyBranchContact } from '@/api/use-branch-guide';
import { useCreateInquiry } from '@/api/use-create-inquiry';
import { CallButton, CopyButton } from '@/components/ui/contact-buttons';
import { GrowInput } from '@/components/ui/grow-input';
import { Pressable } from '@/components/ui/pressable';
import { AccountPage, Box, ChoiceChip, Head, Icon, TextLink, UnderTabs } from '@/components/account/parts';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast, showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

/**
 * 자주 묻는 질문 (프로토타입 helpHTML · askHTML). 설정 › 자주 묻는 질문으로 들어와요.
 * - 기본: 자주 묻는 질문(펼치는 답 · 도움이 됐어요 / 문의하기) + '더 도움이 필요하면' 칸엔 내 지점 전화만
 *   (2026-11-26: 질문이 몇 개뿐이라 찾기 · 분류 칩은 뺐어요. 질문 내용은 app-hub FAQ 관리에서 본사가 정해요)
 *   (2026-11-28: 1:1 문의하기 · 카카오톡 상담 줄은 뺐어요 — 지점 연락처만 남겨요)
 *   (내 지점 전화는 연동된 지점이 콘솔 지점 안내에 적은 번호 — GET /me/branch-guides. 연동 전이거나 번호가 없으면 칸째 빼요)
 * - ?view=faq: 자주 묻는 질문만 · ?view=ask(&type=분류 코드): 1:1 문의 (문의하기 · 내 문의)
 * - ?view=ask&tab=list: 내 문의 탭부터 — 답변 알림(USER_INQUIRY)을 누르면 여기로 와요
 * - ?view=bug: 버그 보고 (마이 › 버그 보고) — 1:1 문의와 같은 화면, 분류는 '앱 오류'로 정해져 있어요.
 *   종류(kind=BUG_REPORT)로 보내서 본사 app-hub 'FAQ 관리 › 버그 보고 확인' 에 따로 쌓여요 (2026-11-30)
 *   보낸 사람은 보낸 내용과 본사 답변만 봐요 — 본사 확인 여부 · 직원 댓글은 보여 주지 않아요. 답변이 오기 전엔 상태 줄도 없어요
 * - ?view=bug&tab=list&open={id}: 내 보고 탭에서 그 보고를 펼친 채로 — 버그 보고 답변 알림(BUG_REPORT)을 누르면 여기로 와요
 * - ?view=bug&from={화면 주소}&error={오류}(&event={Sentry 이벤트 id}): 크래시 화면의 '버그 보고하기' 로 — 죽은 화면 · 오류 · 크래시 이벤트를 진단 정보에 실어요 (components/ui/crash-view)
 *   버그 보고는 늘 앱 버전 · 기기 정보를 진단 정보로 같이 보내요 (직원만 봐요 · 2026-12-08)
 * 데이터: 93 GET `/faq` · 94 GET · POST `/me/inquiries` (api/support — FAQ 내용 · 분류는 app-hub FAQ 관리에서 본사가 정해요)
 */
/** 버그 보고가 보내는 문의 분류 (app-hub FAQ 분류 '앱 오류') */
const BUG_CATEGORY = 'APP_ERROR';

export default function SupportScreen() {
  const { view, type, tab, open, from, error, event } = useLocalSearchParams<{ view?: string; type?: string; tab?: string; open?: string; from?: string; error?: string; event?: string }>();
  if (view === 'ask') return <AskView type={type} startOnList={tab === 'list'} />;
  if (view === 'bug') return <AskView type={BUG_CATEGORY} startOnList={tab === 'list'} openId={open} bug crash={crashSourceOf(from, error, event)} />;
  return <HelpView faqOnly={view === 'faq'} />;
}

function HelpView({ faqOnly }: { faqOnly: boolean }) {
  const contact = useMyBranchContact().data ?? null;
  const faq = useQuery(faqQuery());
  const [openQ, setOpenQ] = useState<string | null>(null);
  const L = faq.data?.items ?? [];
  const ask = () => {
    sfx('tap');
    router.push({ pathname: '/me/support', params: { view: 'ask' } });
  };

  return (
    <AccountPage title="자주 묻는 질문" bodyStyle={styles.flushTop}>
      {faq.isPending ? (
        <LoadingState />
      ) : faq.isError ? (
        <ErrorState message={apiErrorMessage(faq.error)} onRetry={() => faq.refetch()} />
      ) : L.length ? (
        L.map((x) => {
          const on = openQ === x.id;
          return (
            <View key={x.id} style={styles.q}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  setOpenQ(on ? null : x.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}>
                <PText style={[styles.qB, styles.faqQ]}>{x.question}</PText>
              </Pressable>
              {on ? (
                <>
                  <PText style={styles.a}>{x.answer}</PText>
                  <View style={styles.ft}>
                    <TextLink label="도움이 됐어요" onPress={() => showToast('알려 줘서 고마워요')} />
                    <TextLink label="문의하기 ›" onPress={ask} />
                  </View>
                </>
              ) : null}
            </View>
          );
        })
      ) : (
        <PText style={styles.empty}>{'아직 올라온 질문이 없어요.\n1:1 문의로 물어봐 주세요.'}</PText>
      )}
      {faqOnly || !contact ? null : (
        <>
          <Head>더 도움이 필요하면</Head>
          <Box style={styles.go}>
            <View style={styles.goRow}>
              <Icon name="phone" size={18} color={Colors.inkSub} />
              <View style={styles.flex}>
                <PText style={styles.goB}>내 지점 전화</PText>
                <PText style={styles.goS}>{joinDots(contact.branchName, contact.phone)}</PText>
              </View>
              <View style={styles.pillRow}>
                <CopyButton text={contact.phone} label={`${contact.branchName} 번호 복사`} />
                <CallButton tel={contact.phone} label={`${contact.branchName}에 전화하기`} />
              </View>
            </View>
          </Box>
        </>
      )}
    </AccountPage>
  );
}

/**
 * 1:1 문의 (프로토타입 askHTML): 문의하기(분류 · 내용) / 내 문의(답변 대기 · 답변 완료, 펼쳐서 내용 · 답 보기).
 * bug: 버그 보고 — 제목 · 탭 이름만 바꾸고 분류 고르기는 숨겨요 (type 의 '앱 오류'로 보내요).
 *   내 보고는 보낸 내용 + 답변이 왔으면 답변만 — 답변 대기 줄 · '기다리고 있어요' 안내는 빼요(답을 안 다는 보고도 있어서)
 * openId: 처음부터 펼쳐 둘 문의 (알림에서 들어올 때)
 * crash: 크래시 화면에서 들어왔으면 죽은 화면 · 오류 — 처음 보내는 보고에만 실어요 (보낸 뒤 또 쓰는 보고는 그 크래시와 상관없을 수 있어서)
 */
function AskView({ type, startOnList, openId, bug = false, crash = null }: { type?: string; startOnList: boolean; openId?: string; bug?: boolean; crash?: BugReportCrashSource | null }) {
  const faq = useQuery(faqQuery());
  const kind = bug ? 'BUG_REPORT' : 'INQUIRY';
  const inquiries = useQuery(myInquiriesQuery(kind));
  const create = useCreateInquiry();
  const [tab, setTab] = useState<'new' | 'list'>(startOnList ? 'list' : 'new');
  // 아직 안 골랐으면(undefined) ?type= 의 분류 → 없으면 첫 분류
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [text, setText] = useState('');
  const [openA, setOpenA] = useState<string | null>(openId ?? null);
  const diag = useBugReportDiagnostics(bug, crash);
  const choices = inquiryChoices(faq.data?.categories ?? []);
  // 버그 보고는 '앱 오류' 분류가 없으면 기타(null)로
  const aty = picked !== undefined ? picked : (choices.find((c) => c.code === type) ?? (bug ? { code: null } : choices[0])).code;
  const send = () => {
    if (create.isPending) return;
    if (!inquiryContentOk(text)) {
      showWarnToast('내용을 조금 더 적어 주세요');
      return;
    }
    create.mutate(
      { categoryCode: aty, content: text.trim(), kind, diagnostics: diag.diagnostics() },
      {
        onSuccess: () => {
          setText('');
          diag.markSent();
          setTab('list');
          sfx('save');
          showToast(bug ? '알려 줘서 고마워요' : '문의를 보냈어요 · 답이 오면 알림으로 알려 드려요');
        },
        onError: (e) => showToast(apiErrorMessage(e)),
      },
    );
  };
  const count = inquiries.data?.length;

  return (
    <AccountPage title={bug ? '버그 보고' : '1:1 문의'} bodyStyle={styles.flushTop} footer={tab === 'new' ? <Button label={create.isPending ? '보내는 중…' : '보내기'} wide disabled={create.isPending} onPress={send} /> : undefined}>
      <View style={styles.tabsBleed}>
        <UnderTabs
          tabs={[
            ['new', bug ? '보고하기' : '문의하기'],
            ['list', `${bug ? '내 보고' : '내 문의'}${count === undefined ? '' : ` ${count}`}`],
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'new' ? (
        <>
          {bug ? null : (
            <>
              <PText style={styles.lb}>어떤 문의인가요?</PText>
              <View style={styles.pills}>
                {choices.map((c) => (
                  <ChoiceChip key={c.code ?? 'etc'} label={c.label} on={aty === c.code} onPress={() => setPicked(c.code)} />
                ))}
              </View>
            </>
          )}
          <PText style={[styles.lb, !bug && styles.lb2]}>{bug ? '어떤 문제가 있었나요?' : '내용'}</PText>
          <GrowInput value={text} onChangeText={setText} multiline maxLength={INQUIRY_MAX} placeholder="언제, 어떤 화면에서, 무엇이 문제였는지 적어 주세요" placeholderTextColor="#9B94A6" accessibilityLabel="내용" style={styles.ta} />
          {bug ? (
            <PText style={styles.diagNote}>{diag.fromCrash ? '방금 문제가 난 화면 정보와 앱 버전 · 기기 정보가 함께 보내져요.' : '앱 버전 · 기기 정보가 함께 보내져요.'}</PText>
          ) : null}
        </>
      ) : inquiries.isPending ? (
        <LoadingState />
      ) : inquiries.isError ? (
        <ErrorState message={apiErrorMessage(inquiries.error)} onRetry={() => inquiries.refetch()} />
      ) : inquiries.data.length === 0 ? (
        <EmptyState title={bug ? '아직 보낸 버그 보고가 없어요.' : '아직 보낸 문의가 없어요.'} />
      ) : (
        inquiries.data.map((x) => {
          const on = openA === x.id;
          return (
            <View key={x.id} style={styles.q}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  setOpenA(on ? null : x.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}>
                <PText style={styles.tg}>{`${x.categoryLabel ?? '기타'} · ${inquiryDate(x.createdAt)}`}</PText>
                <PText style={styles.qB}>{x.title}</PText>
                {bug && x.status !== 'ANSWERED' ? null : <PText style={[styles.st, x.status === 'ANSWERED' ? styles.stOk : null]}>{INQUIRY_STATUS_LABEL[x.status]}</PText>}
              </Pressable>
              {on ? (
                <>
                  <PText style={styles.mine}>{x.content}</PText>
                  {bug ? (
                    x.answer ? <PText style={styles.a}>{x.answer}</PText> : null
                  ) : (
                    <PText style={styles.a}>{x.answer ?? '답변을 기다리고 있어요. 답이 오면 알림으로 알려 드려요.'}</PText>
                  )}
                </>
              ) : null}
            </View>
          );
        })
      )}
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  q: { paddingVertical: 16, borderBottomWidth: 1.5, borderColor: Colors.line },
  tg: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  qB: { marginTop: 3, fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22 },
  // 자주 묻는 질문은 위에 꼬리표가 없어 바로 시작 — 첫 질문이 다른 화면 첫 줄과 같은 높이 (2026-12-07)
  faqQ: { marginTop: 0 },
  a: { marginTop: 12, fontFamily: Font.body600, fontSize: 14.5, lineHeight: 23 },
  mine: { marginTop: 12, fontFamily: Font.body600, fontSize: 14.5, lineHeight: 23, color: Colors.inkSub },
  ft: { flexDirection: 'row', gap: 18, marginTop: 6 },
  st: { marginTop: 3, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  stOk: { color: Colors.purple },
  empty: { paddingVertical: EMPTY_PAD, textAlign: 'center', fontFamily: Font.body700, fontSize: 14, lineHeight: 21, color: Colors.inkSub },
  go: { paddingVertical: 2, paddingHorizontal: 14 },
  goRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, paddingVertical: 10 },
  goB: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  goS: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  pillRow: { flexDirection: 'row', gap: 8 },
  // 바깥 위 여백 0: 자주 묻는 질문은 줄마다 위아래 16 이 있어 첫 질문 글이 제목 줄 아래 16, 문의 화면은 맨 위가 탭 줄이라 바로 붙어요 (2026-12-07)
  flushTop: { paddingTop: 0 },
  tabsBleed: { marginHorizontal: -16, marginBottom: 8 },
  lb: { marginTop: 10, marginBottom: 8, fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  lb2: { marginTop: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 6 },
  // 여러 줄 글쓰기 칸은 앱 전체 같아요 (ui/field TextField multiline: 처음 110 · 둥글기 18)
  diagNote: { marginTop: 8, fontFamily: Font.body600, fontSize: 12, lineHeight: 18, color: Colors.inkSub },
  ta: { minHeight: 110, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, fontFamily: Font.body600, fontSize: 14, color: Colors.ink, textAlignVertical: 'top' },
});
