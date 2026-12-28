export const MOBILE_INPUT_CSS = `/* Mobile visual-viewport + composer text alignment fix */
@media (max-width: 900px), (pointer: coarse) and (max-height: 500px) {
  html[data-neo-mobile-viewport],
  html[data-neo-mobile-viewport] body {
    height: 100% !important;
    margin: 0 !important;
    overflow: hidden !important;
    overscroll-behavior: none !important;
  }

  html[data-neo-mobile-viewport] body #root {
    position: fixed;
    top: var(--neo-viewport-top, 0px);
    left: 0;
    width: 100%;
    height: var(--neo-viewport-height, 100dvh);
    min-height: 0;
    overflow: hidden;
  }

  /* Critical for iOS Safari / mobile WebKit:
     will-change: transform on a sticky ancestor of contenteditable causes native
     caret & text rendering layers to desync after soft-keyboard viewport shifts. */
  html[data-neo-mobile-viewport] body [class*="_composerSeat"] {
    will-change: auto !important;
    padding-bottom: 0 !important;
    --dsh-composer-text-max-height: min(180px, max(64px, calc(var(--neo-viewport-height, 100dvh) - 280px)));
  }

  /* Unify card, input, Lexical paragraph, and placeholder typography & insets */
  html[data-neo-mobile-viewport] body [data-composer-card] {
    font-size: 16px !important;
    line-height: 24px !important;
  }

  html[data-neo-mobile-viewport] body [data-input-scroll] {
    position: relative;
    min-height: 0;
    scroll-padding-block: 4px;
  }

  html[data-neo-mobile-viewport] body [data-composer-input] {
    /* >= 16px prevents iOS Safari auto-zoom on focus */
    font-size: 16px !important;
    line-height: 24px !important;
    padding: 4px 8px 4px 14px !important;
    text-align: left !important;
    outline: none !important;
    scroll-margin-block: 0 !important;
    box-sizing: border-box !important;
    -webkit-text-size-adjust: 100%;
  }

  html[data-neo-mobile-viewport] body [data-composer-input]:focus,
  html[data-neo-mobile-viewport] body [data-composer-input]:focus-visible {
    outline: none !important;
  }

  html[data-neo-mobile-viewport] body [data-composer-input] p {
    margin: 0 !important;
    padding: 0 !important;
    line-height: 24px !important;
    min-height: 24px;
    text-align: left !important;
  }

  html[data-neo-mobile-viewport] body [data-composer-placeholder] {
    font-size: 16px !important;
    line-height: 24px !important;
    top: 4px !important;
    right: 8px !important;
    bottom: auto !important;
    left: 14px !important;
    margin: 0 !important;
    padding: 0 !important;
    text-align: left !important;
  }

  html[data-neo-mobile-viewport] body [class*="_composerStack"] {
    padding-bottom: max(6px, calc(env(safe-area-inset-bottom, 0px) - 8px)) !important;
  }

  /* Prevent flex justify-content:center negative-scroll clipping on Hero when keyboard opens */
  html[data-neo-mobile-viewport] body [data-phase="hero"] [class*="_scrollBody"],
  html[data-neo-mobile-viewport] body [data-content-phase="hero"] [class*="_scrollBody"] {
    justify-content: safe center;
  }

  html[data-neo-keyboard] body [data-phase="hero"] [class*="_scrollBody"],
  html[data-neo-keyboard] body [data-content-phase="hero"] [class*="_scrollBody"] {
    justify-content: flex-end !important;
  }

  html[data-neo-keyboard] body [class*="_composerHero"] {
    padding-bottom: 4px !important;
  }

  html[data-neo-keyboard] body [class*="_hero"] [data-composer-input] {
    min-height: 36px !important;
  }

  /* Make room for the draft and send controls on short keyboard viewports. */
  html[data-neo-keyboard] body [class*="_headline"] {
    display: none !important;
  }

  html[data-neo-keyboard] body .neot-composer-buddy,
  html[data-neo-keyboard] body .neot-buddy-mark {
    display: none !important;
  }
}`;

export const MOBILE_INPUT_JS = `(() => {
  if (window.__neoMobileInput) return;
  window.__neoMobileInput = true;
  const root = document.documentElement;
  const viewport = window.visualViewport;
  const narrow = window.matchMedia('(max-width: 900px), (pointer: coarse) and (max-height: 500px)');
  let frame = 0;
  let isComposing = false;
  let lastHeight = '';
  let lastTop = '';
  let settleTimers = [];

  function clearSettleTimers() {
    for (const id of settleTimers) clearTimeout(id);
    settleTimers = [];
  }

  function update() {
    frame = 0;
    const active = narrow.matches && (!viewport || Math.abs(viewport.scale - 1) < 0.05);
    root.toggleAttribute('data-neo-mobile-viewport', active);

    const editor = document.activeElement?.closest('[data-composer-input]') || null;
    const vh = viewport ? Math.max(200, Math.round(viewport.height)) : window.innerHeight;
    const vtop = viewport ? Math.max(0, Math.round(viewport.offsetTop)) : 0;
    const kbOpen = active && !!editor && (vh < 520 || (window.innerHeight - vh > 120));
    root.toggleAttribute('data-neo-keyboard', kbOpen);

    if (!active) return;

    // Prevent iOS Safari document scroll from fighting position:fixed #root
    if (editor && (window.scrollY !== 0 || window.scrollX !== 0)) {
      window.scrollTo(0, 0);
    }

    const nextHeight = vh + 'px';
    const nextTop = vtop + 'px';
    if (nextHeight !== lastHeight) {
      lastHeight = nextHeight;
      root.style.setProperty('--neo-viewport-height', nextHeight);
    }
    if (nextTop !== lastTop) {
      lastTop = nextTop;
      root.style.setProperty('--neo-viewport-top', nextTop);
    }

    if (!editor) return;

    // Keep hero scroll body from staying displaced after keyboard resize
    const heroRoot = editor.closest('[data-phase="hero"], [data-content-phase="hero"]');
    if (heroRoot) {
      const heroScroll = heroRoot.querySelector('[class*="_scrollBody"]');
      if (heroScroll && heroScroll.scrollHeight <= heroScroll.clientHeight + 2 && heroScroll.scrollTop !== 0) {
        heroScroll.scrollTop = 0;
      }
    }

    if (isComposing) return;

    const scroll = editor.closest('[data-input-scroll]');
    if (!scroll) return;

    // When draft fits without overflowing, always keep scrollTop at 0 so line 1 never shifts
    if (scroll.scrollHeight <= scroll.clientHeight + 2) {
      if (scroll.scrollTop !== 0) scroll.scrollTop = 0;
      return;
    }

    const selection = window.getSelection();
    if (!selection?.isCollapsed || !selection.rangeCount || !editor.contains(selection.anchorNode)) return;
    let caret = selection.getRangeAt(0).getBoundingClientRect();
    if (!caret.height && !caret.width) {
      const anchor = selection.anchorNode;
      const el = anchor instanceof HTMLElement ? anchor : anchor?.parentElement;
      if (!el) return;
      caret = el.getBoundingClientRect();
    }
    if (!caret.height) return;
    const box = scroll.getBoundingClientRect();
    const maxScroll = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
    if (caret.bottom > box.bottom - 4) {
      scroll.scrollTop = Math.min(maxScroll, scroll.scrollTop + (caret.bottom - box.bottom + 4));
    } else if (caret.top < box.top + 4) {
      scroll.scrollTop = Math.max(0, scroll.scrollTop - (box.top + 4 - caret.top));
    }
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  const scheduleSettle = () => {
    clearSettleTimers();
    schedule();
    for (const delay of [60, 180, 350]) {
      settleTimers.push(setTimeout(schedule, delay));
    }
  };

  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', () => {
    if (root.hasAttribute('data-neo-mobile-viewport') && (window.scrollY !== 0 || window.scrollX !== 0)) {
      window.scrollTo(0, 0);
      schedule();
    }
  }, { passive: true });
  narrow.addEventListener('change', schedule);
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof Element && e.target.closest('[data-composer-input]')) {
      scheduleSettle();
    } else {
      schedule();
    }
  });
  document.addEventListener('focusout', () => {
    scheduleSettle();
  });
  document.addEventListener('compositionstart', () => { isComposing = true; });
  document.addEventListener('compositionend', () => { isComposing = false; schedule(); });
  document.addEventListener('input', schedule);
  document.addEventListener('selectionchange', schedule);
  schedule();
})();`;

const LEGACY_MOBILE_INPUT_RE =
  /<style id="neot-mobile-input">[\s\S]*?<\/style><script>\(\(\)\s*=>\s*\{\s*if\s*\(window\.__neoMobileInput\)[\s\S]*?<\/script>/;

export function patchMobileInputHtml(html) {
  const replacement = `<style id="neot-mobile-input">${MOBILE_INPUT_CSS}</style><script>${MOBILE_INPUT_JS}</script>`;
  if (LEGACY_MOBILE_INPUT_RE.test(html)) {
    return html.replace(LEGACY_MOBILE_INPUT_RE, () => replacement);
  }
  if (html.includes("</head>")) {
    return html.replace("</head>", () => `${replacement}</head>`);
  }
  return html;
}
