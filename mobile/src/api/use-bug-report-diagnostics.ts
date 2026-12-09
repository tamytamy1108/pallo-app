import { useState } from 'react';

import { bugReportDiagnostics, type BugReportCrashSource, type BugReportDiagnostics } from './support';

/**
 * 버그 보고 화면(me/support AskView)이 보낼 진단 정보 — 화면은 판정하지 않고 이 훅이 준 값만 써요.
 * - 1:1 문의(bug=false)면 진단 정보를 보내지 않아요(undefined).
 * - 크래시 화면에서 왔으면 처음 보내는 보고에만 그 화면 · 오류를 실어요 — 보낸 뒤(markSent) 또 쓰는 보고는 그 크래시와 상관없을 수 있어서.
 * - fromCrash: 지금 보낼 보고에 크래시 정보가 실리는지 (안내 문구를 고를 때)
 */
export function useBugReportDiagnostics(bug: boolean, crash: BugReportCrashSource | null) {
  const [source, setSource] = useState(crash);
  return {
    fromCrash: bug && source !== null,
    diagnostics: (): BugReportDiagnostics | undefined => (bug ? bugReportDiagnostics(source) : undefined),
    markSent: () => setSource(null),
  };
}
