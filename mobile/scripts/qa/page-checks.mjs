/**
 * 페이지 안에 심는 검사 도구 (window.__qa). RN 웹이 그린 DOM 을 읽어요:
 * testID → data-testid, numberOfLines → text-overflow: ellipsis(1줄) · -webkit-line-clamp(여러 줄), 버튼 → role="button".
 */
export const PAGE_CHECKS = String.raw`
(() => {
  if (window.__qa) return true;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    }
    return true;
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  };
  const label = (el) => (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim();
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };

  /** 글자(또는 aria-label)가 같은 것 중 가장 작은(안쪽) 보이는 요소 — 같은 글이 여럿이면 화면 안 · 위쪽 먼저 */
  const byText = (text, exact = true) => {
    const all = [...document.querySelectorAll('body *')].filter((el) => {
      const t = label(el);
      return (exact ? t === text : t.includes(text)) && visible(el);
    });
    const leaves = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
    // 화면 안 먼저 → 작은 칸 먼저 (팝업 뒤 어두운 바탕도 aria-label '닫기' 라서, 화면 전체 크기 칸은 뒤로) → 위쪽 먼저
    const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
    leaves.sort((a, b) => Number(inView(b)) - Number(inView(a)) || area(a) - area(b) || a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const el = leaves[0];
    if (!el) return null;
    // 누를 수 있는 가장 가까운 조상
    const hit = el.closest('[role=button],[role=tab],[role=link],a,button') || el;
    hit.scrollIntoView({ block: 'center', inline: 'nearest' });
    return box(hit);
  };
  const byId = (id) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    if (!el || !visible(el)) return null;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    return box(el);
  };
  const boxes = (prefix) => [...document.querySelectorAll('[data-testid^="' + prefix + '"]')].filter(visible).map((el) => ({ id: el.dataset.testid, ...box(el) }));

  /** 잘린 글자: 한 줄 … · 여러 줄 … 이 실제로 넘쳤는지 (글자가 칸보다 넓거나 높음) */
  const clipped = (within) => {
    const out = [];
    for (const el of document.querySelectorAll('div,span')) {
      if (within && !el.closest('[data-testid^="' + within + '"]')) continue;
      const s = getComputedStyle(el);
      const one = s.textOverflow === 'ellipsis';
      const multi = s.webkitLineClamp && s.webkitLineClamp !== 'none';
      if (!one && !multi) continue;
      if (!visible(el)) continue;
      // 여러 줄 제한(numberOfLines ≥ 2)은 웹에서 text-overflow: ellipsis 도 같이 붙어서, 폭만 재면 셋째 줄이 잘린 걸 못 봤어요 → 둘 다 재요 (2026-12-07)
      const over = el.scrollWidth > el.clientWidth + 1 || (multi && el.scrollHeight > el.clientHeight + 2);
      if (!over) continue;
      // 버튼 = 작은 누름 칸 (카드 전체를 누르는 큰 칸은 버튼으로 안 봐요)
      const near = el.closest('[role=button]');
      const nb = near && near.getBoundingClientRect();
      const btn = nb && nb.height <= 64 && nb.width < innerWidth * 0.8 ? near : null;
      out.push({ text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60), lines: multi ? Number(s.webkitLineClamp) : 1, button: btn ? label(btn).slice(0, 40) : null });
    }
    return out;
  };

  /** 화면 밖으로 삐져나온 칸 (가로로 넘기는 줄 · 숨김 칸 안은 빼고) */
  const overflowX = () => {
    const W = document.documentElement.clientWidth;
    const out = [];
    const scroller = (el) => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.right <= W + 1 || r.left >= W) continue;
      if (!visible(el) || scroller(el)) continue;
      out.push({ tag: el.tagName, text: label(el).slice(0, 40), right: Math.round(r.right), W });
    }
    return out.filter((o, i) => !out.slice(0, i).some((p) => p.text === o.text)).slice(0, 10);
  };

  /** 보이는 이미지 중 못 불러온 것 (프로필 · 포스터가 비어 보이는 원인) */
  const brokenImages = () =>
    [...document.querySelectorAll('img')].filter((i) => visible(i) && i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:')).map((i) => i.src.slice(0, 120));

  const hasText = (text) => [...document.querySelectorAll('body *')].some((el) => visible(el) && label(el).includes(text));
  const byTextExists = (text) => [...document.querySelectorAll('body *')].some((el) => visible(el) && label(el) === text);

  window.__qa = { byText, byId, boxes, clipped, overflowX, brokenImages, hasText, byTextExists, label };
  return true;
})()
`;
