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

  /** el 과 stop 사이(stop 은 빼고)에 가로로 잘라 내거나 넘기는 칸이 있으면 true — 그 안에서 넘친 건 안 보여요 */
  const clipsX = (el, stop = document.body) => {
    for (let e = el.parentElement; e && e !== stop; e = e.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(e).overflowX)) return true;
    return false;
  };

  /** 화면 밖으로 삐져나온 칸 (가로로 넘기는 줄 · 숨김 칸 안은 빼고) */
  const overflowX = () => {
    const W = document.documentElement.clientWidth;
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.right <= W + 1 || r.left >= W) continue;
      if (!visible(el) || clipsX(el)) continue;
      out.push({ tag: el.tagName, text: label(el).slice(0, 40), right: Math.round(r.right), W });
    }
    return out.filter((o, i) => !out.slice(0, i).some((p) => p.text === o.text)).slice(0, 10);
  };

  /** 보이는 이미지 중 못 불러온 것 (프로필 · 포스터가 비어 보이는 원인) */
  const brokenImages = () =>
    [...document.querySelectorAll('img')].filter((i) => visible(i) && i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:')).map((i) => i.src.slice(0, 120));

  const hasText = (text) => [...document.querySelectorAll('body *')].some((el) => visible(el) && label(el).includes(text));
  const byTextExists = (text) => [...document.querySelectorAll('body *')].some((el) => visible(el) && label(el) === text);

  /**
   * 테두리 칸 밖으로 삐져나온 것 (가로): 테두리가 있는 칸 안의 알약 · 글 · 그림이 칸의 왼쪽 · 오른쪽 선에 걸치거나 넘으면 (선 안쪽에 있어야 해요).
   * 가로로 넘기는 칸 · 잘라 내는 칸(overflow 숨김) 안은 넘어가도 안 보여서 빼요.
   * 일부러 칸 밖에 거는 장식(말풍선 꼬리 · 틀림 ✕ 배지처럼 absolute 로 붙인 것)과 그 안은 빼요 — 칸 흐름 안의 것만 봐요.
   */
  const outlineCross = () => {
    const out = [];
    const hung = (c, card) => {
      for (let e = c; e && e !== card; e = e.parentElement) if (/^(absolute|fixed)$/.test(getComputedStyle(e).position)) return true;
      return false;
    };
    for (const card of document.querySelectorAll('div')) {
      const s = getComputedStyle(card);
      const bl = parseFloat(s.borderLeftWidth), br = parseFloat(s.borderRightWidth);
      if (!(bl > 0 && br > 0)) continue;
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) continue;
      const r = card.getBoundingClientRect();
      if (r.width < 24 || r.height < 12 || !visible(card)) continue;
      // 선 안쪽 끝 (선 위에 걸친 것도 잡아요)
      const L = r.left + bl, R = r.right - br;
      for (const c of card.querySelectorAll('div,span,img,svg')) {
        const cr = c.getBoundingClientRect();
        if (cr.width < 1 || cr.height < 1) continue;
        const over = Math.max(L - cr.left, cr.right - R);
        if (over <= 0.5 || hung(c, card) || clipsX(c, card) || !visible(c)) continue;
        out.push({ card: label(card).slice(0, 40), inner: label(c).slice(0, 30), over: Math.round(over * 10) / 10 });
        break;
      }
    }
    return out.filter((o, i) => !out.slice(0, i).some((p) => p.card === o.card && p.inner === o.inner)).slice(0, 10);
  };

  /**
   * % 너비가 겹쳐 쪼그라든 칸: 제 내용에 맞춰 줄어든 부모(옆에 남는 자리가 있어요) 안에서 max-width % 를 또 받아
   * 부모 안쪽보다 좁고 제 내용보다도 좁은 칸 — 알약이 삐져나오거나 글이 괜히 줄바꿈돼요 (상황 맵 대화 '자연스럽게 말하기' 칸 2026-12-08).
   * 너비는 offsetWidth 로 재요 (나타날 때 0.97 → 1 로 커지는 움직임에 흔들리지 않게).
   */
  const pctSqueeze = () => {
    const out = [];
    const inner = (e) => { const s = getComputedStyle(e); return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
    for (const el of document.querySelectorAll('div')) {
      const mw = getComputedStyle(el).maxWidth;
      if (!mw.endsWith('%') || parseFloat(mw) >= 100 || !visible(el)) continue;
      const parent = el.parentElement;
      const holder = parent && parent.parentElement;
      if (!parent || !holder) continue;
      // 부모가 자리를 다 쓰고 있으면 % 는 일부러 둔 한도예요
      if (parent.offsetWidth >= inner(holder) - 1) continue;
      const w = el.offsetWidth;
      if (w >= inner(parent) - 1) continue;
      const keep = [el.style.maxWidth, el.style.width];
      el.style.maxWidth = 'none';
      el.style.width = 'max-content';
      const need = el.offsetWidth;
      el.style.maxWidth = keep[0];
      el.style.width = keep[1];
      if (need > w + 1) out.push({ text: label(el).slice(0, 40), w, need, maxWidth: mw });
    }
    return out.slice(0, 10);
  };

  /**
   * 대화 칸 양옆 간격: 글에 맞추는 칸(HugView · data-hug)은 글 · 알약의 오른쪽 끝 → 칸 안쪽 오른쪽 끝이 3 이하여야 해요
   * (왼쪽은 안쪽 여백 그대로라, 오른쪽만 넓으면 양옆이 달라 보여요 · 사용자 2026-12-08). 말풍선 안 듣기 버튼처럼 얹은 것은 빼고 재요.
   */
  const looseBubble = () => {
    const out = [];
    const range = document.createRange();
    for (const box of document.querySelectorAll('[data-hug]')) {
      if (!visible(box)) continue;
      const r = box.getBoundingClientRect();
      const k = box.offsetWidth / r.width || 1;
      const s = getComputedStyle(box);
      const inR = r.right - (parseFloat(s.borderRightWidth) + parseFloat(s.paddingRight)) / k;
      const hungIn = (e) => { for (; e && e !== box; e = e.parentElement) if (/^(absolute|fixed)$/.test(getComputedStyle(e).position)) return true; return false; };
      let right = -Infinity;
      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || hungIn(n.parentElement)) continue;
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) if (q.width) right = Math.max(right, q.right);
      }
      for (const el of box.querySelectorAll('*')) {
        if (hungIn(el)) continue;
        const es = getComputedStyle(el);
        const bg = es.backgroundColor;
        const drawn = el.tagName === 'svg' || el.tagName === 'IMG' || parseFloat(es.borderLeftWidth) > 0 || parseFloat(es.borderRightWidth) > 0 || (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg));
        if (drawn) { const q = el.getBoundingClientRect(); if (q.width) right = Math.max(right, q.right); }
      }
      // 얹은 것(듣기 버튼)이 없으면 오른쪽 안쪽 여백도 왼쪽과 같아야 해요 (듣기를 끈 말풍선에 듣기 자리 48 이 남으면 안 돼요)
      const lifted = [...box.querySelectorAll('*')].some((e) => /^(absolute|fixed)$/.test(getComputedStyle(e).position) && visible(e));
      const padGap = parseFloat(s.paddingRight) - parseFloat(s.paddingLeft);
      if (!lifted && padGap > 3) { out.push({ text: label(box).slice(0, 40), gap: Math.round(padGap) }); continue; }
      if (!Number.isFinite(right)) continue;
      const gap = (inR - right) * k;
      if (gap > 3) out.push({ text: label(box).slice(0, 40), gap: Math.round(gap) });
    }
    return out.slice(0, 10);
  };

  /** 보이는 쓰기 칸 중 맨 아래 것 (체크 · 숨김 칸 빼고) */
  const textField = () => {
    const all = [...document.querySelectorAll('textarea,input')].filter((e) => !e.readOnly && !e.disabled && (e.tagName === 'TEXTAREA' || /^(text|search|email|url|tel|)$/.test(e.type)) && visible(e));
    all.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom);
    return all.pop() || null;
  };

  window.__qa = { byText, byId, boxes, clipped, overflowX, outlineCross, pctSqueeze, looseBubble, textField, brokenImages, hasText, byTextExists, label };
  return true;
})()
`;
