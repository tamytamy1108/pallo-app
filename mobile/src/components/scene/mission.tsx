import { useState } from 'react';

import { ShadowTask } from '@/components/lesson/shadow-task';
import { tierOf, type SceneWithContent } from '@/data/situation';
import type { ShadowTask as Task } from '@/data/lessons';
import { useLearnPrefs } from '@/state/learn-prefs';
import { stopSpeaking } from '@/lib/tts';

import { jaGloss } from '@/data/ja/mission-gloss';
import { isJaText } from '@/lib/study-lang';

import { jaHints } from './ja-hints';
import { useQuizLevel } from './scene-store';
import { sceneDoneLabel, StepShell, useStepFinish } from './step-frame';

/** 패턴 밑줄이 없는 따라 말하기 (미션 문장은 통째로 익혀요) */
const NO_FOCUS = /$^/;

/**
 * 미션 익히기 (프로토타입 runMission): 미션마다 내 레벨 문장을 듣고 따라 말하기.
 * 레슨의 따라 말하기(ShadowTask)를 그대로 써요 — 말하기 · 단어 카드 · 소리 끄기 흐름도 같아요.
 */
export function MissionStep({ sceneId, scene }: { sceneId: string; scene: SceneWithContent }) {
  const X = scene.content.flow;
  const L = useQuizLevel();
  const { noListen } = useLearnPrefs();
  const { finish, celebrate, finished } = useStepFinish(sceneId, 'mis');
  const [tasks] = useState<Task[]>(() =>
    X.mis.map((m, i) => ({
      type: 'shadow' as const,
      en: m.lv[L],
      ko: m.kos[L] ?? m.ko,
      head: { kicker: `미션 ${i + 1} / ${X.mis.length} · ${tierOf(L).name}`, pattern: m.t, short: '', meaning: m.sit },
      focus: NO_FOCUS,
      // 일본어: 카드 읽기 · 장면 낱말 · 문법 · 첫 마디 · 문장 전체 읽기 힌트 (순서를 알려 주는 힌트는 뒤로)
      hints: isJaText(m.lv[L]) ? jaHints({ c: scene.content, lv: L, ans: m.lv[L], cards: true }) : undefined,
    })),
  );
  const [i, setI] = useState(0);
  const last = i === tasks.length - 1;
  return (
    <StepShell sceneId={sceneId} progress={{ index: i, total: tasks.length }} finished={finished} dev={{ next: last ? undefined : () => setI(i + 1), finish: () => finish() }}>
      <ShadowTask
        key={i}
        task={tasks[i]}
        soundOff={noListen}
        glossOf={isJaText(tasks[i].en) ? jaGloss : undefined}
        jaSplit
        cardSound
        nextLabel={last ? sceneDoneLabel(sceneId, 'mis') : '다음'}
        onNext={() => {
          stopSpeaking();
          if (last) finish();
          else setI(i + 1);
        }}
      />
      {celebrate}
    </StepShell>
  );
}
