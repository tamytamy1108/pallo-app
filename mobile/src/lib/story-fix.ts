/**
 * My Story 문단 규칙 교정 — AI 교정(/ai/feedback · kind fix)이 없을 때 대신 해요 (api/ai.ts).
 * 키워드를 템플릿 빈칸에 그대로 끼워 넣으면 생기는 문법 실수를 고쳐요:
 * - afraid of dark room → afraid of the dark room (관사 없는 단수 명사 앞에 the)
 * - because ghost → because of a ghost (because 뒤에 동사가 없으면 because of + 명사)
 * - 소문자 i → I · 문장 첫 글자 대문자 · 같은 말 두 번(the the) 하나로
 * why: 무엇을 고쳤는지 한국어 한 줄씩
 */
const DET = /^(a|an|the|my|your|his|her|our|their|its|this|that|these|those|some|any|every|each|no|one|two|three|many|much|a lot of)\b/i;
const PRON = /^(i|you|he|she|it|we|they|there|this|that|people|someone|everyone|nobody)\b/i;
const VERBISH = /\b(is|was|were|am|are|be|been|being|have|has|had|do|does|did|can|could|will|would|should|might|must|felt|got|went|made|said|thought|knew|couldn['’]t|didn['’]t|wasn['’]t|don['’]t|doesn['’]t|isn['’]t|[a-z]+ed)\b/i;

const UNCOUNT = new Set('water music food work money time advice homework traffic rain snow english math science art love fear darkness space air fire weather news information travel luggage furniture'.split(' '));

const isBareSingular = (np: string) => {
  const w = np.trim().split(/\s+/);
  if (!w.length || DET.test(np) || PRON.test(np)) return false;
  const last = w[w.length - 1].toLowerCase();
  // -ing(동명사) · 복수(-s) · 고유명사(대문자)는 관사 없이도 돼요
  if (/ing$/.test(w[0].toLowerCase()) || /s$/.test(last) || /^[A-Z]/.test(w[0])) return false;
  // 셀 수 없는 명사 (water · music …)는 관사 없이도 돼요
  if (UNCOUNT.has(last)) return false;
  return w.length <= 3;
};

export function fixStoryParagraph(text: string): { fixed: string; why: string[] } {
  let out = text.replace(/[’]/g, "'");
  const why: string[] = [];

  // afraid of / scared of + 관사 없는 단수 명사 → the
  out = out.replace(/\b(afraid of|scared of)\s+([a-z][a-z ]{0,30}?)(?=[.,!?])/gi, (m, pre: string, np: string) => {
    if (!isBareSingular(np)) return m;
    why.push(`${pre} ${np} → ${pre} the ${np} (셀 수 있는 명사 앞엔 the · a 가 필요해요)`);
    return `${pre} the ${np}`;
  });

  // because + 동사 없는 짧은 명사 → because of (+ a)
  out = out.replace(/\bbecause\s+([^.,!?]{1,30})(?=[.,!?])/gi, (m, rest: string) => {
    const r = rest.trim();
    // 문장이면 그대로 (because sometimes I feel … 처럼 주어가 중간에 와도 · 2026-12-02)
    if (VERBISH.test(r) || PRON.test(r) || /\b(i|you|he|she|it|we|they)\b/i.test(r) || r.split(/\s+/).length > 4) return m;
    // 관사 없이 3낱말 이상 · 복수 주어 + 동사 (because screens block the view)는 문장이에요
    const w = r.split(/\s+/);
    if ((w.length >= 3 && !DET.test(r)) || (!DET.test(r) && w.length >= 2 && /s$/i.test(w[0]))) return m;
    const np = isBareSingular(r) ? `${/^[aeiou]/i.test(r) ? 'an' : 'a'} ${r}` : r;
    why.push(`because ${r} → because of ${np} (because 뒤엔 문장, 명사만 쓰려면 because of)`);
    return `because of ${np}`;
  });

  // 같은 말 두 번 (the the)
  out = out.replace(/\b(\w+)\s+\1\b/gi, (m, w: string) => {
    if (/^(that|had)$/i.test(w)) return m;
    why.push(`${w} ${w} → ${w}`);
    return w;
  });

  // 줄임말 아포스트로피 (dont → don't)
  out = out.replace(/\b(dont|doesnt|didnt|cant|wont|isnt|arent|wasnt|werent|im|ive|youre|theyre|thats|whats)\b/gi, (m: string) => {
    const map: Record<string, string> = { dont: "don't", doesnt: "doesn't", didnt: "didn't", cant: "can't", wont: "won't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", im: "I'm", ive: "I've", youre: "you're", theyre: "they're", thats: "that's", whats: "what's" };
    const r = map[m.toLowerCase()];
    why.push(`${m} → ${r} (줄임말엔 ' 를 넣어요)`);
    return r;
  });

  // 3인칭 단수 + 동사원형 (everyone love → everyone loves)
  out = out.replace(/\b(everyone|everybody|someone|somebody|nobody|he|she|it|my (?:mom|dad|friend|sister|brother))\s+(love|like|want|need|know|think|hate|enjoy|make|get|go|do|have)\b/gi, (_m, sub: string, v: string) => {
    const lv = v.toLowerCase();
    const s3 = lv === 'have' ? 'has' : lv === 'do' ? 'does' : lv === 'go' ? 'goes' : `${lv}s`;
    why.push(`${sub} ${v} → ${sub} ${s3} (한 사람 · everyone 뒤 동사엔 -s)`);
    return `${sub} ${s3}`;
  });

  // it + 형용사 (be 동사 빠짐: it too loud → it's too loud)
  out = out.replace(/\b(it|that)\s+(too|so|very|really)\b/gi, (_m, sub: string, adv: string) => {
    why.push(`${sub} ${adv} → ${sub}'s ${adv} (be 동사가 필요해요)`);
    return `${sub}'s ${adv}`;
  });

  // 소문자 i · 문장 첫 글자
  const capped = out.replace(/\bi\b/g, 'I').replace(/(^|[.!?]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
  if (capped !== out) why.push('문장 첫 글자 · I 는 대문자로');
  out = capped;

  return { fixed: out, why };
}
