(() => {
  if (window.__DSH_NEOT_COMPANION_INIT__) return;
  window.__DSH_NEOT_COMPANION_INIT__ = true;

  // Clean up any legacy sidebar-hiding state so the native left sidebar stays intact
  try { localStorage.removeItem("dsh_single_dialog_focus_v1"); } catch {}
  document.documentElement.removeAttribute("data-dsh-focus");
  for (const el of document.querySelectorAll(".dsh-focus-hide-sidebar")) {
    el.classList.remove("dsh-focus-hide-sidebar");
  }
  const existingFrame = document.querySelector("[data-dsh-orig-cols]");
  if (existingFrame && existingFrame.dataset.dshOrigCols) {
    existingFrame.style.gridTemplateColumns = existingFrame.dataset.dshOrigCols;
    delete existingFrame.dataset.dshOrigCols;
  }

  const DRAWER_STATE_KEY = "neot_companion_drawer_open_v1";
  const WIDE_MQ = window.matchMedia("(min-width: 1120px)");

  function loadDrawerOpen() {
    try {
      const saved = localStorage.getItem(DRAWER_STATE_KEY);
      return saved === "1";
    } catch {
      return false;
    }
  }
  function saveDrawerOpen(open) {
    try { localStorage.setItem(DRAWER_STATE_KEY, open ? "1" : "0"); } catch {}
  }

  let drawerOpen = loadDrawerOpen();
  let activeTab = "activity"; // activity | files | custom
  const DONE_COLLAPSED_KEY = "neot_companion_done_collapsed_v1";
  const EXPANDED_ID_KEY = "neot_companion_expanded_id_v1";
  let expandedId = (() => { try { return sessionStorage.getItem(EXPANDED_ID_KEY) || null; } catch { return null; } })();
  let detailMenuOpen = false;
  let doneCollapsed = (() => { try { const v = localStorage.getItem(DONE_COLLAPSED_KEY); return v === null ? null : v === "1"; } catch { return null; } })();
  const expandedEarlierMap = Object.create(null);
  function setExpandedId(id) {
    expandedId = id || null;
    detailMenuOpen = false;
    try {
      if (expandedId) sessionStorage.setItem(EXPANDED_ID_KEY, expandedId);
      else sessionStorage.removeItem(EXPANDED_ID_KEY);
    } catch {}
  }
  let showCreateForm = false;
  let filesScope = "dossiers";
  let filesList = [];
  let filesLoading = false;
  let filePreview = null;
  let savingCustom = false;
  let customToast = "";
  let memoryQuery = "";
  let memoryData = { impressions: [], threads: [], counts: { impressions: 0, threads: 0 } };
  let memoryLoaded = false;
  let memoryLoading = false;
  let memoryExpandedKey = null;
  let showPrefsEditor = false;
  let memorySearchTimer = null;

  async function fetchMemories(q = memoryQuery) {
    memoryLoading = true;
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      const r = await fetch(`${getApiBase()}/memories${qs}`, { credentials: "same-origin", cache: "no-store" });
      if (r.ok) {
        memoryData = await r.json();
        memoryLoaded = true;
      }
    } catch {}
    memoryLoading = false;
    renderDrawer();
  }

  let overviewLoaded = Boolean(window.__NEOT_PRIMARY_BOOT__?.initialOverview);
  let overview = window.__NEOT_PRIMARY_BOOT__?.initialOverview || {
    dossiers: [],
    schedules: [],
    companion: {
      name: "Neot",
      persona: "",
      customInstructions: "",
      autoResumeMainThread: true,
      primarySessionId: "",
      autoTrackTasks: true,
      injectTaskBoard: true,
      memoryEnabled: true,
      memoryBudgetChars: 2400,
      memoryMinScore: 1.5,
    },
    primarySession: {
      sessionId: "",
      title: "",
      pinnedSessionId: "",
      autoResume: true,
    },
    organizer: {
      topicCount: 0,
      preferenceCount: 0,
      lastRunAt: null,
      lastError: null,
    },
    everos: { ok: false },
    counts: { total: 0, active: 0, attention: 0, cleanable: 0 },
  };

  function getApiBase() {
    const baseEl = document.querySelector("base");
    if (baseEl && baseEl.getAttribute("href")) {
      return new URL("api/dossiers", baseEl.href).pathname.replace(/\/$/, "");
    }
    if (location.pathname === "/ai" || location.pathname.startsWith("/ai/")) {
      return "/ai/api/dossiers";
    }
    return "/api/dossiers";
  }

  // Refined 1.5px stroke monochrome icons
  const ICON_PANEL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="8.5" x2="13.5" y2="8.5"/><circle cx="16.5" cy="8.5" r="2.1"/><line x1="10.5" y1="15.5" x2="20" y2="15.5"/><circle cx="7.5" cy="15.5" r="2.1"/></svg>';
  const ICON_CLOSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  const ICON_PLUS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  const ICON_FILE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.5L14.5 2z"/><polyline points="14 2 14 7 19 7"/></svg>';
  const ICON_BACK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
  const ICON_CLOCK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><polyline points="12 7.5 12 12 15 13.8"/></svg>';
  const ICON_MAIN_THREAD = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c.7 4.4 4.6 8.3 9 9-4.4.7-8.3 4.6-9 9-.7-4.4-4.6-8.3-9-9 4.4-.7 8.3-4.6 9-9Z"/></svg>';
  const ICON_NEW_SIDE_CHAT = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';

  const style = document.createElement("style");
  style.id = "neot-companion-style";
  style.textContent = `
    :root {
      --neot-cp-width: 356px;
      /* Tailored Botanical Sage & Warm Porcelain Palette */
      --neot-cp-sage: #5E836F;
      --neot-cp-sage-deep: #466856;
      --neot-cp-sage-ink: #355243;
      --neot-cp-sage-soft: rgba(78, 114, 95, 0.11);
      --neot-cp-amber: #E2A018;
      --neot-cp-amber-ink: #A87005;
      --neot-cp-bg: #FCFBF9;
      --neot-cp-surface: #FFFFFF;
      --neot-cp-bubble: #F3F1ED;
      --neot-cp-panel: #F6F4F0;
      --neot-cp-hover: rgba(18, 17, 16, 0.042);
      --neot-cp-ink: #161514;
      --neot-cp-muted: rgba(22, 21, 20, 0.54);
      --neot-cp-faint: rgba(22, 21, 20, 0.36);
      --neot-cp-hairline: rgba(22, 21, 20, 0.075);
      --neot-cp-hairline-strong: rgba(22, 21, 20, 0.13);
      --neot-cp-drawer-bg: rgba(252, 251, 249, 0.92);
      --neot-cp-ease: cubic-bezier(0.22, 1, 0.36, 1);
    }
    html[data-neo-theme="dark"] {
      --neot-cp-sage: #7BA38E;
      --neot-cp-sage-deep: #4D705E;
      --neot-cp-sage-ink: #9BC0AC;
      --neot-cp-sage-soft: rgba(123, 163, 142, 0.16);
      --neot-cp-amber: #EBB238;
      --neot-cp-amber-ink: #F3C45E;
      --neot-cp-bg: #111110;
      --neot-cp-surface: #1A1918;
      --neot-cp-bubble: #1C1B19;
      --neot-cp-panel: #191816;
      --neot-cp-hover: rgba(245, 242, 235, 0.055);
      --neot-cp-ink: #F3F1EC;
      --neot-cp-muted: rgba(243, 241, 236, 0.56);
      --neot-cp-faint: rgba(243, 241, 236, 0.34);
      --neot-cp-hairline: rgba(243, 241, 236, 0.075);
      --neot-cp-hairline-strong: rgba(243, 241, 236, 0.14);
      --neot-cp-drawer-bg: rgba(20, 19, 18, 0.92);
    }

    /* =====================================================================
       PRIMARY CONTINUOUS THREAD — HIGH-CRAFT EDITORIAL × DOT AESTHETIC
       ===================================================================== */

    /* Porcelain / Obsidian canvas + intimate Dot column width (680px) */
    html[data-neot-primary-view="1"] body,
    html[data-neot-primary-view="1"] body #root [class*="_centerCol"] {
      background: var(--neot-cp-bg) !important;
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }
    html[data-neot-primary-view="1"] body #root [class*="_body"]:has([data-conversation-scroll]) {
      --dsh-chat-content-width: min(calc(100% - 32px), 680px) !important;
      --dsh-composer-card-max-width: min(calc(100% - 16px), 712px) !important;
    }

    /* Hide noisy developer chrome in Primary Continuous Thread (context injection rows & bottom token dock ONLY;
       NEVER hide [data-queue-dock] which holds queued / supplementary messages above the composer!) */
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="context"],
    html[data-neot-primary-view="1"] body #root [class*="_contextRow"],
    html[data-neot-primary-view="1"] body #root [class*="_composerSeat"] [data-composer-dock] {
      display: none !important;
    }

    /* Seamless compact header with soft atmospheric fade */
    html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) {
      min-height: 44px !important;
      padding: 8px 18px 4px !important;
      border-bottom: none !important;
      background: linear-gradient(180deg, var(--neot-cp-bg) 55%, color-mix(in srgb, var(--neot-cp-bg) 0%, transparent) 100%) !important;
    }
    html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) [class*="_titleCluster"],
    html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) [class*="_crumbs"],
    html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) [class*="_headerActions"] {
      visibility: hidden !important;
      pointer-events: none !important;
    }
    html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) [class*="_titleRow"] {
      justify-content: flex-end !important;
    }

    /* Hide peeking composer mascot in Primary Thread for quiet focus */
    html[data-neot-primary-view="1"] body #root .neot-composer-buddy,
    html[data-neot-primary-view="1"] body #root [data-composer-card]::before {
      display: none !important;
    }

    /* Generous conversational turn rhythm */
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="user"],
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="user-message"],
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="steering"],
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]) {
      margin-top: 16px;
    }

    /* Tailored Botanical Sage User Bubble — rich satin depth, crisp white ink */
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] {
      border-radius: 21px 21px 6px 21px !important;
      padding: 10px 17px !important;
      background: linear-gradient(180deg, #527563 0%, #446554 100%) !important;
      color: #FFFFFF !important;
      border: none !important;
      box-shadow:
        0 1px 2px rgba(24, 46, 35, 0.14),
        0 4px 14px -4px rgba(38, 68, 53, 0.22),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.18) !important;
      font-size: 15px !important;
      line-height: 1.58 !important;
      letter-spacing: -0.005em;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] {
      background: linear-gradient(180deg, #4B6E5C 0%, #3E5D4D 100%) !important;
      color: #F6F8F7 !important;
      box-shadow:
        0 1px 3px rgba(0, 0, 0, 0.28),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.12) !important;
    }

    /* High-contrast quotes, inline references, links & code inside Sage User Bubble */
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] {
      color: rgba(255, 255, 255, 0.96) !important;
      background: rgba(255, 255, 255, 0.16) !important;
      border-radius: 8px !important;
      padding: 2px 8px 2px 6px !important;
      max-width: 100% !important;
      vertical-align: middle !important;
    }
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] [class*="_source_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] [class*="_inlineBody_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] [class*="_marker_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] span,
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_quote_"] svg {
      color: rgba(255, 255, 255, 0.94) !important;
    }
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_refChip_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_slashChip_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] [class*="_fileMention_"],
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] a {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.16) !important;
      padding: 1px 6px !important;
      border-radius: 6px !important;
      text-decoration-color: rgba(255, 255, 255, 0.65) !important;
    }
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] code,
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] blockquote {
      color: rgba(255, 255, 255, 0.95) !important;
      background: rgba(255, 255, 255, 0.14) !important;
      border-color: rgba(255, 255, 255, 0.38) !important;
    }
    html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_referenceSummary_"] {
      color: var(--neot-cp-muted) !important;
    }

    /* Crisp, legible blockquotes & citations inside Assistant Porcelain / Obsidian Bubbles */
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] blockquote {
      color: #2B2926 !important;
      border-left: 2.5px solid #5E836F !important;
      background: rgba(94, 131, 111, 0.07) !important;
      padding: 6px 12px !important;
      border-radius: 0 8px 8px 0 !important;
    }
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] blockquote p {
      color: #2B2926 !important;
    }
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] a,
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_fileMention_"] {
      color: #2F5A45 !important;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] blockquote {
      color: #E3E0D8 !important;
      border-left-color: #7BA38E !important;
      background: rgba(123, 163, 142, 0.10) !important;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] blockquote p {
      color: #E3E0D8 !important;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_markdown_"] a,
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"] [class*="_fileMention_"] {
      color: #93C4AA !important;
    }

    /* Crisp quote chip inside Composer (light & dark) */
    body #root [data-composer-card] [class*="_quote_"] {
      color: #2E5743 !important;
      background: rgba(78, 114, 95, 0.10) !important;
      padding: 2px 8px 2px 6px !important;
      border-radius: 7px !important;
    }
    body #root [data-composer-card] [class*="_quote_"] [class*="_source_"],
    body #root [data-composer-card] [class*="_quote_"] [class*="_inlineBody_"] {
      color: #2B2926 !important;
    }
    html[data-neo-theme="dark"] body #root [data-composer-card] [class*="_quote_"] {
      color: #9CC8B0 !important;
      background: rgba(123, 163, 142, 0.16) !important;
    }
    html[data-neo-theme="dark"] body #root [data-composer-card] [class*="_quote_"] [class*="_source_"],
    html[data-neo-theme="dark"] body #root [data-composer-card] [class*="_quote_"] [class*="_inlineBody_"] {
      color: #E6E3DC !important;
    }

    /* Assistant replies stay clean & bubble-free directly on the canvas (like regular sessions) */
    html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) [class*="_root"] > [class*="_body"] {
      font-size: 15px;
      line-height: 1.68;
      letter-spacing: -0.005em;
    }

    /* Fix ugly inline Markdown images colliding horizontally with text/links:
       promote image buttons to clean block cards with crisp rounding & balanced max size */
    body #root [class*="_markdown_"] [class*="_imageButton_"] {
      display: block !important;
      margin: 10px 0 !important;
      width: fit-content;
      max-width: 100%;
      border-radius: 12px !important;
      overflow: hidden;
      box-shadow:
        0 2px 10px rgba(22, 21, 20, 0.08),
        inset 0 0 0 0.5px rgba(22, 21, 20, 0.08);
    }
    html[data-neo-theme="dark"] body #root [class*="_markdown_"] [class*="_imageButton_"] {
      box-shadow:
        0 4px 14px rgba(0, 0, 0, 0.35),
        inset 0 0 0 0.5px rgba(255, 255, 255, 0.08);
    }
    body #root [class*="_markdown_"] [class*="_imageButton_"] img,
    body #root [class*="_markdown_"] [class*="_imageButton_"] [class*="_image_"] {
      display: block !important;
      max-width: min(100%, 440px) !important;
      max-height: 300px !important;
      width: auto !important;
      height: auto !important;
      object-fit: contain;
      border-radius: 12px !important;
    }

    /* Compact, refined pill for collapsed [data-turn-trigger] ("自动化任务") instead of a full-width beige brick */
    body #root [data-turn-trigger]:not(:has([aria-expanded="true"])) {
      width: fit-content !important;
      max-width: 100%;
      border-radius: 999px !important;
      background: var(--neot-cp-panel) !important;
      border: 0.5px solid var(--neot-cp-hairline-strong) !important;
    }
    body #root [data-turn-trigger]:not(:has([aria-expanded="true"])) [class*="_header"] {
      padding: 5px 12px !important;
      gap: 7px !important;
      line-height: 18px !important;
    }
    body #root [data-turn-trigger]:not(:has([aria-expanded="true"])) [class*="_title"] {
      flex: none !important;
      font-size: 12.5px !important;
      font-weight: 500;
    }
    body #root [data-turn-trigger]:not(:has([aria-expanded="true"])) [class*="_time"] {
      margin-left: 2px !important;
      opacity: 0.72;
    }
    body #root [data-turn-trigger]:has([aria-expanded="true"]) {
      width: 100%;
      max-width: 720px;
      border-radius: 14px !important;
      background: var(--neot-cp-panel) !important;
      border: 0.5px solid var(--neot-cp-hairline-strong) !important;
    }
    body #root [data-turn-trigger]:has([aria-expanded="true"]) [class*="_header"] {
      padding: 9px 14px !important;
    }
    body #root [data-turn-trigger]:has([aria-expanded="true"]) [class*="_title"] {
      font-size: 13px !important;
      font-weight: 500;
    }

    /* Guarantee chat transcript & [data-turn-tail] NEVER paint over the sticky composer card
       (isolates transcript stacking context at z-index 1 strictly below composerSeat at z-index 20) */
    body #root [data-conversation-scroll] [class*="_viewArea"] {
      position: relative !important;
      z-index: 1 !important;
      isolation: isolate !important;
    }
    body #root [data-conversation-scroll] [class*="_composerSeat"] {
      z-index: 20 !important;
      isolation: isolate !important;
    }
    html[data-neot-primary-view="1"] body #root [data-conversation-scroll] [class*="_composerSeat"] {
      padding-top: 8px;
      background: linear-gradient(
        180deg,
        color-mix(in srgb, var(--neot-cp-bg) 0%, transparent) 0px,
        var(--neot-cp-bg) 28px
      ) !important;
    }
    /* Desktop composer breathing lift: keep floating ceramic pill comfortably raised off the bottom edge */
    @media (min-width: 901px) {
      html body #root [class*="_composerSeat"],
      html[data-neo-app-nav] body #root [class*="_composerSeat"] {
        padding-bottom: 0 !important;
      }
      html body #root [class*="_composerStack"],
      html[data-neo-app-nav] body #root [class*="_composerStack"] {
        padding-bottom: 26px !important;
      }
    }

    html[data-neot-primary-view="1"] body #root [data-conversation-scroll] [class*="_viewArea"] [class*="_scroll"] {
      padding-bottom: 36px !important;
    }

    /* Unify composer card, contenteditable input, Lexical <p>, and placeholder
       to identical font-family, font-size, line-height, and insets so text never
       shifts between unfocused placeholder, focused empty caret, and typed text
       (overrides base 16px/26px mismatch on [data-composer-input]). */
    body #root [data-composer-card] {
      font-family: var(--dsw-font-family) !important;
      font-size: 15px !important;
      line-height: 24px !important;
      letter-spacing: 0 !important;
    }
    @media (max-width: 900px), (pointer: coarse) {
      body #root [data-composer-card] {
        font-size: 16px !important;
        line-height: 24px !important;
      }
    }
    body #root [data-composer-input] {
      font-family: inherit !important;
      font-size: inherit !important;
      line-height: 24px !important;
      letter-spacing: inherit !important;
      padding: 4px 8px 4px 14px !important;
      margin: 0 !important;
      outline: none !important;
      box-sizing: border-box !important;
    }
    body #root [data-composer-input]:focus,
    body #root [data-composer-input]:focus-visible {
      outline: none !important;
    }
    body #root [data-composer-input] p {
      margin: 0 !important;
      padding: 0 !important;
      font-family: inherit !important;
      font-size: inherit !important;
      line-height: 24px !important;
      min-height: 24px !important;
      letter-spacing: inherit !important;
    }
    body #root [data-composer-placeholder] {
      top: 4px !important;
      right: 8px !important;
      bottom: auto !important;
      left: 14px !important;
      margin: 0 !important;
      padding: 0 !important;
      font-family: inherit !important;
      font-size: inherit !important;
      line-height: 24px !important;
      letter-spacing: inherit !important;
    }

    /* Floating Ceramic Pill Composer — #root specificity cleanly overrides neot-harness-20261212.css */
    html[data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card] {
      border-radius: 26px !important;
      background: var(--neot-cp-surface) !important;
      border: 0.5px solid var(--neot-cp-hairline-strong) !important;
      box-shadow:
        0 1px 2px rgba(22, 21, 20, 0.03),
        0 12px 34px -10px rgba(22, 21, 20, 0.09) !important;
      padding-top: 10px !important;
      margin-bottom: 10px !important;
      transition: border-color 180ms ease, box-shadow 220ms var(--neot-cp-ease) !important;
    }
    html[data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card]:focus-within {
      border-color: color-mix(in srgb, var(--neot-cp-sage) 55%, var(--neot-cp-hairline-strong)) !important;
      box-shadow:
        0 0 0 3px rgba(78, 114, 95, 0.09),
        0 14px 38px -10px rgba(22, 21, 20, 0.12) !important;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card] {
      background: #1B1A18 !important;
      border-color: rgba(255, 255, 255, 0.10) !important;
      box-shadow:
        0 2px 6px rgba(0, 0, 0, 0.28),
        0 14px 38px -10px rgba(0, 0, 0, 0.50) !important;
    }
    html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card]:focus-within {
      border-color: rgba(123, 163, 142, 0.48) !important;
      box-shadow:
        0 0 0 3px rgba(123, 163, 142, 0.14),
        0 16px 42px -10px rgba(0, 0, 0, 0.58) !important;
    }
    html[data-neot-primary-view="1"] body #root [data-composer-card] button[class*="_add"],
    html[data-neot-primary-view="1"] body #root [data-composer-card] button.neo-photo-button,
    html[data-neot-primary-view="1"] body #root [data-composer-card] button.dsh-lv-call-trigger {
      border-radius: 999px !important;
    }
    html[data-neot-primary-view="1"] body #root [data-composer-card] button[data-composer-action] {
      border-radius: 999px !important;
    }
    html[data-neot-primary-view="1"] body #root [data-composer-card] button[data-composer-action="send"]:not(:disabled),
    html[data-neot-primary-view="1"] body #root [data-composer-card] button[data-composer-action="continue"]:not(:disabled) {
      background: linear-gradient(180deg, #527563 0%, #446554 100%) !important;
      color: #FFFFFF !important;
      border-radius: 999px !important;
      box-shadow: 0 2px 6px rgba(42, 70, 56, 0.24), inset 0 0.5px 0 rgba(255, 255, 255, 0.2) !important;
      transition: transform 120ms var(--neot-cp-ease), opacity 140ms ease !important;
    }
    html[data-neot-primary-view="1"] body #root [data-composer-card] button[data-composer-action="send"]:not(:disabled):active {
      transform: translateY(-2px) scale(0.94) !important;
    }

    /* =====================================================================
       SIDEBAR "主对话" — SOLE TOP HERO ENTRY, PIXEL-ALIGNED TO .panelRow
       ("新会话" / side-chat creation is demoted cleanly into the workspace header)
       ===================================================================== */
    body #root [class*="_sidebarCol"] [class*="_newSessionRow"] {
      display: none !important;
    }
    #neot-sidebar-primary-wrap {
      flex: none;
      margin: 0 calc(var(--dsh-sidebar-paint-inset, 3px) + 1px) 8px;
      padding: 0;
      box-sizing: border-box;
    }
    [data-sidebar-collapsed] #neot-sidebar-primary-wrap {
      margin: 0 0 12px;
      display: flex;
      justify-content: center;
    }
    #neot-sidebar-primary-btn {
      position: relative;
      width: 100%;
      height: 38px;
      padding: 0 calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px) - 1px);
      border-radius: var(--dsw-radius-md, 12px);
      border: none;
      background: var(--neot-cp-surface);
      box-shadow: inset 0 0 0 0.5px var(--neot-cp-hairline-strong), 0 1px 2px rgba(22, 21, 20, 0.03);
      color: var(--neot-cp-ink);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      line-height: 22px;
      letter-spacing: 0;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: var(--dsh-sidebar-label-gap, 6px);
      cursor: pointer;
      box-sizing: border-box;
      transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 110ms var(--neot-cp-ease);
    }
    #neot-sidebar-primary-btn svg {
      flex: none;
      display: block;
    }
    #neot-sidebar-primary-btn:hover {
      background: var(--neot-cp-panel);
      box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--neot-cp-sage) 45%, var(--neot-cp-hairline-strong));
    }
    #neot-sidebar-primary-btn:active { transform: scale(0.985); }
    #neot-sidebar-primary-btn[data-active="0"] {
      background: linear-gradient(180deg, #527563 0%, #446554 100%);
      color: #FFFFFF;
      font-weight: 520;
      box-shadow:
        0 1px 3px rgba(28, 52, 40, 0.18),
        0 4px 12px -4px rgba(38, 68, 53, 0.24),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.18);
    }
    #neot-sidebar-primary-btn[data-active="0"]:hover {
      background: linear-gradient(180deg, #527563 0%, #446554 100%);
      opacity: 0.94;
    }
    #neot-sidebar-primary-btn[data-active="1"] {
      background: var(--neot-cp-sage-soft);
      color: var(--neot-cp-sage-ink);
      font-weight: 500;
      box-shadow: none;
    }
    #neot-sidebar-primary-btn[data-active="1"]:hover {
      background: color-mix(in srgb, var(--neot-cp-sage) 16%, transparent);
    }
    [data-sidebar-collapsed] #neot-sidebar-primary-btn {
      width: 36px;
      height: 36px;
      padding: 0;
      justify-content: center;
      border-radius: var(--dsw-radius-md, 12px);
    }
    [data-sidebar-collapsed] #neot-sidebar-primary-btn .neot-sp-label { display: none; }

    /* Quiet native-geometry "+" side-chat trigger inside workspace section header */
    #neot-side-chat-new-btn {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: var(--dsw-radius-sm, 8px);
      padding: 0;
      background: transparent;
      color: var(--dsw-alias-label-secondary);
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease;
    }
    #neot-side-chat-new-btn:hover {
      background: var(--dsw-alias-interactive-bg-hover);
      color: var(--dsw-alias-label-primary);
    }
    [data-sidebar-collapsed] #neot-side-chat-new-btn {
      display: none;
    }

    /* Hide the primary session's duplicate row in the regular workspace list
       so it exists ONLY as its own dedicated top-level "主对话" entry */
    [data-neot-hidden-primary-row="1"] {
      display: none !important;
    }

    /* Hide right-side companion drawer toggle on side workspace sessions to keep them pure */
    html:not([data-neot-primary-view="1"]) #neot-companion-trigger {
      display: none !important;
    }
    /* Quiet header return link ONLY when away from primary AND sidebar is collapsed/mobile */
    #neot-back-primary-btn {
      display: none;
      align-items: center;
      gap: 3px;
      height: 28px;
      padding: 0 9px 0 5px;
      border-radius: 999px;
      border: none;
      background: transparent;
      color: var(--neot-cp-sage-ink);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
      font-size: 12.5px;
      font-weight: 550;
      cursor: pointer;
      flex: none;
      white-space: nowrap;
      transition: background 140ms ease;
    }
    #neot-back-primary-btn:hover { background: var(--neot-cp-sage-soft); }
    html:not([data-neot-primary-view="1"]) [data-sidebar-collapsed] #neot-back-primary-btn { display: inline-flex; }
    @media (max-width: 900px) {
      html:not([data-neot-primary-view="1"]) #neot-back-primary-btn { display: inline-flex; }
    }

    /* =====================================================================
       TOP-RIGHT SINGLE MINIMAL TRIGGER & FROSTED EDITORIAL COMPANION DRAWER
       ===================================================================== */
    @media (min-width: 1120px) {
      html[data-neot-companion-open="1"] #root {
        padding-right: var(--neot-cp-width);
        box-sizing: border-box;
        transition: padding-right 260ms var(--neot-cp-ease);
      }
      html:not([data-neot-companion-open="1"]) #root {
        transition: padding-right 220ms var(--neot-cp-ease);
      }
    }

    [data-conversation-header-corner] { gap: 2px; }

    #neot-companion-trigger {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: none;
      border-radius: 9px;
      background: transparent;
      color: var(--neot-cp-muted);
      cursor: pointer;
      flex: none;
      -webkit-tap-highlight-color: transparent;
      transition: background 140ms ease, color 140ms ease;
    }
    #neot-companion-trigger:hover {
      background: var(--neot-cp-hover);
      color: var(--neot-cp-ink);
    }
    #neot-companion-trigger[data-open="1"] {
      background: var(--neot-cp-sage-soft);
      color: var(--neot-cp-sage-ink);
    }
    .neot-ct-dot {
      position: absolute;
      top: 5px;
      right: 5px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--neot-cp-sage);
      box-shadow: 0 0 0 1.5px var(--neot-cp-bg);
      pointer-events: none;
    }
    .neot-ct-dot[data-attention="1"] { background: var(--neot-cp-amber); }

    /* Scrim for narrow screens */
    #neot-companion-scrim {
      position: fixed;
      inset: 0;
      z-index: 940;
      background: rgba(16, 15, 14, 0.22);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 220ms ease;
    }
    html[data-neot-companion-open="1"] #neot-companion-scrim {
      opacity: 1;
      pointer-events: auto;
    }
    @media (min-width: 1120px) { #neot-companion-scrim { display: none !important; } }

    /* Frosted Porcelain / Carbon Companion Panel */
    #neot-companion-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: var(--neot-cp-width);
      max-width: min(372px, 92vw);
      z-index: 950;
      display: flex;
      flex-direction: column;
      background: var(--neot-cp-drawer-bg);
      backdrop-filter: blur(28px) saturate(160%);
      -webkit-backdrop-filter: blur(28px) saturate(160%);
      color: var(--neot-cp-ink);
      border-left: 0.5px solid var(--neot-cp-hairline-strong);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif;
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";
      -webkit-font-smoothing: antialiased;
      transform: translateX(100%);
      transition: transform 260ms var(--neot-cp-ease);
      box-shadow: -16px 0 48px rgba(16, 15, 14, 0.08);
      overflow: hidden;
    }
    html[data-neo-theme="dark"] #neot-companion-drawer {
      box-shadow: -18px 0 54px rgba(0, 0, 0, 0.52);
    }
    html[data-neot-companion-open="1"] #neot-companion-drawer { transform: translateX(0); }
    @media (min-width: 1120px) { #neot-companion-drawer { box-shadow: none; } }

    .ncp-header {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 28px 20px 18px;
      flex: none;
    }
    .ncp-corner-btn {
      position: absolute;
      top: 14px;
      width: 30px;
      height: 30px;
      border: none;
      border-radius: 9px;
      background: transparent;
      color: var(--neot-cp-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease;
    }
    .ncp-corner-btn:hover { background: var(--neot-cp-hover); color: var(--neot-cp-ink); }
    .ncp-corner-btn[data-side="left"] { left: 14px; }
    .ncp-corner-btn[data-side="right"] { right: 14px; }
    .ncp-corner-btn[data-active="1"] { background: var(--neot-cp-sage-soft); color: var(--neot-cp-sage-ink); }

    .ncp-mascot {
      width: 52px;
      height: 52px;
      background: transparent var(--neot-logo, var(--neot-harness-emblem)) center / contain no-repeat;
      margin-bottom: 8px;
      filter: drop-shadow(0 4px 10px rgba(22, 21, 20, 0.06));
    }
    .ncp-name {
      font-family: "NeotNewsreader", -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif;
      font-size: 22px;
      font-weight: 500;
      letter-spacing: -0.025em;
      color: var(--neot-cp-ink);
      line-height: 1.18;
    }

    /* Airy tactile pill tabs (Screenshot 1) */
    .ncp-tabs {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 16px;
    }
    .ncp-tab {
      border: none;
      background: transparent;
      color: var(--neot-cp-muted);
      font-size: 13px;
      font-weight: 500;
      letter-spacing: -0.005em;
      padding: 6px 15px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 160ms ease, color 160ms ease, box-shadow 160ms ease;
    }
    .ncp-tab:hover { color: var(--neot-cp-ink); }
    .ncp-tab[data-active="1"] {
      background: var(--neot-cp-surface);
      color: var(--neot-cp-ink);
      font-weight: 580;
      box-shadow:
        0 1px 3px rgba(22, 21, 20, 0.06),
        inset 0 0 0 0.5px var(--neot-cp-hairline-strong);
    }
    html[data-neo-theme="dark"] .ncp-tab[data-active="1"] {
      background: #252422;
      box-shadow:
        0 1px 4px rgba(0, 0, 0, 0.32),
        inset 0 0 0 0.5px rgba(255, 255, 255, 0.09);
    }

    .ncp-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 6px 20px 28px;
      scrollbar-width: thin;
      scrollbar-color: var(--neot-cp-hairline-strong) transparent;
    }
    .ncp-body::-webkit-scrollbar { width: 4px; }
    .ncp-body::-webkit-scrollbar-thumb {
      background: var(--neot-cp-hairline-strong);
      border-radius: 99px;
    }

    .ncp-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 18px 4px 8px;
    }
    .ncp-section-head:first-child { margin-top: 2px; }
    .ncp-section-label {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--neot-cp-faint);
      letter-spacing: 0.02em;
    }
    .ncp-link-btn {
      border: none;
      background: transparent;
      color: var(--neot-cp-muted);
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      padding: 3px 7px;
      border-radius: 7px;
      transition: background 130ms ease, color 130ms ease;
    }
    .ncp-link-btn:hover { background: var(--neot-cp-hover); color: var(--neot-cp-ink); }

    /* Activity Rows */
    .ncp-activity-list { display: flex; flex-direction: column; gap: 2px; }
    .ncp-item {
      border-radius: 13px;
      transition: background 150ms ease, box-shadow 150ms ease;
    }
    .ncp-item:hover { background: var(--neot-cp-hover); }
    .ncp-item[data-expanded="1"] {
      background: var(--neot-cp-surface);
      box-shadow:
        0 2px 10px rgba(22, 21, 20, 0.04),
        inset 0 0 0 0.5px var(--neot-cp-hairline-strong);
      margin: 4px 0;
    }
    .ncp-item-head {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 10px 11px;
      cursor: pointer;
    }

    .ncp-status {
      width: 17px;
      height: 17px;
      margin-top: 2px;
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      box-sizing: border-box;
    }
    .ncp-status[data-s="needs_attention"] {
      background: var(--neot-cp-amber);
      color: #FFFFFF;
      box-shadow: 0 0 0 3px rgba(226, 160, 24, 0.14);
    }
    .ncp-status[data-s="needs_attention"]::after {
      content: "";
      width: 7.5px;
      height: 1.8px;
      border-radius: 2px;
      background: currentColor;
    }
    .ncp-status[data-s="running"] {
      background: var(--neot-cp-sage-soft);
      border: 1.4px solid var(--neot-cp-sage);
    }
    .ncp-status[data-s="running"]::after {
      content: "";
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--neot-cp-sage);
      animation: ncp-pulse 1.9s ease-in-out infinite;
    }
    @keyframes ncp-pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.84); }
      50% { opacity: 1; transform: scale(1.1); }
    }
    .ncp-status[data-s="active"] {
      border: 1.35px solid var(--neot-cp-faint);
    }
    .ncp-status[data-s="schedule"] { color: var(--neot-cp-sage); }
    .ncp-status[data-s="completed"],
    .ncp-status[data-s="ready_to_clean"] {
      background: color-mix(in srgb, var(--neot-cp-ink) 16%, transparent);
      color: var(--neot-cp-surface);
    }
    .ncp-status[data-s="completed"]::after,
    .ncp-status[data-s="ready_to_clean"]::after {
      content: "";
      width: 4px;
      height: 7px;
      border-right: 1.65px solid currentColor;
      border-bottom: 1.65px solid currentColor;
      transform: rotate(42deg) translate(-0.5px, -1px);
    }

    .ncp-item-text { flex: 1; min-width: 0; }
    .ncp-item-title {
      font-size: 13.5px;
      font-weight: 500;
      letter-spacing: -0.01em;
      color: var(--neot-cp-ink);
      line-height: 1.38;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ncp-item-sub {
      font-size: 12px;
      color: var(--neot-cp-muted);
      line-height: 1.44;
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ncp-item-sub b { font-weight: 550; color: var(--neot-cp-amber-ink); }

    .ncp-item-detail {
      padding: 0 12px 12px 40px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ncp-detail-desc {
      font-size: 12px;
      line-height: 1.54;
      color: var(--neot-cp-muted);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .ncp-detail-meta {
      font-size: 11px;
      color: var(--neot-cp-faint);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ncp-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
    .ncp-act {
      height: 25px;
      padding: 0 10px;
      border-radius: 7px;
      border: 0.5px solid var(--neot-cp-hairline-strong);
      background: var(--neot-cp-surface);
      color: var(--neot-cp-ink);
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background 130ms ease, transform 100ms ease;
    }
    .ncp-act:hover { background: var(--neot-cp-hover); }
    .ncp-act:active { transform: scale(0.97); }
    .ncp-act[data-tone="sage"] {
      background: linear-gradient(180deg, #527563 0%, #446554 100%);
      border-color: transparent;
      color: #FFFFFF;
    }
    .ncp-act[data-tone="sage"]:hover { opacity: 0.92; }
    .ncp-act[data-tone="danger"]:hover {
      background: rgba(220, 38, 38, 0.09);
      border-color: rgba(220, 38, 38, 0.25);
      color: #DC2626;
    }

    /* Drawer Typography Polish (SF Pro + PingFang SC crisp optical weights) */
    #neot-companion-drawer {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif !important;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
    }

    /* Collapsible Completed Section */
    .ncp-done-toggle {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: none;
      background: transparent;
      padding: 3px 6px 3px 2px;
      margin-left: -2px;
      border-radius: 7px;
      cursor: pointer;
      color: var(--neot-cp-faint);
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.01em;
      transition: background 130ms ease, color 130ms ease;
    }
    .ncp-done-toggle:hover {
      background: var(--neot-cp-hover);
      color: var(--neot-cp-ink);
    }
    .ncp-done-chev {
      display: inline-flex;
      width: 12px;
      height: 12px;
      align-items: center;
      justify-content: center;
      transition: transform 160ms ease;
    }
    .ncp-done-toggle[data-collapsed="1"] .ncp-done-chev {
      transform: rotate(-90deg);
    }
    .ncp-done-count {
      font-variant-numeric: tabular-nums;
      opacity: 0.72;
    }

    /* Full-height Codex-style Editorial Activity Detail Sheet */
    .ncp-detail-topbar {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px 4px 14px;
      position: relative;
      z-index: 10;
    }
    .ncp-detail-top-right {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      position: relative;
    }
    .ncp-detail-icon-btn {
      width: 30px;
      height: 30px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--neot-cp-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background 130ms ease, color 130ms ease;
    }
    .ncp-detail-icon-btn:hover {
      background: var(--neot-cp-hover);
      color: var(--neot-cp-ink);
    }
    .ncp-detail-menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 34px;
      min-width: 136px;
      padding: 5px;
      border-radius: 11px;
      background: var(--neot-cp-surface, #FFFFFF);
      border: 0.5px solid var(--neot-cp-hairline-strong, rgba(0, 0, 0, 0.10));
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      gap: 2px;
      z-index: 40;
    }
    .ncp-detail-menu button {
      width: 100%;
      border: none;
      background: transparent;
      color: var(--neot-cp-ink);
      font-family: inherit;
      font-size: 13px;
      font-weight: 400;
      text-align: left;
      padding: 7px 10px;
      border-radius: 7px;
      cursor: pointer;
      transition: background 120ms ease;
    }
    .ncp-detail-menu button:hover {
      background: var(--neot-cp-hover);
    }
    .ncp-detail-menu button[data-tone="danger"] {
      color: #C93B3B;
    }
    .ncp-detail-menu button[data-tone="danger"]:hover {
      background: rgba(220, 38, 38, 0.08);
    }

    .ncp-body[data-detail="1"] {
      padding: 8px 26px 28px;
    }
    .ncp-detail-view {
      display: flex;
      flex-direction: column;
    }
    .ncp-detail-title {
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.015em;
      line-height: 1.44;
      color: var(--neot-cp-ink);
      margin: 4px 0 8px;
      word-break: break-word;
    }
    .ncp-detail-summary {
      font-size: 14px;
      font-weight: 400;
      line-height: 1.66;
      color: var(--neot-cp-muted);
      margin: 0;
      word-break: break-word;
    }
    .ncp-detail-divider {
      height: 0.5px;
      background: rgba(22, 21, 20, 0.065);
      margin: 22px 0 20px;
    }
    html[data-neo-theme="dark"] .ncp-detail-divider {
      background: rgba(255, 255, 255, 0.08);
    }
    .ncp-tl-heading {
      font-size: 13.5px;
      font-weight: 500;
      color: var(--neot-cp-ink);
      opacity: 0.88;
      margin: 0 0 18px;
    }

    /* Clean Codex Vertical Milestone Timeline */
    .ncp-tl {
      display: flex;
      flex-direction: column;
    }
    .ncp-tl-row {
      display: grid;
      grid-template-columns: 16px 1fr;
      column-gap: 13px;
      position: relative;
    }
    .ncp-tl-rail {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .ncp-tl-dot {
      width: 16px;
      height: 16px;
      margin-top: 3px;
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      position: relative;
      z-index: 2;
      box-sizing: border-box;
    }
    .ncp-tl-dot[data-kind="done"] {
      color: #201F1D;
      --neot-tl-check-ink: #FAF9F6;
    }
    html[data-neo-theme="dark"] .ncp-tl-dot[data-kind="done"] {
      color: #E5E1D8;
      --neot-tl-check-ink: #1A1918;
    }
    .ncp-tl-dot[data-kind="running"] {
      width: 15px;
      height: 15px;
      border-radius: 50%;
      background: var(--neot-cp-sage-soft, rgba(82, 117, 99, 0.14));
      border: 1.4px solid var(--neot-cp-sage, #4E7A63);
    }
    .ncp-tl-dot[data-kind="running"]::after {
      content: "";
      width: 5.5px;
      height: 5.5px;
      border-radius: 50%;
      background: var(--neot-cp-sage, #4E7A63);
      animation: ncp-pulse 1.8s ease-in-out infinite;
    }
    .ncp-tl-dot[data-kind="attention"] {
      width: 15px;
      height: 15px;
      border-radius: 50%;
      background: var(--neot-cp-amber, #E2A018);
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 600;
    }
    .ncp-tl-dot[data-kind="earlier"] {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      margin-top: 7.5px;
      background: #9B978F;
    }
    html[data-neo-theme="dark"] .ncp-tl-dot[data-kind="earlier"] {
      background: #736F68;
    }
    .ncp-tl-line {
      width: 1px;
      flex: 1;
      min-height: 12px;
      margin: 6px 0 6px;
      background: rgba(22, 21, 20, 0.10);
    }
    html[data-neo-theme="dark"] .ncp-tl-line {
      background: rgba(255, 255, 255, 0.12);
    }
    .ncp-tl-row[data-last="1"] .ncp-tl-line {
      display: none;
    }
    .ncp-tl-body {
      min-width: 0;
      padding-bottom: 22px;
    }
    .ncp-tl-row[data-earlier="1"] .ncp-tl-body {
      padding-bottom: 18px;
    }
    .ncp-tl-row[data-last="1"] .ncp-tl-body {
      padding-bottom: 6px;
    }
    .ncp-tl-title {
      font-size: 14.5px;
      font-weight: 600;
      letter-spacing: -0.01em;
      line-height: 1.46;
      color: var(--neot-cp-ink);
      word-break: break-word;
    }
    .ncp-tl-sub {
      font-size: 13.5px;
      font-weight: 400;
      line-height: 1.62;
      color: var(--neot-cp-muted);
      opacity: 0.86;
      margin-top: 4px;
      word-break: break-word;
      white-space: pre-wrap;
    }
    .ncp-tl-earlier-btn {
      border: none;
      background: transparent;
      padding: 0;
      font-family: inherit;
      font-size: 14px;
      font-weight: 400;
      color: var(--neot-cp-muted);
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-color: rgba(128, 128, 128, 0.40);
      cursor: pointer;
      line-height: 1.5;
      transition: color 130ms ease;
    }
    .ncp-tl-earlier-btn:hover {
      color: var(--neot-cp-ink);
    }

    /* Quiet Sticky Bottom Action Footer for Activity Detail */
    .ncp-detail-footer {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 24px max(14px, env(safe-area-inset-bottom, 12px));
      border-top: 0.5px solid rgba(22, 21, 20, 0.07);
      background: transparent;
    }
    html[data-neo-theme="dark"] .ncp-detail-footer {
      border-top-color: rgba(255, 255, 255, 0.08);
    }
    .ncp-foot-btn {
      flex: 1;
      height: 34px;
      border-radius: 10px;
      border: 0.5px solid var(--neot-cp-hairline-strong, rgba(22, 21, 20, 0.12));
      background: var(--neot-cp-surface, #FFFFFF);
      color: var(--neot-cp-ink);
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      cursor: pointer;
      transition: background 130ms ease, border-color 130ms ease, opacity 130ms ease;
    }
    .ncp-foot-btn:hover {
      background: var(--neot-cp-hover);
    }
    .ncp-foot-btn[data-tone="accent"] {
      background: var(--neot-cp-sage, #4F6E5D);
      border-color: transparent;
      color: #FFFFFF;
    }
    .ncp-foot-btn[data-tone="accent"]:hover {
      opacity: 0.92;
      background: var(--neot-cp-sage, #4F6E5D);
    }

    /* Quick Create Sheet */
    .ncp-create-box {
      padding: 13px;
      margin-bottom: 14px;
      border-radius: 14px;
      background: var(--neot-cp-surface);
      box-shadow:
        0 2px 10px rgba(22, 21, 20, 0.045),
        inset 0 0 0 0.5px var(--neot-cp-hairline-strong);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ncp-input, .ncp-textarea {
      width: 100%;
      box-sizing: border-box;
      border: 0.5px solid var(--neot-cp-hairline-strong);
      border-radius: 9px;
      background: var(--neot-cp-bg);
      color: var(--neot-cp-ink);
      font-family: inherit;
      font-size: 12.5px;
      padding: 8px 10px;
      outline: none;
      transition: border-color 140ms ease, box-shadow 140ms ease, background 140ms ease;
    }
    .ncp-input:focus, .ncp-textarea:focus {
      background: var(--neot-cp-surface);
      border-color: var(--neot-cp-sage);
      box-shadow: 0 0 0 3px var(--neot-cp-sage-soft);
    }
    .ncp-textarea { resize: vertical; min-height: 70px; line-height: 1.52; }

    /* Tactile Segmented Control (replaces ugly native <select>) */
    .ncp-seg-control {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      padding: 2.5px;
      border-radius: 9px;
      background: var(--neot-cp-panel);
      box-shadow: inset 0 0 0 0.5px var(--neot-cp-hairline);
      gap: 2px;
    }
    .ncp-seg-control button {
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--neot-cp-muted);
      font-size: 11.5px;
      font-weight: 500;
      padding: 5px 6px;
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease, box-shadow 140ms ease;
    }
    .ncp-seg-control button[data-active="1"] {
      background: var(--neot-cp-surface);
      color: var(--neot-cp-ink);
      font-weight: 580;
      box-shadow:
        0 1px 2px rgba(22, 21, 20, 0.08),
        inset 0 0 0 0.5px var(--neot-cp-hairline);
    }

    .ncp-empty {
      padding: 40px 16px;
      text-align: center;
      font-size: 12.5px;
      line-height: 1.7;
      color: var(--neot-cp-faint);
    }

    /* Files Tab */
    .ncp-seg-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .ncp-file-row {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 9px 10px;
      border-radius: 11px;
      cursor: pointer;
      transition: background 130ms ease;
    }
    .ncp-file-row:hover { background: var(--neot-cp-hover); }
    .ncp-file-icon { color: var(--neot-cp-sage); flex: none; display: inline-flex; }
    .ncp-file-info { flex: 1; min-width: 0; }
    .ncp-file-name {
      font-size: 13px; font-weight: 500; color: var(--neot-cp-ink);
      letter-spacing: -0.008em;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .ncp-file-meta {
      font-size: 11px; color: var(--neot-cp-faint);
      margin-top: 1px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .ncp-preview-pre {
      margin: 10px 0 0;
      padding: 13px;
      border-radius: 12px;
      background: var(--neot-cp-surface);
      box-shadow: inset 0 0 0 0.5px var(--neot-cp-hairline-strong);
      color: var(--neot-cp-ink);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      line-height: 1.58;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 60vh;
      overflow: auto;
    }

    /* Apple-style Inset Settings Groups in Customize Tab */
    .ncp-group-title {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--neot-cp-faint);
      margin: 14px 4px 7px;
      letter-spacing: 0.015em;
    }
    .ncp-group-title:first-child { margin-top: 2px; }
    .ncp-group {
      border-radius: 14px;
      background: var(--neot-cp-surface);
      box-shadow:
        0 1px 3px rgba(22, 21, 20, 0.03),
        inset 0 0 0 0.5px var(--neot-cp-hairline-strong);
      overflow: hidden;
      margin-bottom: 10px;
    }
    .ncp-row {
      padding: 11px 13px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ncp-row + .ncp-row {
      border-top: 0.5px solid var(--neot-cp-hairline);
    }
    .ncp-row-inline {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .ncp-field-label {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--neot-cp-ink);
      letter-spacing: -0.008em;
    }
    .ncp-field-hint {
      font-size: 11px;
      color: var(--neot-cp-muted);
      line-height: 1.4;
      margin-top: 1px;
    }

    .ncp-switch {
      position: relative;
      width: 36px;
      height: 20px;
      border-radius: 999px;
      border: none;
      background: color-mix(in srgb, var(--neot-cp-ink) 16%, transparent);
      cursor: pointer;
      flex: none;
      transition: background 170ms ease;
      padding: 0;
    }
    .ncp-switch[aria-checked="true"] { background: var(--neot-cp-sage-deep); }
    .ncp-switch::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #FFFFFF;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      transition: transform 180ms var(--neot-cp-ease);
    }
    .ncp-switch[aria-checked="true"]::after { transform: translateX(16px); }

    .ncp-primary-btn {
      width: 100%;
      height: 36px;
      margin-top: 6px;
      border: none;
      border-radius: 11px;
      background: linear-gradient(180deg, #527563 0%, #446554 100%);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 560;
      letter-spacing: -0.005em;
      cursor: pointer;
      box-shadow:
        0 1px 2px rgba(24, 46, 35, 0.18),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.18);
      transition: opacity 140ms ease, transform 110ms var(--neot-cp-ease);
    }
    .ncp-primary-btn:hover { opacity: 0.94; }
    .ncp-primary-btn:active { transform: scale(0.985); }
    .ncp-primary-btn:disabled { opacity: 0.52; cursor: default; }

    .ncp-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: var(--neot-cp-muted);
    }
    .ncp-dot-ok { width: 6.5px; height: 6.5px; border-radius: 50%; background: var(--neot-cp-sage); flex: none; }
    .ncp-dot-off { width: 6.5px; height: 6.5px; border-radius: 50%; background: #DC2626; flex: none; }
    .ncp-toast {
      text-align: center;
      font-size: 11.5px;
      color: var(--neot-cp-sage-ink);
      margin-top: 8px;
    }

    /* =====================================================================
       "#" SPECIAL SYMBOL QUICK-REFERENCE PICKER (任务 / 话题 / 子会话 / 文件)
       ===================================================================== */
    #neot-hash-menu {
      position: fixed;
      z-index: 9992;
      width: min(380px, calc(100vw - 24px));
      max-height: 310px;
      display: none;
      flex-direction: column;
      border-radius: 14px;
      background: var(--neot-cp-drawer-bg);
      backdrop-filter: blur(22px) saturate(160%);
      -webkit-backdrop-filter: blur(22px) saturate(160%);
      border: 0.5px solid var(--neot-cp-hairline-strong);
      box-shadow: 0 14px 40px rgba(18, 17, 16, 0.14), 0 2px 6px rgba(18, 17, 16, 0.06);
      color: var(--neot-cp-ink);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
      overflow: hidden;
    }
    html[data-neo-theme="dark"] #neot-hash-menu {
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    }
    #neot-hash-menu[data-open="1"] { display: flex; }
    .nhm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px 6px;
      font-size: 11.5px;
      color: var(--neot-cp-muted);
      border-bottom: 0.5px solid var(--neot-cp-hairline);
      flex: none;
    }
    .nhm-list {
      overflow-y: auto;
      padding: 5px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .nhm-item {
      display: flex;
      align-items: center;
      gap: 9px;
      width: 100%;
      border: none;
      border-radius: 9px;
      background: transparent;
      color: var(--neot-cp-ink);
      padding: 7px 9px;
      text-align: left;
      cursor: pointer;
      font: inherit;
      transition: background 100ms ease;
    }
    .nhm-item:hover,
    .nhm-item[data-selected="1"] {
      background: var(--neot-cp-sage-soft);
    }
    .nhm-badge {
      flex: none;
      font-size: 11px;
      font-weight: 550;
      padding: 2px 6px;
      border-radius: 6px;
      background: var(--neot-cp-panel);
      color: var(--neot-cp-sage-ink);
      border: 0.5px solid var(--neot-cp-hairline);
    }
    .nhm-text {
      flex: 1;
      min-width: 0;
    }
    .nhm-title {
      font-size: 13px;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nhm-sub {
      font-size: 11px;
      color: var(--neot-cp-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      margin-top: 1px;
    }
    .nhm-empty {
      padding: 16px 12px;
      text-align: center;
      font-size: 12px;
      color: var(--neot-cp-muted);
    }
  `;
  document.head.appendChild(style);

  function formatBytes(b) {
    if (!b) return "0 B";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1024 / 1024).toFixed(1)} MB`;
  }

  function formatRelTime(iso) {
    if (!iso) return "";
    const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (diffSec < 60) return "刚刚";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
    return iso.slice(5, 10);
  }

  function insertPromptIntoComposer(text) {
    const editor = document.querySelector("[data-composer-input]");
    if (!editor) return;
    editor.focus({ preventScroll: true });
    try {
      document.execCommand("insertText", false, text);
    } catch {
      editor.textContent = text;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (!WIDE_MQ.matches) setDrawerOpen(false);
  }

  async function fetchOverview() {
    try {
      const r = await fetch(getApiBase(), { credentials: "same-origin" });
      if (!r.ok) return;
      overview = await r.json();
      applyCompanionTheme(overview.companion);
      renderTrigger();
      if (drawerOpen && activeTab !== "custom") renderDrawer();
    } catch {}
  }

  async function fetchFiles(scope = filesScope) {
    filesScope = scope;
    filesLoading = true;
    renderDrawer();
    try {
      const r = await fetch(`${getApiBase()}/files?scope=${encodeURIComponent(scope)}`, {
        credentials: "same-origin",
      });
      if (r.ok) {
        const data = await r.json();
        filesList = Array.isArray(data.files) ? data.files : [];
      }
    } catch {}
    filesLoading = false;
    renderDrawer();
  }

  async function openFilePreview(path) {
    try {
      const r = await fetch(`${getApiBase()}/files/preview?path=${encodeURIComponent(path)}`, {
        credentials: "same-origin",
      });
      if (r.ok) {
        filePreview = await r.json();
        renderDrawer();
      }
    } catch {}
  }

  async function createTask(payload) {
    const r = await fetch(getApiBase(), {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      showCreateForm = false;
      await fetchOverview();
    }
  }

  async function patchTask(id, patch) {
    const r = await fetch(`${getApiBase()}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (r.ok) await fetchOverview();
  }

  async function destroyTask(id) {
    const r = await fetch(`${getApiBase()}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (r.ok) {
      if (expandedId === id) expandedId = null;
      await fetchOverview();
    }
  }

  async function gcCleanable() {
    const r = await fetch(`${getApiBase()}/gc`, { method: "POST", credentials: "same-origin" });
    if (r.ok) await fetchOverview();
  }

  async function saveCompanion(payload) {
    savingCustom = true;
    customToast = "";
    renderDrawer();
    try {
      const r = await fetch(`${getApiBase()}/companion`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (r.ok) {
        overview.companion = await r.json();
        customToast = "已保存，下一轮对话立即生效";
        await fetchOverview();
        syncPrimaryViewState();
        renderTrigger();
      }
    } catch {}
    savingCustom = false;
    renderDrawer();
  }

  let triggerBtn = null;
  let drawerEl = null;
  let scrimEl = null;
  let sidebarPrimaryWrap = null;
  let sidebarPrimaryBtn = null;
  let sideChatNewBtn = null;
  let backPrimaryBtn = null;

  function getPrimarySessionId() {
    return (
      overview.primarySession?.sessionId ||
      overview.companion?.primarySessionId ||
      window.__NEOT_PRIMARY_BOOT__?.primarySessionId ||
      ""
    );
  }

  function getCurrentSessionId() {
    const content = document.querySelector("[data-conversation-content]");
    const domId = content?.getAttribute("data-conversation-session") || "";
    if (domId) return domId;
    try {
      const saved = JSON.parse(localStorage.getItem("dsh.sessions.current") || "{}");
      return saved?.sessionId || "";
    } catch {
      return "";
    }
  }

  function goToPrimarySession() {
    const pid = getPrimarySessionId();
    if (!pid) return;
    document.documentElement.removeAttribute("data-neot-allow-hero");
    const contentEl = document.querySelector("[data-conversation-content]");
    const domSid = contentEl?.getAttribute("data-conversation-session") || "";
    const hasActiveSidebarPanel = Boolean(document.querySelector("[class*='_sidebarCol'] [aria-current='page'], [class*='_sidebarCol'] [data-active='true']")) || !contentEl;
    const closeMobileSidebar = () => {
      const frame = document.querySelector("[class*='_frame']:not([data-sidebar-collapsed])");
      if (window.innerWidth <= 900 && frame) {
        frame.querySelector("[class*='_sidebarCol'] button[class*='_toggle']")?.click();
      }
    };
    if (domSid === pid && !hasActiveSidebarPanel) {
      closeMobileSidebar();
      syncPrimaryViewState();
      return;
    }
    try { localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: pid })); } catch {}
    if (typeof window.__runeOpenSession === "function") {
      window.__runeOpenSession(pid);
      closeMobileSidebar();
      setTimeout(() => {
        syncPrimaryViewState();
        const nowSid = document.querySelector("[data-conversation-content]")?.getAttribute("data-conversation-session") || "";
        if (nowSid !== pid) {
          const nativeRow = document.querySelector(`[data-row-key="session:${CSS.escape(pid)}"]`) || document.querySelector("[data-neot-hidden-primary-row='1']");
          if (nativeRow) nativeRow.click();
        }
      }, 450);
      return;
    }
    const nativeRow = document.querySelector(`[data-row-key="session:${CSS.escape(pid)}"]`) || document.querySelector("[data-neot-hidden-primary-row='1']");
    if (nativeRow) {
      nativeRow.click();
      closeMobileSidebar();
      setTimeout(syncPrimaryViewState, 60);
      return;
    }
    window.location.href = window.location.pathname + "?session=" + encodeURIComponent(pid);
  }

  function syncPrimaryViewState() {
    const pid = getPrimarySessionId();
    const cur = getCurrentSessionId();
    const contentEl = document.querySelector("[data-conversation-content]");
    const domSid = contentEl?.getAttribute("data-conversation-session") || "";
    const hasExplicitSidebarPanel = Boolean(document.querySelector("[class*='_sidebarCol'] [aria-current='page'], [class*='_sidebarCol'] [data-active='true']"));
    const isPrimary = Boolean(pid && cur && pid === cur && !hasExplicitSidebarPanel);
    if (isPrimary) {
      document.documentElement.setAttribute("data-neot-primary-view", "1");
    } else if (cur) {
      document.documentElement.removeAttribute("data-neot-primary-view");
    }
    if (sidebarPrimaryBtn) {
      sidebarPrimaryBtn.setAttribute("data-active", isPrimary ? "1" : "0");
    }

    // Auto-close right companion drawer ONLY when user actually switched into a non-primary session or explicit sidebar panel (never while initial boot is mounting!)
    const switchedAway = Boolean((domSid && pid && domSid !== pid) || hasExplicitSidebarPanel);
    if (switchedAway && drawerOpen) {
      drawerOpen = false;
      document.documentElement.removeAttribute("data-neot-companion-open");
      document.documentElement.removeAttribute("data-neot-detail-view");
    }

    // Hide the primary session's duplicate row inside the regular workspace tree
    const pTitle = (overview.primarySession?.title || "").trim();
    const treeItems = document.querySelectorAll("[class*='_sidebarCol'] [role='treeitem']");
    for (const row of treeItems) {
      let match = false;
      if (isPrimary && row.getAttribute("aria-selected") === "true") {
        match = true;
      } else if (pTitle) {
        const txt = (row.textContent || "").trim();
        if (txt === pTitle || txt.startsWith(pTitle)) match = true;
      }
      if (match) {
        row.setAttribute("data-neot-hidden-primary-row", "1");
      } else if (row.getAttribute("data-neot-hidden-primary-row") === "1" && !isPrimary && !pTitle) {
        row.removeAttribute("data-neot-hidden-primary-row");
      }
    }
  }

  function setDrawerOpen(open) {
    drawerOpen = !!open;
    saveDrawerOpen(drawerOpen);
    if (drawerOpen) {
      document.documentElement.setAttribute("data-neot-companion-open", "1");
      void fetchOverview();
      if (activeTab === "files") void fetchFiles(filesScope);
    } else {
      document.documentElement.removeAttribute("data-neot-companion-open");
      document.documentElement.removeAttribute("data-neot-detail-view");
    }
    renderTrigger();
    renderDrawer();
  }

  function ensureMounted() {
    if (!triggerBtn) {
      triggerBtn = document.createElement("button");
      triggerBtn.id = "neot-companion-trigger";
      triggerBtn.type = "button";
      triggerBtn.setAttribute("aria-label", "打开 Neot 面板");
      triggerBtn.onclick = (e) => {
        e.stopPropagation();
        setDrawerOpen(!drawerOpen);
      };
    }

    const corner = document.querySelector("[data-conversation-header-corner]");
    if (corner) {
      const appNav = corner.querySelector(":scope > .neo-app-nav");
      if (triggerBtn.parentElement !== corner) {
        if (appNav) corner.insertBefore(triggerBtn, appNav);
        else corner.appendChild(triggerBtn);
      } else if (appNav && triggerBtn.nextSibling !== appNav) {
        corner.insertBefore(triggerBtn, appNav);
      }
    } else if (triggerBtn.isConnected) {
      triggerBtn.remove();
    }

    if (!scrimEl) {
      scrimEl = document.createElement("div");
      scrimEl.id = "neot-companion-scrim";
      scrimEl.onclick = () => setDrawerOpen(false);
    }
    if (!scrimEl.isConnected) document.body.appendChild(scrimEl);

    if (!drawerEl) {
      drawerEl = document.createElement("aside");
      drawerEl.id = "neot-companion-drawer";
      drawerEl.setAttribute("aria-label", "Neot 伴侣面板");
    }
    if (!drawerEl.isConnected) document.body.appendChild(drawerEl);

    const leading = document.querySelector("[data-conversation-header-leading]");
    if (leading && getPrimarySessionId()) {
      if (!backPrimaryBtn) {
        backPrimaryBtn = document.createElement("button");
        backPrimaryBtn.id = "neot-back-primary-btn";
        backPrimaryBtn.type = "button";
        backPrimaryBtn.title = "回到主对话";
        backPrimaryBtn.innerHTML = `${ICON_BACK}<span>主对话</span>`;
        backPrimaryBtn.onclick = (e) => {
          e.stopPropagation();
          goToPrimarySession();
        };
      }
      if (backPrimaryBtn.parentElement !== leading) {
        leading.appendChild(backPrimaryBtn);
      }
    }

    const newSessionRow = document.querySelector("[class*='_sidebarCol'] [class*='_newSessionRow']");
    if (newSessionRow && newSessionRow.parentElement && getPrimarySessionId()) {
      if (!sidebarPrimaryWrap) {
        sidebarPrimaryWrap = document.createElement("div");
        sidebarPrimaryWrap.id = "neot-sidebar-primary-wrap";
        sidebarPrimaryBtn = document.createElement("button");
        sidebarPrimaryBtn.id = "neot-sidebar-primary-btn";
        sidebarPrimaryBtn.type = "button";
        sidebarPrimaryBtn.title = "回到主对话";
        sidebarPrimaryBtn.innerHTML = `${ICON_MAIN_THREAD}<span class="neot-sp-label">主对话</span>`;
        sidebarPrimaryBtn.onclick = (e) => {
          e.stopPropagation();
          goToPrimarySession();
        };
        sidebarPrimaryWrap.appendChild(sidebarPrimaryBtn);
      }
      if (sidebarPrimaryWrap.parentElement !== newSessionRow.parentElement) {
        newSessionRow.parentElement.insertBefore(sidebarPrimaryWrap, newSessionRow);
      }
    }

    // Place a quiet native-sized "+" side-chat button inside the workspace section header
    const wsHeaderActions = document.querySelector("[class*='_sidebarCol'] [class*='_sectionHeader'] [class*='_headerActions']");
    if (wsHeaderActions && newSessionRow) {
      if (!sideChatNewBtn) {
        sideChatNewBtn = document.createElement("button");
        sideChatNewBtn.id = "neot-side-chat-new-btn";
        sideChatNewBtn.type = "button";
        sideChatNewBtn.title = "新建旁聊（独立会话）";
        sideChatNewBtn.setAttribute("aria-label", "新建旁聊");
        sideChatNewBtn.innerHTML = ICON_NEW_SIDE_CHAT;
        sideChatNewBtn.onclick = (e) => {
          e.stopPropagation();
          const nativeNewBtn = document.querySelector("[class*='_sidebarCol'] [class*='_newSessionRow'] button");
          nativeNewBtn?.click();
        };
      }
      if (sideChatNewBtn.parentElement !== wsHeaderActions) {
        wsHeaderActions.insertBefore(sideChatNewBtn, wsHeaderActions.firstChild);
      }
    }

    syncPrimaryViewState();
  }

  function renderTrigger() {
    ensureMounted();
    const cname = overview.companion?.name || "Neot";
    const activeCnt = overview.counts?.active || 0;
    const attentionCnt = overview.counts?.attention || 0;
    triggerBtn.title = `${cname} · 活动与设置`;
    triggerBtn.setAttribute("aria-expanded", String(drawerOpen));
    if (drawerOpen) triggerBtn.setAttribute("data-open", "1");
    else triggerBtn.removeAttribute("data-open");

    const showDot = attentionCnt > 0 || activeCnt > 0;
    triggerBtn.innerHTML = `${ICON_PANEL}${showDot ? `<span class="neot-ct-dot" data-attention="${attentionCnt > 0 ? "1" : "0"}"></span>` : ""}`;
  }

  const ICON_TL_CHECK = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5.15 8.15L7.05 10.05L10.95 6.05" stroke="var(--neot-tl-check-ink, #FAF9F6)" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CHEV_DOWN = '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5L6 7.5L9 4.5"/></svg>';
  const ICON_MORE = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.15"/><circle cx="8" cy="8" r="1.15"/><circle cx="12.5" cy="8" r="1.15"/></svg>';
  const ICON_EXT = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11L11 5M6.2 5H11v4.8"/></svg>';

  function hexToRgbTuple(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return "";
    return `${parseInt(m[1].slice(0, 2), 16)}, ${parseInt(m[1].slice(2, 4), 16)}, ${parseInt(m[1].slice(4, 6), 16)}`;
  }

  let lastThemeSig = "";
  function applyCompanionTheme(cfg) {
    if (!cfg || typeof cfg !== "object") return;
    const col = cfg.colors && typeof cfg.colors === "object" ? cfg.colors : {};
    const sig = JSON.stringify([cfg.name || "Neot", col.band || "", col.accent || "", col.aura || "", col.userBubble || ""]);
    if (sig === lastThemeSig) return;
    lastThemeSig = sig;
    const rt = document.documentElement.style;
    if (col.band) rt.setProperty("--neot-emblem-band", col.band);
    else rt.removeProperty("--neot-emblem-band");
    const auraRgb = hexToRgbTuple(col.aura || col.band);
    if (auraRgb) rt.setProperty("--neot-emblem-aura-rgb", auraRgb);
    else rt.removeProperty("--neot-emblem-aura-rgb");
    if (col.accent) {
      rt.setProperty("--neot-cp-sage", col.accent);
      const aRgb = hexToRgbTuple(col.accent);
      if (aRgb) {
        rt.setProperty("--neot-accent-rgb", aRgb);
        rt.setProperty("--neot-cp-sage-soft", `rgba(${aRgb}, 0.13)`);
      }
    } else {
      rt.removeProperty("--neot-cp-sage");
      rt.removeProperty("--neot-accent-rgb");
      rt.removeProperty("--neot-cp-sage-soft");
    }
    if (col.userBubble && String(col.userBubble).toUpperCase() !== "#4F695B") {
      rt.setProperty("--neot-user-bubble", col.userBubble);
      document.documentElement.setAttribute("data-neot-custom-bubble", "1");
    } else {
      rt.removeProperty("--neot-user-bubble");
      document.documentElement.removeAttribute("data-neot-custom-bubble");
    }
    const nameEl = document.querySelector("#neot-companion-drawer .ncp-name");
    if (nameEl && cfg.name) nameEl.textContent = cfg.name;
  }
  if (window.__NEOT_PRIMARY_BOOT__?.companion) {
    applyCompanionTheme(window.__NEOT_PRIMARY_BOOT__.companion);
  }

  function formatStepClock(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function statusLabelCn(status) {
    if (status === "completed" || status === "ready_to_clean") return "已完成";
    if (status === "needs_attention") return "需要关注";
    return "进行中";
  }

  function parseMilestoneText(entry) {
    const clean = (s) => String(s || "").replace(/\*\*/g, "").trim();
    const rawTitle = clean(entry.title);
    const rawDetail = clean(entry.detail);
    if (rawTitle) return { title: rawTitle, detail: rawDetail };
    const text = clean(entry.text);
    if (!text) return { title: "进度更新", detail: "" };
    const sepMatch = text.match(/^(.{3,28}?)(?:：|:\s*|——|；|;\s*)(.+)$/);
    if (sepMatch) {
      return { title: sepMatch[1].trim(), detail: sepMatch[2].trim() };
    }
    if (text.length > 26) {
      const commaMatch = text.match(/^(.{4,24}?)[，,。](.+)$/);
      if (commaMatch) {
        return { title: commaMatch[1].trim(), detail: commaMatch[2].trim() };
      }
    }
    return { title: text, detail: "" };
  }

  function buildTimelineSteps(d) {
    const raw = Array.isArray(d.history) ? d.history.slice().reverse() : [];
    const steps = [];
    let startDetail = "";
    let startIdx = 0;
    if (raw.length > 0) {
      const firstText = String(raw[0].text || "").trim();
      if (firstText === "已创建任务" || firstText === "任务已发起") {
        startIdx = 1;
      } else if (raw.length === 1 && firstText) {
        startDetail = firstText;
        startIdx = 1;
      }
    }
    steps.push({
      kind: "done",
      title: "任务已发起",
      detail: startDetail,
      at: d.createdAt || raw[0]?.at || "",
    });

    const isBoilerplateContinue = (txt) => /^正在\s+.+?\s+沿原上下文继续处理$/.test(txt);
    let prevNorm = "";
    for (let i = startIdx; i < raw.length; i++) {
      const h = raw[i] || {};
      const norm = String(h.text || h.title || "").replace(/\*\*/g, "").trim();
      if (!norm) continue;
      if (norm === prevNorm) {
        const prev = steps[steps.length - 1];
        if (prev) prev.at = h.at || prev.at;
        continue;
      }
      if (isBoilerplateContinue(norm) && i + 1 < raw.length) continue;
      prevNorm = norm;
      const parsed = parseMilestoneText(h);
      steps.push({
        kind: h.status === "needs_attention" ? "attention" : "done",
        title: parsed.title,
        detail: parsed.detail,
        at: h.at || "",
      });
    }

    if ((d.status === "running" || d.status === "active") && steps.length > 0) {
      const last = steps[steps.length - 1];
      if (last.kind !== "attention") last.kind = "running";
    }
    if (d.status === "needs_attention" && steps.length > 0) {
      steps[steps.length - 1].kind = "attention";
    }
    return steps;
  }

  function renderTimelineRow({ kind, title, detail, at, isLast, isEarlierBtn, onEarlierClick }) {
    const row = document.createElement("div");
    row.className = "ncp-tl-row";
    if (isLast) row.setAttribute("data-last", "1");
    if (isEarlierBtn) row.setAttribute("data-earlier", "1");
    const clock = formatStepClock(at);
    if (clock) row.title = clock;

    const rail = document.createElement("div");
    rail.className = "ncp-tl-rail";
    const dot = document.createElement("span");
    dot.className = "ncp-tl-dot";
    dot.setAttribute("data-kind", kind);
    if (kind === "done") dot.innerHTML = ICON_TL_CHECK;
    else if (kind === "attention") dot.textContent = "!";
    const line = document.createElement("span");
    line.className = "ncp-tl-line";
    rail.append(dot, line);

    const body = document.createElement("div");
    body.className = "ncp-tl-body";
    if (isEarlierBtn) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ncp-tl-earlier-btn";
      btn.textContent = title;
      btn.onclick = onEarlierClick;
      body.appendChild(btn);
    } else {
      const tEl = document.createElement("div");
      tEl.className = "ncp-tl-title";
      tEl.textContent = title;
      body.appendChild(tEl);
      if (detail) {
        const sub = document.createElement("div");
        sub.className = "ncp-tl-sub";
        sub.textContent = detail;
        body.appendChild(sub);
      }
    }

    row.append(rail, body);
    return row;
  }

  function buildDetailTopBar(d) {
    const isDone = d.status === "completed" || d.status === "ready_to_clean";
    const top = document.createElement("div");
    top.className = "ncp-detail-topbar";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "ncp-detail-icon-btn";
    backBtn.title = "返回活动";
    backBtn.setAttribute("aria-label", "返回活动");
    backBtn.innerHTML = ICON_BACK;
    backBtn.onclick = () => {
      setExpandedId(null);
      renderDrawer(true);
    };
    top.appendChild(backBtn);

    const right = document.createElement("div");
    right.className = "ncp-detail-top-right";

    const moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "ncp-detail-icon-btn";
    moreBtn.title = "更多操作";
    moreBtn.setAttribute("aria-label", "更多操作");
    moreBtn.innerHTML = ICON_MORE;
    moreBtn.onclick = (e) => {
      e.stopPropagation();
      detailMenuOpen = !detailMenuOpen;
      renderDrawer();
    };
    right.appendChild(moreBtn);

    if (detailMenuOpen) {
      const menu = document.createElement("div");
      menu.className = "ncp-detail-menu";
      const addOpt = (label, fn, tone) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        if (tone) b.setAttribute("data-tone", tone);
        b.onclick = (ev) => {
          ev.stopPropagation();
          detailMenuOpen = false;
          fn();
        };
        menu.appendChild(b);
      };
      if (!isDone) {
        addOpt("标记完成", () => void patchTask(d.id, { status: "completed" }));
        if (d.status !== "needs_attention") {
          addOpt("标为需关注", () => void patchTask(d.id, { status: "needs_attention", attentionReason: "待人工核对" }));
        }
      } else {
        addOpt("重新打开", () => void patchTask(d.id, { status: "active" }));
      }
      addOpt(d.managedDir ? "销毁活动" : "移除活动", () => {
        setExpandedId(null);
        void destroyTask(d.id);
      }, "danger");
      right.appendChild(menu);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ncp-detail-icon-btn";
    closeBtn.title = "收起";
    closeBtn.setAttribute("aria-label", "收起");
    closeBtn.innerHTML = ICON_CLOSE;
    closeBtn.onclick = () => setDrawerOpen(false);
    right.appendChild(closeBtn);

    top.appendChild(right);
    return top;
  }

  function buildDetailFooter(d) {
    const foot = document.createElement("div");
    foot.className = "ncp-detail-footer";

    const followBtn = document.createElement("button");
    followBtn.type = "button";
    followBtn.className = "ncp-foot-btn";
    if (!d.subSessionId) followBtn.setAttribute("data-tone", "accent");
    followBtn.textContent = "跟进";
    followBtn.onclick = (e) => {
      e.stopPropagation();
      insertPromptIntoComposer(`继续跟进任务「${d.title}」（id=${d.id}）：`);
      if (!WIDE_MQ.matches) setDrawerOpen(false);
    };
    foot.appendChild(followBtn);

    if (d.subSessionId) {
      const subBtn = document.createElement("button");
      subBtn.type = "button";
      subBtn.className = "ncp-foot-btn";
      subBtn.setAttribute("data-tone", "accent");
      subBtn.textContent = "进入子会话";
      subBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof window.__runeOpenSession === "function") {
          window.__runeOpenSession(d.subSessionId);
        } else {
          try { localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: d.subSessionId })); } catch {}
          window.location.reload();
        }
        if (!WIDE_MQ.matches) setDrawerOpen(false);
      };
      foot.appendChild(subBtn);
    }

    return foot;
  }

  function renderDossierDetailView(body, d) {
    const wrap = document.createElement("div");
    wrap.className = "ncp-detail-view";
    wrap.onclick = () => {
      if (detailMenuOpen) {
        detailMenuOpen = false;
        renderDrawer();
      }
    };

    const titleEl = document.createElement("h3");
    titleEl.className = "ncp-detail-title";
    titleEl.textContent = d.title;
    wrap.appendChild(titleEl);

    const statusPrefix = statusLabelCn(d.status);
    const summaryText = d.status === "needs_attention"
      ? (d.attentionReason || d.summary || "等待确认")
      : (d.summary || `${d.files || 0} 文件 · ${formatRelTime(d.updatedAt)}`);
    const sumEl = document.createElement("p");
    sumEl.className = "ncp-detail-summary";
    sumEl.textContent = `${statusPrefix} · ${summaryText}`;
    wrap.appendChild(sumEl);

    const divider = document.createElement("div");
    divider.className = "ncp-detail-divider";
    wrap.appendChild(divider);

    const tlHead = document.createElement("div");
    tlHead.className = "ncp-tl-heading";
    tlHead.textContent = "进度";
    wrap.appendChild(tlHead);

    const tl = document.createElement("div");
    tl.className = "ncp-tl";
    const steps = buildTimelineSteps(d);
    const showAll = Boolean(expandedEarlierMap[d.id]);
    const KEEP_RECENT = 5;

    if (steps.length > KEEP_RECENT + 2 && !showAll) {
      const first = steps[0];
      const recent = steps.slice(steps.length - KEEP_RECENT);
      tl.appendChild(renderTimelineRow({ ...first, isLast: false }));
      tl.appendChild(renderTimelineRow({
        kind: "earlier",
        title: "显示更早的更新",
        isLast: false,
        isEarlierBtn: true,
        onEarlierClick: () => {
          expandedEarlierMap[d.id] = true;
          renderDrawer();
        },
      }));
      recent.forEach((s, idx) => {
        tl.appendChild(renderTimelineRow({ ...s, isLast: idx === recent.length - 1 }));
      });
    } else {
      steps.forEach((s, idx) => {
        tl.appendChild(renderTimelineRow({ ...s, isLast: idx === steps.length - 1 }));
        if (idx === 0 && steps.length > KEEP_RECENT + 2 && showAll) {
          tl.appendChild(renderTimelineRow({
            kind: "earlier",
            title: "收起更早的更新",
            isLast: false,
            isEarlierBtn: true,
            onEarlierClick: () => {
              expandedEarlierMap[d.id] = false;
              renderDrawer();
            },
          }));
        }
      });
    }
    wrap.appendChild(tl);
    body.appendChild(wrap);
  }

  function renderActivityTab(body) {
    const dossiers = overview.dossiers || [];
    const schedules = overview.schedules || [];
    const machines = overview.machines || [];
    const cleanable = overview.counts?.cleanable || 0;

    if (expandedId) {
      const selected = dossiers.find((d) => d.id === expandedId);
      if (selected) {
        renderDossierDetailView(body, selected);
        return;
      }
      setExpandedId(null);
    }

    if (machines.length > 0) {
      const strip = document.createElement("div");
      strip.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;padding:0 2px 10px;margin-bottom:6px;border-bottom:0.5px solid var(--neot-cp-line);";
      for (const m of machines) {
        const chip = document.createElement("span");
        chip.title = `${m.displayName || m.machineId} (${m.platform}/${m.arch}) · ${m.workspaceRoot || ""}`;
        chip.style.cssText = `display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;line-height:1.3;background:var(--neot-cp-panel);color:${m.online ? "var(--neot-cp-ink)" : "var(--neot-cp-muted)"};opacity:${m.online ? "1" : "0.58"};`;
        const dot = document.createElement("span");
        dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${m.online ? "#5E836F" : "#9E9A92"};flex:none;`;
        const lbl = document.createElement("span");
        lbl.textContent = m.displayName || m.machineId;
        chip.append(dot, lbl);
        strip.appendChild(chip);
      }
      body.appendChild(strip);
    }

    const inProgressDossiers = dossiers.filter(
      (d) => d.status === "needs_attention" || d.status === "running" || d.status === "active",
    );
    const doneDossiers = dossiers.filter(
      (d) => d.status === "completed" || d.status === "ready_to_clean",
    );
    const activeSchedules = schedules.filter((s) => s.status === "active");
    const doneSchedules = schedules.filter((s) => s.status !== "active");

    const hasInProgress = inProgressDossiers.length > 0 || activeSchedules.length > 0;
    const hasDone = doneDossiers.length > 0 || doneSchedules.length > 0;

    if (!hasInProgress && !hasDone) {
      const empty = document.createElement("div");
      empty.className = "ncp-empty";
      empty.textContent = "暂无进行中的活动。\n在对话中直接吩咐，会自动分配设备、建工作区并整理在此。";
      body.appendChild(empty);
      return;
    }

    if (hasInProgress) {
      const head = document.createElement("div");
      head.className = "ncp-section-head";
      head.innerHTML = `<span class="ncp-section-label">进行中</span>`;
      body.appendChild(head);

      const listEl = document.createElement("div");
      listEl.className = "ncp-activity-list";
      for (const d of inProgressDossiers) listEl.appendChild(buildDossierRow(d));
      for (const s of activeSchedules) listEl.appendChild(buildScheduleRow(s));
      body.appendChild(listEl);
    }

    if (hasDone) {
      const doneTotal = doneDossiers.length + Math.min(doneSchedules.length, 6);
      const isCollapsed = doneCollapsed === null ? false : doneCollapsed;
      const head = document.createElement("div");
      head.className = "ncp-section-head";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "ncp-done-toggle";
      toggleBtn.setAttribute("data-collapsed", isCollapsed ? "1" : "0");
      toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
      toggleBtn.innerHTML = `<span class="ncp-done-chev">${ICON_CHEV_DOWN}</span><span>已完成</span><span class="ncp-done-count">${doneTotal}</span>`;
      toggleBtn.onclick = () => {
        doneCollapsed = !isCollapsed;
        try { localStorage.setItem(DONE_COLLAPSED_KEY, doneCollapsed ? "1" : "0"); } catch {}
        renderDrawer();
      };
      head.appendChild(toggleBtn);

      if (cleanable > 0) {
        const gcBtn = document.createElement("button");
        gcBtn.type = "button";
        gcBtn.className = "ncp-link-btn";
        gcBtn.textContent = `清理 (${cleanable})`;
        gcBtn.onclick = (e) => { e.stopPropagation(); void gcCleanable(); };
        head.appendChild(gcBtn);
      }
      body.appendChild(head);

      if (!isCollapsed) {
        const listEl = document.createElement("div");
        listEl.className = "ncp-activity-list";
        for (const d of doneDossiers) listEl.appendChild(buildDossierRow(d));
        for (const s of doneSchedules.slice(0, 6)) listEl.appendChild(buildScheduleRow(s));
        body.appendChild(listEl);
      }
    }
  }

  function buildScheduleRow(s) {
    const item = document.createElement("div");
    item.className = "ncp-item";
    const head = document.createElement("div");
    head.className = "ncp-item-head";
    const st = document.createElement("span");
    st.className = "ncp-status";
    st.setAttribute("data-s", s.status === "active" ? "schedule" : "completed");
    if (s.status === "active") st.innerHTML = ICON_CLOCK;

    const text = document.createElement("div");
    text.className = "ncp-item-text";
    const title = document.createElement("div");
    title.className = "ncp-item-title";
    title.textContent = s.title;
    const sub = document.createElement("div");
    sub.className = "ncp-item-sub";
    sub.textContent = s.status === "active"
      ? `定时提醒 · ${s.scheduledAt ? s.scheduledAt.slice(0, 16).replace("T", " ") : "待触发"}`
      : `已完成提醒 · ${s.summary || ""}`;
    text.append(title, sub);
    head.append(st, text);
    item.appendChild(head);
    return item;
  }

  function buildDossierRow(d) {
    const item = document.createElement("div");
    item.className = "ncp-item";

    const head = document.createElement("div");
    head.className = "ncp-item-head";
    head.onclick = () => {
      setExpandedId(d.id);
      renderDrawer(true);
      void fetchOverview();
    };

    const st = document.createElement("span");
    st.className = "ncp-status";
    st.setAttribute("data-s", d.status || "active");

    const text = document.createElement("div");
    text.className = "ncp-item-text";
    const title = document.createElement("div");
    title.className = "ncp-item-title";
    title.textContent = d.title;

    const sub = document.createElement("div");
    sub.className = "ncp-item-sub";
    if (d.status === "needs_attention") {
      const reason = d.attentionReason || d.summary || "等待确认";
      const b = document.createElement("b");
      b.textContent = "需要关注";
      sub.append(b, document.createTextNode(` · ${reason}`));
    } else if (d.summary) {
      sub.textContent = d.summary;
    } else {
      sub.textContent = `${d.files || 0} 文件 · ${formatRelTime(d.updatedAt)}`;
    }
    text.append(title, sub);
    head.append(st, text);
    item.appendChild(head);
    return item;
  }

  function renderFilesTab(body) {
    if (filePreview) {
      const top = document.createElement("div");
      top.className = "ncp-seg-bar";
      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "ncp-link-btn";
      backBtn.style.cssText = "display:inline-flex;align-items:center;gap:3px;";
      backBtn.innerHTML = `${ICON_BACK}<span>返回</span>`;
      backBtn.onclick = () => {
        filePreview = null;
        renderDrawer();
      };
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "ncp-link-btn";
      copyBtn.textContent = "复制路径";
      copyBtn.onclick = () => {
        try { navigator.clipboard.writeText(filePreview.path); copyBtn.textContent = "已复制"; } catch {}
      };
      top.append(backBtn, copyBtn);
      body.appendChild(top);

      const title = document.createElement("div");
      title.className = "ncp-item-title";
      title.textContent = filePreview.name;
      const meta = document.createElement("div");
      meta.className = "ncp-file-meta";
      meta.textContent = `${filePreview.path} · ${formatBytes(filePreview.size)}${filePreview.truncated ? "（前 48KB）" : ""}`;
      body.append(title, meta);

      if (filePreview.binary) {
        const note = document.createElement("div");
        note.className = "ncp-empty";
        note.textContent = "二进制文件暂不支持文本预览。";
        body.appendChild(note);
      } else {
        const pre = document.createElement("pre");
        pre.className = "ncp-preview-pre";
        pre.textContent = filePreview.content || "（空文件）";
        body.appendChild(pre);
      }
      return;
    }

    const bar = document.createElement("div");
    bar.className = "ncp-seg-bar";
    const seg = document.createElement("div");
    seg.className = "ncp-seg-control";
    seg.style.cssText = "width:100%;";
    for (const [id, label] of [["dossiers", "任务档案"], ["workspace", "工作区"]]) {
      const btn = document.createElement("button");
      btn.type = "button";
      if (filesScope === id) btn.setAttribute("data-active", "1");
      btn.textContent = label;
      btn.onclick = () => void fetchFiles(id);
      seg.appendChild(btn);
    }
    bar.appendChild(seg);
    body.appendChild(bar);

    if (filesLoading) {
      const loading = document.createElement("div");
      loading.className = "ncp-empty";
      loading.textContent = "加载中…";
      body.appendChild(loading);
      return;
    }

    if (filesList.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ncp-empty";
      empty.textContent = filesScope === "dossiers" ? "暂无任务产物文件。" : "工作区暂无可展示文件。";
      body.appendChild(empty);
      return;
    }

    for (const f of filesList) {
      const row = document.createElement("div");
      row.className = "ncp-file-row";
      row.onclick = () => void openFilePreview(f.path);

      const icon = document.createElement("span");
      icon.className = "ncp-file-icon";
      icon.innerHTML = ICON_FILE;

      const info = document.createElement("div");
      info.className = "ncp-file-info";
      const name = document.createElement("div");
      name.className = "ncp-file-name";
      name.textContent = f.name;
      const meta = document.createElement("div");
      meta.className = "ncp-file-meta";
      meta.textContent = `${f.groupName || "文件"} · ${formatBytes(f.size)} · ${formatRelTime(f.mtime)}`;
      info.append(name, meta);
      row.append(icon, info);
      body.appendChild(row);
    }
  }

  function renderCustomTab(body) {
    const cfg = overview.companion || {};
    if (!memoryLoaded && !memoryLoading) {
      void fetchMemories(memoryQuery);
    }

    // 1. Clean Apple-style search bar
    const searchWrap = document.createElement("div");
    searchWrap.style.cssText = "position:relative;margin-bottom:10px;";
    const searchInput = document.createElement("input");
    searchInput.className = "ncp-input";
    searchInput.type = "search";
    searchInput.setAttribute("data-ncp-mem-search", "1");
    searchInput.placeholder = "搜索记住了什么…";
    searchInput.value = memoryQuery;
    searchInput.style.cssText = "width:100%;height:34px;border-radius:10px;padding:0 12px;font-size:12.5px;";
    searchInput.oninput = () => {
      memoryQuery = searchInput.value;
      clearTimeout(memorySearchTimer);
      memorySearchTimer = setTimeout(() => { void fetchMemories(memoryQuery); }, 180);
    };
    searchWrap.appendChild(searchInput);
    body.appendChild(searchWrap);

    // 2. Quiet status & organize strip
    const statBar = document.createElement("div");
    statBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:0 2px 10px;margin-bottom:4px;border-bottom:0.5px solid var(--neot-cp-line);";
    const statLbl = document.createElement("span");
    statLbl.className = "ncp-field-hint";
    statLbl.textContent = memoryLoading && !memoryLoaded
      ? "正在读取记忆…"
      : `${memoryData.counts?.impressions ?? 0} 条印象 · ${memoryData.counts?.threads ?? 0} 段脉络`;
    const orgBtn = document.createElement("button");
    orgBtn.type = "button";
    orgBtn.className = "ncp-link-btn";
    orgBtn.textContent = "整理";
    orgBtn.onclick = async () => {
      orgBtn.disabled = true;
      orgBtn.textContent = "整理中…";
      try {
        const r = await fetch(`${getApiBase()}/organize`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: getPrimarySessionId() }),
        });
        if (r.ok) {
          const res = await r.json();
          customToast = res.skipped ? "记忆已是最新" : `已更新 ${res.topicCount || 0} 段脉络`;
          await Promise.all([fetchOverview(), fetchMemories(memoryQuery)]);
        }
      } catch {}
      renderDrawer();
    };
    statBar.append(statLbl, orgBtn);
    body.appendChild(statBar);

    if (customToast) {
      const t = document.createElement("div");
      t.className = "ncp-toast";
      t.style.marginBottom = "8px";
      t.textContent = customToast;
      body.appendChild(t);
    }

    // 3. Section: 关于你 (Personal impressions & preferences)
    const impressions = memoryData.impressions || [];
    if (impressions.length > 0) {
      const sec = document.createElement("div");
      sec.className = "ncp-section-head";
      sec.innerHTML = `<span class="ncp-section-label">关于你</span>`;
      body.appendChild(sec);

      const card = document.createElement("div");
      card.style.cssText = "background:var(--neot-cp-surface);border:0.5px solid var(--neot-cp-line);border-radius:12px;overflow:hidden;margin-bottom:14px;";
      impressions.slice(0, 20).forEach((imp, idx) => {
        const row = document.createElement("div");
        row.style.cssText = `display:flex;align-items:flex-start;gap:8px;padding:9px 11px;font-size:12.5px;line-height:1.45;color:var(--neot-cp-ink);${idx > 0 ? "border-top:0.5px solid var(--neot-cp-line);" : ""}`;
        const dot = document.createElement("span");
        dot.style.cssText = "width:5px;height:5px;border-radius:50%;background:#5E836F;margin-top:6px;flex:none;opacity:0.8;";
        const txt = document.createElement("span");
        txt.style.cssText = "flex:1;min-width:0;";
        txt.textContent = imp.text;
        row.append(dot, txt);
        if (imp.deletable) {
          const del = document.createElement("button");
          del.type = "button";
          del.title = "忘记这条记忆";
          del.textContent = "×";
          del.style.cssText = "border:none;background:transparent;color:var(--neot-cp-muted);cursor:pointer;font-size:14px;line-height:1;padding:0 2px;opacity:0.45;";
          del.onmouseenter = () => { del.style.opacity = "1"; };
          del.onmouseleave = () => { del.style.opacity = "0.45"; };
          del.onclick = async () => {
            try {
              await fetch(`${getApiBase()}/memories/preference`, {
                method: "DELETE",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: imp.text }),
              });
              await fetchMemories(memoryQuery);
            } catch {}
          };
          row.appendChild(del);
        }
        card.appendChild(row);
      });
      body.appendChild(card);
    }

    // 4. Section: 长期脉络 (Episodes & linked topics)
    const threads = memoryData.threads || [];
    if (threads.length > 0) {
      const sec = document.createElement("div");
      sec.className = "ncp-section-head";
      sec.innerHTML = `<span class="ncp-section-label">长期脉络</span>`;
      body.appendChild(sec);

      for (const th of threads.slice(0, 30)) {
        const isExp = memoryExpandedKey === th.key;
        const item = document.createElement("div");
        item.className = "ncp-item";
        if (isExp) item.setAttribute("data-expanded", "1");
        item.style.cursor = "pointer";
        item.onclick = () => {
          memoryExpandedKey = isExp ? null : th.key;
          renderDrawer();
        };

        const head = document.createElement("div");
        head.className = "ncp-item-head";
        const text = document.createElement("div");
        text.className = "ncp-item-text";
        const title = document.createElement("div");
        title.className = "ncp-item-title";
        title.textContent = th.title;
        const sub = document.createElement("div");
        sub.className = "ncp-item-sub";
        sub.style.cssText = isExp ? "white-space:normal;line-height:1.5;" : "";
        sub.textContent = th.summary;
        text.append(title, sub);
        head.appendChild(text);
        item.appendChild(head);

        if (isExp) {
          const actRow = document.createElement("div");
          actRow.className = "ncp-actions";
          actRow.style.padding = "0 12px 10px";
          const askBtn = document.createElement("button");
          askBtn.type = "button";
          askBtn.className = "ncp-act";
          askBtn.setAttribute("data-tone", "sage");
          askBtn.textContent = "沿此继续聊";
          askBtn.onclick = (e) => {
            e.stopPropagation();
            insertPromptIntoComposer(`关于「${th.title}」，我们继续：`);
          };
          actRow.appendChild(askBtn);
          item.appendChild(actRow);
        }
        body.appendChild(item);
      }
    } else if (!memoryLoading && impressions.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ncp-empty";
      empty.textContent = memoryQuery ? "没有找到匹配的记忆片段。" : "对话积累的个人印象与脉络会自动沉淀在这里。";
      body.appendChild(empty);
    }

    // 5. Quiet collapsible footer for rare preference/persona tweaks
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.style.cssText = "width:100%;display:flex;align-items:center;justify-content:space-between;margin-top:16px;padding:9px 10px;border-radius:10px;border:0.5px solid var(--neot-cp-line);background:transparent;color:var(--neot-cp-muted);font-size:12px;cursor:pointer;";
    toggleBtn.innerHTML = `<span>对话风格与指令</span><span>${showPrefsEditor ? "收起" : "展开"}</span>`;
    toggleBtn.onclick = () => {
      showPrefsEditor = !showPrefsEditor;
      renderDrawer();
    };
    body.appendChild(toggleBtn);

    if (showPrefsEditor) {
      const draft = {
        name: cfg.name || "Neot",
        persona: cfg.persona || "",
        customInstructions: cfg.customInstructions || "",
      };
      const g1 = document.createElement("div");
      g1.className = "ncp-group";
      g1.style.marginTop = "8px";

      const rName = document.createElement("div");
      rName.className = "ncp-row";
      rName.innerHTML = `<span class="ncp-field-label">称呼</span>`;
      const nameInput = document.createElement("input");
      nameInput.className = "ncp-input";
      nameInput.value = draft.name;
      nameInput.maxLength = 32;
      nameInput.oninput = () => { draft.name = nameInput.value; };
      rName.appendChild(nameInput);

      const rPersona = document.createElement("div");
      rPersona.className = "ncp-row";
      rPersona.innerHTML = `<span class="ncp-field-label">风格</span>`;
      const personaInput = document.createElement("input");
      personaInput.className = "ncp-input";
      personaInput.placeholder = "简洁直接、少废话、主动抓重点";
      personaInput.value = draft.persona;
      personaInput.oninput = () => { draft.persona = personaInput.value; };
      rPersona.appendChild(personaInput);

      const rDir = document.createElement("div");
      rDir.className = "ncp-row";
      rDir.innerHTML = `<span class="ncp-field-label">长期指令</span>`;
      const dirArea = document.createElement("textarea");
      dirArea.className = "ncp-textarea";
      dirArea.style.minHeight = "76px";
      dirArea.placeholder = "希望 Neot 长期遵守的规则或习惯";
      dirArea.value = draft.customInstructions;
      dirArea.oninput = () => { draft.customInstructions = dirArea.value; };
      rDir.appendChild(dirArea);

      g1.append(rName, rPersona, rDir);
      body.appendChild(g1);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "ncp-act";
      saveBtn.setAttribute("data-tone", "sage");
      saveBtn.style.cssText = "width:100%;height:32px;margin-top:8px;justify-content:center;";
      saveBtn.disabled = savingCustom;
      saveBtn.textContent = savingCustom ? "保存中…" : "保存偏好";
      saveBtn.onclick = () => void saveCompanion(draft);
      body.appendChild(saveBtn);
    }
  }

  let lastRenderedTab = null;

  function renderDrawer(resetScroll = false) {
    ensureMounted();
    const prevBody = drawerEl?.querySelector(".ncp-body");
    const prevScrollTop = (!resetScroll && lastRenderedTab === activeTab && prevBody) ? prevBody.scrollTop : 0;
    const activeEl = document.activeElement;
    const wasSearchFocused = Boolean(activeEl && activeEl.getAttribute?.("data-ncp-mem-search") === "1");
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;
    lastRenderedTab = activeTab;

    drawerEl.innerHTML = "";

    const activeDetailDossier = (activeTab === "activity" && expandedId)
      ? (overview.dossiers || []).find((d) => d.id === expandedId) || null
      : null;
    if (activeDetailDossier) {
      document.documentElement.setAttribute("data-neot-detail-view", "1");
      drawerEl.appendChild(buildDetailTopBar(activeDetailDossier));
      const body = document.createElement("div");
      body.className = "ncp-body";
      body.setAttribute("data-detail", "1");
      renderDossierDetailView(body, activeDetailDossier);
      drawerEl.appendChild(body);
      drawerEl.appendChild(buildDetailFooter(activeDetailDossier));
      if (prevScrollTop > 0) body.scrollTop = prevScrollTop;
      return;
    }
    document.documentElement.removeAttribute("data-neot-detail-view");

    const header = document.createElement("div");
    header.className = "ncp-header";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ncp-corner-btn";
    closeBtn.setAttribute("data-side", "right");
    closeBtn.title = "收起";
    closeBtn.innerHTML = ICON_CLOSE;
    closeBtn.onclick = () => setDrawerOpen(false);
    header.appendChild(closeBtn);

    const mascot = document.createElement("div");
    mascot.className = "ncp-mascot";
    mascot.setAttribute("aria-hidden", "true");
    header.appendChild(mascot);

    const name = document.createElement("div");
    name.className = "ncp-name";
    name.textContent = overview.companion?.name || "Neot";
    header.appendChild(name);

    const tabs = document.createElement("div");
    tabs.className = "ncp-tabs";
    tabs.setAttribute("role", "tablist");
    for (const [id, label] of [
      ["activity", "活动"],
      ["files", "文件"],
      ["custom", "记忆"],
    ]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = "ncp-tab";
      btn.setAttribute("aria-selected", String(activeTab === id));
      if (activeTab === id) btn.setAttribute("data-active", "1");
      btn.textContent = label;
      btn.onclick = () => {
        activeTab = id;
        setExpandedId(null);
        filePreview = null;
        customToast = "";
        showCreateForm = false;
        renderDrawer(true);
        if (id === "files") void fetchFiles(filesScope);
        else if (id === "activity") void fetchOverview();
        else if (id === "custom") void fetchMemories(memoryQuery);
      };
      tabs.appendChild(btn);
    }
    header.appendChild(tabs);
    drawerEl.appendChild(header);

    const body = document.createElement("div");
    body.className = "ncp-body";
    if (activeTab === "activity") renderActivityTab(body);
    else if (activeTab === "files") renderFilesTab(body);
    else renderCustomTab(body);
    drawerEl.appendChild(body);
    if (prevScrollTop > 0) {
      body.scrollTop = prevScrollTop;
    }
    if (wasSearchFocused) {
      const nextSearch = body.querySelector('[data-ncp-mem-search="1"]');
      if (nextSearch) {
        nextSearch.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) {
          try { nextSearch.setSelectionRange(selStart, selEnd); } catch {}
        }
      }
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawerOpen) setDrawerOpen(false);
  });


  // =========================================================================
  // "#" SPECIAL SYMBOL QUICK-REFERENCE PICKER (任务 / 话题 / 子会话 / 文件)
  // =========================================================================
  let hashMenuEl = null;
  let hashCache = null;
  let hashCacheAt = 0;
  let hashItems = [];
  let hashSelectedIdx = 0;
  let hashActiveMatch = null; // { editor, node, hashOffset, caretOffset, query }

  function ensureHashMenu() {
    if (!hashMenuEl) {
      hashMenuEl = document.createElement("div");
      hashMenuEl.id = "neot-hash-menu";
      hashMenuEl.setAttribute("role", "listbox");
      hashMenuEl.addEventListener("mousedown", (e) => {
        // Keep composer focus & caret alive when clicking a suggestion
        e.preventDefault();
      });
    }
    if (!hashMenuEl.isConnected) document.body.appendChild(hashMenuEl);
    return hashMenuEl;
  }

  function closeHashMenu() {
    hashActiveMatch = null;
    hashItems = [];
    hashSelectedIdx = 0;
    if (hashMenuEl) hashMenuEl.removeAttribute("data-open");
  }

  async function loadHashMentions() {
    const now = Date.now();
    if (hashCache && now - hashCacheAt < 15000) return hashCache;
    try {
      const r = await fetch(`${getApiBase()}/mentions`, { credentials: "same-origin" });
      if (r.ok) {
        hashCache = await r.json();
        hashCacheAt = now;
      }
    } catch {}
    return hashCache || { tasks: [], topics: [], sessions: [], files: [] };
  }

  function detectHashAtCaret() {
    const sel = window.getSelection();
    if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    const el = node.nodeType === 3 ? node.parentElement : node;
    const editor = el?.closest?.("[data-composer-input]");
    if (!editor || node.nodeType !== 3) return null;
    const textBefore = (node.textContent || "").slice(0, range.startOffset);
    const m = textBefore.match(/(^|\s)#([^\s#\[\]]{0,32})$/);
    if (!m) return null;
    const hashOffset = range.startOffset - m[2].length - 1;
    return {
      editor,
      node,
      hashOffset,
      caretOffset: range.startOffset,
      query: m[2].trim(),
    };
  }

  function insertHashItem(item) {
    if (!item || !hashActiveMatch) return;
    const { editor, node, hashOffset, caretOffset } = hashActiveMatch;
    const token = `#${item.kind}[${item.insertVal}] `;
    closeHashMenu();
    try {
      editor.focus({ preventScroll: true });
      const sel = window.getSelection();
      if (sel && node.isConnected) {
        const r = document.createRange();
        const maxLen = (node.textContent || "").length;
        r.setStart(node, Math.max(0, Math.min(hashOffset, maxLen)));
        r.setEnd(node, Math.max(0, Math.min(caretOffset, maxLen)));
        sel.removeAllRanges();
        sel.addRange(r);
        document.execCommand("insertText", false, token);
      }
    } catch {}
  }

  function renderHashMenu() {
    const menu = ensureHashMenu();
    if (!hashActiveMatch) {
      menu.removeAttribute("data-open");
      return;
    }
    const card = hashActiveMatch.editor.closest("[data-composer-card]") || hashActiveMatch.editor;
    const rect = card.getBoundingClientRect();
    const left = Math.max(12, Math.min(rect.left + 12, window.innerWidth - 392));
    const bottom = Math.max(12, window.innerHeight - rect.top + 8);
    menu.style.left = `${left}px`;
    menu.style.bottom = `${bottom}px`;
    menu.style.top = "auto";
    menu.innerHTML = "";

    const head = document.createElement("div");
    head.className = "nhm-head";
    head.innerHTML = `<span># 引用任务 · 话题 · 子会话 · 文件</span><span>↑↓ 选择 · Enter 插入</span>`;
    menu.appendChild(head);

    const list = document.createElement("div");
    list.className = "nhm-list";

    if (hashItems.length === 0) {
      const empty = document.createElement("div");
      empty.className = "nhm-empty";
      empty.textContent = "未找到匹配的任务、话题、子会话或文件";
      list.appendChild(empty);
    } else {
      hashItems.forEach((item, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nhm-item";
        btn.setAttribute("role", "option");
        if (idx === hashSelectedIdx) btn.setAttribute("data-selected", "1");
        btn.innerHTML = `<span class="nhm-badge">${item.kind}</span><span class="nhm-text"><div class="nhm-title"></div><div class="nhm-sub"></div></span>`;
        btn.querySelector(".nhm-title").textContent = item.title;
        btn.querySelector(".nhm-sub").textContent = item.sub || "";
        btn.onclick = () => insertHashItem(item);
        btn.onmouseenter = () => {
          hashSelectedIdx = idx;
          for (const el of list.querySelectorAll(".nhm-item")) el.removeAttribute("data-selected");
          btn.setAttribute("data-selected", "1");
        };
        list.appendChild(btn);
      });
    }
    menu.appendChild(list);
    menu.setAttribute("data-open", "1");
  }

  async function refreshHashPicker() {
    const match = detectHashAtCaret();
    if (!match) {
      closeHashMenu();
      return;
    }
    hashActiveMatch = match;
    const data = await loadHashMentions();
    if (!hashActiveMatch || hashActiveMatch.query !== match.query) return;
    const q = match.query.toLowerCase();
    const all = [
      ...(data.tasks || []).map((x) => ({ kind: "任务", title: x.title, sub: x.sub, insertVal: x.title })),
      ...(data.topics || []).map((x) => ({ kind: "话题", title: x.title, sub: x.sub, insertVal: x.title })),
      ...(data.sessions || []).map((x) => ({ kind: "会话", title: x.title, sub: x.sub, insertVal: x.title })),
      ...(data.files || []).map((x) => ({ kind: "文件", title: x.title, sub: x.sub, insertVal: x.path || x.title })),
    ];
    hashItems = (q
      ? all.filter((it) => `${it.kind} ${it.title} ${it.sub || ""}`.toLowerCase().includes(q))
      : all
    ).slice(0, 14);
    hashSelectedIdx = Math.min(hashSelectedIdx, Math.max(0, hashItems.length - 1));
    renderHashMenu();
  }

  document.addEventListener("input", (e) => {
    if (e.target instanceof Element && e.target.closest("[data-composer-input]")) {
      void refreshHashPicker();
    }
  });
  document.addEventListener("keyup", (e) => {
    if (["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(e.key)) return;
    if (e.target instanceof Element && e.target.closest("[data-composer-input]")) {
      void refreshHashPicker();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!hashActiveMatch || !hashMenuEl || hashMenuEl.getAttribute("data-open") !== "1") return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeHashMenu();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (hashItems.length > 0) {
        hashSelectedIdx = (hashSelectedIdx + 1) % hashItems.length;
        renderHashMenu();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (hashItems.length > 0) {
        hashSelectedIdx = (hashSelectedIdx - 1 + hashItems.length) % hashItems.length;
        renderHashMenu();
      }
    } else if ((e.key === "Enter" || e.key === "Tab") && hashItems.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      insertHashItem(hashItems[hashSelectedIdx]);
    }
  }, true);
  document.addEventListener("click", (e) => {
    if (hashMenuEl && hashMenuEl.getAttribute("data-open") === "1") {
      if (!(e.target instanceof Element) || (!e.target.closest("#neot-hash-menu") && !e.target.closest("[data-composer-input]"))) {
        closeHashMenu();
      }
    }
  });


  if (drawerOpen) {
    document.documentElement.setAttribute("data-neot-companion-open", "1");
  }
  renderTrigger();
  renderDrawer();
  void fetchOverview();

  let rafPending = false;
  const observer = new MutationObserver(() => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      ensureMounted();
    });
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-conversation-session"],
  });

  let pollTick = 0;
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    pollTick++;
    const viewingActive = Boolean(drawerOpen && activeTab === "activity" && expandedId && (overview.dossiers || []).some((d) => d.id === expandedId && (d.status === "running" || d.status === "active" || d.status === "needs_attention")));
    if (viewingActive) { void fetchOverview(); return; }
    if (!showCreateForm && pollTick % 2 === 0) void fetchOverview();
  }, 4000);
})();


/* ── Neot Web Signature Features (Living Top-Center Emblem, Native Quote Chip, Side-of-Bubble Rail, Push-to-Talk Mic, Resizable Drawer) ── */
(() => {
  if (window.__NEOT_WEB_FEATURES_INIT__) return;
  window.__NEOT_WEB_FEATURES_INIT__ = true;
  // Skip when a native desktop WebView bridge already owns these enhancements
  if (document.documentElement.getAttribute("data-rune-client") === "macos") return;

  const STYLE_ID = "neot-web-features-style";
  const pinWebStyleLast = () => {
    const head = document.head;
    if (!head) return;
    const el = document.getElementById(STYLE_ID);
    if (el && head.lastElementChild !== el) head.appendChild(el);
  };

  const BOOT_PRIMARY_ID = (window.__NEOT_PRIMARY_BOOT__?.primarySessionId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  const HIDE_PRIMARY_ROW_CSS = BOOT_PRIMARY_ID
    ? `[data-row-key="session:${BOOT_PRIMARY_ID}"] { display: none !important; }`
    : "";

  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = `
      ${HIDE_PRIMARY_ROW_CSS}
      /* 0. Single-Logo Rule on Web: hide ALL duplicate top-left logos & let cleanTopLeftOpener() render crisp ◫ icon! */
      html[data-neo-app-nav] body #root [class*="_logoRow"] [class*="_brandMark"],
      html[data-neo-app-nav] body #root [class*="_logoRow"] [class*="_railMark"],
      html[data-neo-app-nav] body #root [data-sidebar-collapsed] [class*="_logoRow"] [class*="_railMark"],
      html body #root [class*="_logoRow"] [class*="_brandMark"],
      html body #root [class*="_logoRow"] [class*="_railMark"],
      html[data-neo-app-nav] body #root [class*="_logoRow"] svg[viewBox="0 0 23.16 17.04"],
      html[data-neo-app-nav] body #root [class*="_toggle"] svg[viewBox="0 0 23.16 17.04"],
      html[data-neo-app-nav] body .neo-sidebar-open > .neot-horizontal,
      html[data-neo-app-nav] body .neo-sidebar-open > span,
      html[data-neo-theme] body .neo-sidebar-open > span,
      html[data-neot-primary-view="1"] body #root .neot-composer-buddy,
      html[data-neot-primary-view="1"] body #root .neot-buddy-mark {
        display: none !important;
        background: none !important;
        background-image: none !important;
      }
      /* Sidebar top-left: preserve the original sculpted SVG "Neot" logotype from index.html + right-aligned ◫ toggle flush with 主对话 / 🎛 below! */
      html[data-neo-app-nav] body #root [class*="_logoRow"],
      html body #root [class*="_logoRow"] {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        min-height: 50px !important;
        height: 50px !important;
        padding: 8px calc(var(--dsh-sidebar-paint-inset, 3px) + 1px) 8px 14px !important;
        box-sizing: border-box !important;
      }
      html[data-neo-app-nav] body #root [class*="_logoRow"] button[class*="_brand"],
      html body #root [class*="_logoRow"] button[class*="_brand"] {
        display: inline-flex !important;
        align-items: center !important;
        height: 32px !important;
        padding: 0 !important;
        margin: 0 !important;
        cursor: pointer !important;
        outline: none !important;
      }
      html[data-neo-app-nav] body #root [class*="_logoRow"] [class*="_brandName"],
      html body #root [class*="_logoRow"] [class*="_brandName"] {
        display: inline-block !important;
        font-size: 0 !important;
        color: transparent !important;
        line-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        height: 32px !important;
        min-height: 32px !important;
      }
      html[data-neo-app-nav] body #root [class*="_logoRow"] [class*="_brandName"] > * {
        display: none !important;
      }
      html[data-neo-app-nav] body #root [class*="_logoRow"] button[class*="_toggle"],
      html body #root [class*="_logoRow"] button[class*="_toggle"] {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 28px !important;
        height: 28px !important;
        padding: 0 !important;
        margin: 0 !important;
        border-radius: var(--dsw-radius-sm, 8px) !important;
        color: var(--dsw-alias-label-secondary, var(--neot-cp-muted, #6E6A63)) !important;
        outline: none !important;
        box-shadow: none !important;
      }
      html[data-neo-app-nav] body #root [class*="_logoRow"] button[class*="_toggle"]:focus,
      html[data-neo-app-nav] body #root [class*="_logoRow"] button[class*="_toggle"]:focus-visible,
      html body #root [class*="_logoRow"] button[class*="_toggle"]:focus,
      html body #root [class*="_logoRow"] button[class*="_toggle"]:focus-visible {
        outline: none !important;
        box-shadow: none !important;
      }
      /* Suppress blank Hero ("Admin，接下来做什么？") unless user explicitly creates a new session */
      html:not([data-neot-allow-hero="1"]) body #root [data-phase="hero"],
      html:not([data-neot-allow-hero="1"]) body #root [data-phase="settling"],
      html:not([data-neot-allow-hero="1"]) body #root [class*="_hero"] {
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      /* Collapsed desktop rail: ALWAYS show panelIcon at rest (NEVER hide until hover!), and keep identical muted secondary ink! */
      html[data-neo-app-nav] body #root [class*="_collapsed"] button[class*="_toggle"] [class*="_panelIcon"],
      html body #root [class*="_collapsed"] button[class*="_toggle"] [class*="_panelIcon"],
      html[data-neo-app-nav] body #root [data-sidebar-collapsed] button[class*="_toggle"] [class*="_panelIcon"],
      html body #root [data-sidebar-collapsed] button[class*="_toggle"] [class*="_panelIcon"],
      html[data-neo-app-nav] body #root [class*="_logoRow"] button[class*="_toggle"] svg,
      html body #root [class*="_logoRow"] button[class*="_toggle"] svg {
        display: block !important;
        opacity: 1 !important;
        visibility: visible !important;
      }
      html[data-neo-app-nav] body #root [class*="_collapsed"] button[class*="_toggle"],
      html body #root [class*="_collapsed"] button[class*="_toggle"],
      html[data-neo-app-nav] body #root [data-sidebar-collapsed] button[class*="_toggle"],
      html body #root [data-sidebar-collapsed] button[class*="_toggle"] {
        color: var(--dsw-alias-label-secondary, var(--neot-cp-muted, #6E6A63)) !important;
      }
      /* Hide redundant "‹ 主对话" button in side session headers (sidebar "✦ 主对话" / "Neot" already returns to Primary Thread) */
      html body #root #neot-back-primary-btn,
      #neot-back-primary-btn {
        display: none !important;
      }
      /* Collapsed sidebar opener: 100% identical to inside-sidebar native IconPanelLeftOutlineRegular (size 16/18, thin 1.2 stroke, muted secondary color) */
      html body #root button[data-sidebar-opener],
      html[data-neo-app-nav] body #root button[data-sidebar-opener] {
        --neot-logo: none !important;
        --neot-harness-emblem: none !important;
        background-image: none !important;
        width: 28px !important;
        height: 28px !important;
        min-width: 28px !important;
        min-height: 28px !important;
        flex: 0 0 28px !important;
        padding: 0 !important;
        border-radius: var(--dsw-radius-sm, 8px) !important;
        color: var(--dsw-alias-label-secondary, var(--neot-cp-muted, #6E6A63)) !important;
        opacity: 1 !important;
      }
      @media (hover: hover) {
        html body #root button[data-sidebar-opener]:hover,
        html[data-neo-app-nav] body #root button[data-sidebar-opener]:hover {
          background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08)) !important;
        }
      }
      html body #root button[data-sidebar-opener] > svg,
      html[data-neo-app-nav] body #root button[data-sidebar-opener] > svg,
      html body #root button[data-neot-clean-opener="1"] > svg.neot-clean-sb-svg,
      html[data-neo-app-nav] body #root button[data-neot-clean-opener="1"] > svg.neot-clean-sb-svg,
      html body button[data-neot-clean-opener="1"] > svg.neot-clean-sb-svg {
        display: block !important;
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: none !important;
        width: 16px !important;
        height: 16px !important;
      }
      /* Mobile: remove top-left sidebar button visually (keep in DOM for swipe gesture .click()), clean zero-clutter top bar! */
      @media (max-width: 900px) {
        html[data-neo-app-nav] body #root button:is(.neo-sidebar-open, [data-sidebar-opener]),
        html body #root button:is(.neo-sidebar-open, [data-sidebar-opener]),
        html[data-neo-app-nav] body button:is(.neo-sidebar-open, [data-sidebar-opener]) {
          --neot-logo: none !important;
          --neot-harness-emblem: none !important;
          width: 0 !important;
          height: 0 !important;
          min-width: 0 !important;
          min-height: 0 !important;
          flex: 0 0 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          overflow: hidden !important;
          opacity: 0 !important;
          pointer-events: none !important;
          background: transparent !important;
          background-image: none !important;
        }
        html body #root [data-conversation-header-leading],
        html[data-neo-app-nav] body #root [data-conversation-header-leading] {
          width: 0 !important;
          min-width: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          pointer-events: none !important;
        }
        html body #root [data-sidebar-drawer] [class*="_logoRow"] button[class*="_toggle"] {
          opacity: 0.72 !important;
        }
        /* Center specific/side session header title on mobile (native iOS nav-bar feel since left button & right ··· are hidden!) */
        html:not([data-neot-primary-view="1"]) body #root header:has([data-conversation-header-leading]) {
          grid-template-columns: minmax(0, 1fr) !important;
          min-height: calc(48px + env(safe-area-inset-top, 0px)) !important;
          padding: max(8px, env(safe-area-inset-top, 0px)) 16px 8px 16px !important;
          align-items: center !important;
        }
        html:not([data-neot-primary-view="1"]) body #root header:has([data-conversation-header-leading]) [class*="_titleRow"],
        html:not([data-neot-primary-view="1"]) body #root header:has([data-conversation-header-leading]) [class*="_titleCluster"],
        html:not([data-neot-primary-view="1"]) body #root header:has([data-conversation-header-leading]) [class*="_crumbs"] {
          grid-column: 1 !important;
          justify-content: center !important;
          padding-inline: 0 !important;
          margin-inline: auto !important;
          text-align: center !important;
          -webkit-mask-image: none !important;
          mask-image: none !important;
        }
      }

      /* 0b. Clean Simplified Composer Bar (100% hash-independent selectors — immune to cached/different CSS module hashes!) */
      html body #root [data-composer-card] [class*="_row"],
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_row"] {
        --dsh-composer-model-text-display: block !important;
        --dsh-composer-model-icon-display: none !important;
      }
      /* Kill ugly green focus-visible outline box from neot-harness-20261212.css on composer buttons */
      html[data-neo-app-nav] body #root [data-composer-card] button:focus,
      html[data-neo-app-nav] body #root [data-composer-card] button:focus-visible,
      html body #root [data-composer-card] button:focus,
      html body #root [data-composer-card] button:focus-visible {
        outline: none !important;
        box-shadow: none !important;
      }
      html body #root [data-composer-card] button[class*="_add"] {
        flex: 0 0 34px !important;
        width: 34px !important;
        height: 34px !important;
        min-width: 34px !important;
        min-height: 34px !important;
        touch-action: manipulation !important;
        position: relative !important;
        z-index: 3 !important;
      }
      /* Model selector trigger (hash-independent via [class*="_trailing"] button[aria-haspopup="menu"]):
       * Hide database icon & effort text ("default"), center model name strictly on ONE clean line! */
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"],
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] {
        display: inline-flex !important;
        flex-direction: row !important;
        flex-wrap: nowrap !important;
        align-items: center !important;
        justify-content: center !important;
        min-width: 0 !important;
        height: 30px !important;
        min-height: 30px !important;
        padding: 0 6px !important;
        gap: 3px !important;
        line-height: 1 !important;
      }
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerIcon"],
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerIcon"],
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > svg:first-of-type:not(:last-of-type),
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > svg:first-of-type:not(:last-of-type),
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerEffort"],
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerEffort"],
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:nth-of-type(2),
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:nth-of-type(2) {
        display: none !important;
      }
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerLabel"],
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerLabel"],
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:first-of-type,
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:first-of-type {
        display: block !important;
        max-width: 148px !important;
        height: 30px !important;
        line-height: 30px !important;
        font-size: 12.5px !important;
        font-weight: 500 !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="badgedName"],
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="badgedName"] {
        display: inline !important;
        white-space: nowrap !important;
        line-height: 30px !important;
      }
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="badge"]:not([class*="badgedName"]),
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="badge"]:not([class*="badgedName"]) {
        display: none !important;
      }
      html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > svg:last-of-type,
      html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > svg:last-of-type {
        display: block !important;
        flex: 0 0 auto !important;
        margin: 0 !important;
      }
      /* Hide bulky permission preset container & duplicate photo button cleanly in Primary Thread */
      html[data-neot-primary-view="1"] body #root [data-composer-card] [class*="_modes"],
      html[data-neot-primary-view="1"] body #root [data-composer-card] button.neo-photo-button {
        display: none !important;
      }
      /* Mobile Single-Row Composer Guarantee (BOTH Primary Thread AND all Specific/Side Sessions):
       * Never wrap into 2 rows! Compact permission pill to icon-only, hide duplicate photo button,
       * size icon controls cleanly at 30px, and let the readable Model Name flex-shrink with ellipsis. */
      @media (max-width: 900px) {
        /* Low, thumb-friendly mobile composer seat:
         * - Keyboard closed: sits snug & low near the bottom edge / Home Indicator
         * - Keyboard open: docks tightly 4px above the soft keyboard
         * - Smooth transition glides cleanly with keyboard animation */
        html body #root [class*="_composerSeat"],
        html[data-neo-app-nav] body #root [class*="_composerSeat"] {
          padding-bottom: 0 !important;
          background: linear-gradient(
            180deg,
            color-mix(in srgb, var(--neot-cp-bg) 0%, transparent) 0px,
            var(--neot-cp-bg) 20px
          ) !important;
        }
        html[data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card] {
          margin-bottom: 0 !important;
        }
        html body #root [class*="_composerStack"],
        html[data-neo-app-nav] body #root [class*="_composerStack"] {
          padding-bottom: max(6px, calc(env(safe-area-inset-bottom, 0px) - 8px)) !important;
          transition: padding-bottom 180ms cubic-bezier(0.22, 1, 0.36, 1) !important;
        }
        html[data-neo-keyboard] body #root [class*="_composerStack"],
        html[data-neo-app-nav][data-neo-keyboard] body #root [class*="_composerStack"] {
          padding-bottom: 4px !important;
        }
        html body #root [data-composer-card] [class*="_row"],
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_row"] {
          --dsw-composer-mobile-icon: 30px !important;
          --dsh-composer-model-text-display: block !important;
          --dsh-composer-model-icon-display: none !important;
          flex-wrap: nowrap !important;
          align-items: center !important;
          column-gap: 4px !important;
          row-gap: 0 !important;
          padding: 3px 8px 7px !important;
        }
        html body #root [data-composer-card] :is([class*="_tools"], [class*="_modes"], [class*="_trailing"], [class*="_standardControls"]):not([hidden]),
        html[data-neo-app-nav] body #root [data-composer-card] :is([class*="_tools"], [class*="_modes"], [class*="_trailing"], [class*="_standardControls"]):not([hidden]) {
          flex-wrap: nowrap !important;
          min-width: 0 !important;
          gap: 3px !important;
          align-items: center !important;
        }
        html body #root [data-composer-card] [class*="_tools"]:not([hidden]),
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_tools"]:not([hidden]) {
          flex: 0 0 auto !important;
        }
        html body #root [data-composer-card] [class*="_trailing"],
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] {
          flex: 1 1 auto !important;
          justify-content: flex-end !important;
          margin-left: 0 !important;
        }
        html body #root [data-composer-card] [class*="_standardControls"]:not([hidden]),
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_standardControls"]:not([hidden]) {
          flex: 0 1 auto !important;
          max-width: 100% !important;
          justify-content: flex-end !important;
        }
        /* Hide duplicate photo shortcut on mobile across ALL sessions (already available in + menu) */
        html body #root [data-composer-card] button.neo-photo-button,
        html[data-neo-app-nav] body #root [data-composer-card] button.neo-photo-button {
          display: none !important;
        }
        /* Keep + / voice / mic / send crisp, uniform, non-shrinking on 1 row (+ gets generous invisible touch area!) */
        html body #root [data-composer-card] button[class*="_add"],
        html[data-neo-app-nav] body #root [data-composer-card] button[class*="_add"] {
          flex: 0 0 30px !important;
          width: 30px !important;
          height: 30px !important;
          min-width: 30px !important;
          min-height: 30px !important;
          overflow: visible !important;
        }
        html body #root [data-composer-card] button[class*="_add"]::after,
        html[data-neo-app-nav] body #root [data-composer-card] button[class*="_add"]::after {
          content: "";
          position: absolute;
          inset: -8px;
        }
        html body #root [data-composer-card] [class*="_row"] button:not([role=menuitem]):not([role=option]):not([aria-haspopup="menu"]):not([data-composer-action]),
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_row"] button:not([role=menuitem]):not([role=option]):not([aria-haspopup="menu"]):not([data-composer-action]) {
          min-width: 30px !important;
          min-height: 30px !important;
          height: 30px !important;
          flex-shrink: 0 !important;
        }
        html body #root [data-composer-card] button[data-composer-action],
        html[data-neo-app-nav] body #root [data-composer-card] button[data-composer-action] {
          flex: 0 0 32px !important;
          width: 32px !important;
          height: 32px !important;
          min-width: 32px !important;
          min-height: 32px !important;
          transform: none !important;
        }
        /* In specific/side sessions on mobile: keep permission/mode selector usable as compact icon-only pill */
        html body #root [data-composer-card] [class*="_modes"] button,
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_modes"] button {
          width: 30px !important;
          min-width: 30px !important;
          max-width: 30px !important;
          padding: 0 !important;
          gap: 0 !important;
          justify-content: center !important;
        }
        html body #root [data-composer-card] [class*="_modes"] [class*="triggerLabel"],
        html body #root [data-composer-card] [class*="_modes"] [class*="chevron"],
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_modes"] [class*="triggerLabel"],
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_modes"] [class*="chevron"] {
          display: none !important;
        }
        /* Readable Model Name on Mobile: strictly 1 single line, dead-center vertically, cleanly ellipsizes */
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] > *:has(button[aria-haspopup="menu"]),
        html body #root [data-composer-card] [class*="_trailing"] > *:has(button[aria-haspopup="menu"]),
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_standardControls"] > *:has(button[aria-haspopup="menu"]),
        html body #root [data-composer-card] [class*="_standardControls"] > *:has(button[aria-haspopup="menu"]) {
          display: inline-flex !important;
          align-items: center !important;
          flex: 0 1 auto !important;
          min-width: 0 !important;
          max-width: 100% !important;
          height: 30px !important;
        }
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"],
        html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] {
          min-width: 0 !important;
          max-width: 100% !important;
          height: 30px !important;
          min-height: 30px !important;
          padding: 0 4px 0 6px !important;
          gap: 2px !important;
        }
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerLabel"],
        html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] [class*="triggerLabel"],
        html[data-neo-app-nav] body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:first-of-type,
        html body #root [data-composer-card] [class*="_trailing"] button[aria-haspopup="menu"] > span:first-of-type {
          max-width: clamp(72px, 34vw, 146px) !important;
          height: 30px !important;
          line-height: 30px !important;
          font-size: 12.5px !important;
        }
      }

      /* 0c. Hide developer conversation tab strip (对话 | 轨迹 | 统计 | ...) & unused top-right "···" header menu button */
      html body #root [data-conversation-tabs],
      html body #root [class*="_tabs"]:has([data-conversation-tabs]),
      html body #root [class*="_headerMenuButton"],
      html[data-neot-primary-view="1"] body #root [class*="_headerUtilities"] {
        display: none !important;
      }

      /* 1. Top-Center Living Neot Companion Emblem (dead-center of chat column, progressive mist fade!) */
      html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        height: 76px !important;
        min-height: 76px !important;
        overflow: visible !important;
        background: transparent !important;
        border-bottom: none !important;
        pointer-events: none !important;
        isolation: isolate !important;
        z-index: 20 !important;
      }
      html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading])::before {
        content: "" !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        height: 76px !important;
        pointer-events: none !important;
        z-index: -1 !important;
        background: linear-gradient(
          180deg,
          var(--neot-cp-bg, #FCFBF9) 0%,
          var(--neot-cp-bg, #FCFBF9) 48%,
          color-mix(in srgb, var(--neot-cp-bg, #FCFBF9) 80%, transparent) 74%,
          transparent 100%
        ) !important;
        -webkit-backdrop-filter: none !important;
        backdrop-filter: none !important;
        -webkit-mask-image: none !important;
        mask-image: none !important;
      }
      html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) > *,
      html[data-neot-primary-view="1"] body #root [data-conversation-header-leading],
      html[data-neot-primary-view="1"] body #root button[data-sidebar-opener] {
        position: relative !important;
        z-index: 25 !important;
      }
      html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) button,
      html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) a {
        pointer-events: auto !important;
      }
      html[data-neot-primary-view="1"] body #root [data-conversation-scroll] > [data-slot="conversation.session"] {
        padding-top: 64px !important;
      }
      html[data-neot-primary-view="1"] body #root [data-conversation-header-corner] > *:not(#neot-companion-trigger) {
        display: none !important;
      }
      html[data-neot-primary-view="1"] body #root #neot-companion-trigger {
        position: absolute !important;
        left: 50% !important;
        top: 10px !important;
        transform: translateX(-50%) !important;
        z-index: 30 !important;
        width: 48px !important;
        height: 48px !important;
        padding: 0 !important;
        margin: 0 !important;
        border: none !important;
        border-radius: 50% !important;
        background: transparent !important;
        box-shadow: none !important;
        -webkit-backdrop-filter: none !important;
        backdrop-filter: none !important;
        color: #151312 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        cursor: pointer !important;
        overflow: visible !important;
        transition: opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      html[data-neo-theme="dark"][data-neot-primary-view="1"] body #root #neot-companion-trigger {
        color: #F5F2EB !important;
        background: transparent !important;
      }
      html[data-neot-companion-open="1"][data-neot-primary-view="1"] body #root #neot-companion-trigger {
        opacity: 0 !important;
        transform: translateX(-50%) scale(0.76) !important;
        pointer-events: none !important;
      }
      #neot-companion-trigger .neot-web-living-aura,
      #neot-web-drawer-mascot .neot-web-living-aura {
        position: absolute;
        inset: -7px;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(var(--neot-emblem-aura-rgb, 126, 168, 147), 0.30) 0%, rgba(var(--neot-emblem-aura-rgb, 126, 168, 147), 0) 70%);
        opacity: var(--neot-prox, 0);
        transform: scale(calc(0.82 + var(--neot-prox, 0) * 0.34));
        pointer-events: none;
        transition: opacity 160ms ease;
      }
      #neot-companion-trigger .neot-web-living-wrap,
      #neot-web-drawer-mascot .neot-web-living-wrap {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        will-change: transform;
        transform:
          translate3d(var(--neot-tx, 0px), var(--neot-ty, 0px), 0)
          rotate(var(--neot-rot, 0deg))
          scale(var(--neot-scale, 1));
        filter: drop-shadow(0 3px 10px rgba(var(--neot-accent-rgb, 70, 104, 86), 0.16));
      }
      html[data-neot-custom-bubble="1"] body #root [class*="_userRow"] [class*="_bubble"] {
        background: var(--neot-user-bubble) !important;
      }
      #neot-web-drawer-mascot .neot-web-living-wrap { width: 52px; height: 52px; }
      #neot-companion-trigger.neot-hop .neot-web-living-wrap,
      #neot-web-drawer-mascot.neot-hop .neot-web-living-wrap {
        animation: neot-web-hop 420ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes neot-web-hop {
        0%   { transform: translate3d(var(--neot-tx, 0px), var(--neot-ty, 0px), 0) scale(0.88); }
        45%  { transform: translate3d(var(--neot-tx, 0px), calc(var(--neot-ty, 0px) - 5px), 0) scale(1.13); }
        100% { transform: translate3d(var(--neot-tx, 0px), var(--neot-ty, 0px), 0) scale(var(--neot-scale, 1)); }
      }
      #neot-companion-drawer .ncp-mascot {
        background: none !important;
        background-image: none !important;
        filter: none !important;
        visibility: hidden !important;
      }
      #neot-web-drawer-mascot {
        position: fixed;
        top: 28px;
        right: calc(min(var(--neot-cp-width, 356px), 92vw) / 2 - 26px);
        width: 52px;
        height: 52px;
        z-index: 960;
        border: none;
        padding: 0;
        background: transparent;
        color: #151312;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transform: translateX(18px) scale(0.84);
        transition: opacity 160ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 160ms;
      }
      html[data-neo-theme="dark"] #neot-web-drawer-mascot { color: #F5F2EB; }
      html[data-neot-companion-open="1"] #neot-web-drawer-mascot {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
        transform: translateX(0) scale(1);
        transition: opacity 180ms ease 40ms, transform 220ms cubic-bezier(0.22, 1, 0.36, 1) 40ms, visibility 0ms linear 0ms;
      }
      html[data-neot-drawer-resizing="1"] #neot-web-drawer-mascot { transition: none !important; }
      html[data-neot-detail-view="1"] #neot-web-drawer-mascot {
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }

      /* 2. Fuller Editorial Reading Column (920px chat text track + 952px composer card so inner input text aligns optically flush with chat text!) */
      html[data-neot-primary-view="1"] body #root [class*="_body"]:has([data-conversation-scroll]) {
        --dsh-chat-content-width: min(calc(100% - 64px), 920px) !important;
        --dsh-composer-card-max-width: min(calc(100% - 32px), 952px) !important;
      }
      html[data-neot-primary-view="1"] body #root [data-turn-process],
      html[data-neot-primary-view="1"] body #root [data-step-process],
      html[data-neot-primary-view="1"] body #root [data-turn-process-member] {
        max-width: 100% !important;
        width: 100%;
        box-sizing: border-box;
      }
      /* Native bubble-free assistant replies directly on the canvas (clean typography, zero bubble box!) */
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) [class*="_root"] > [class*="_body"] {
        background: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        padding: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        font-size: 15px !important;
        line-height: 1.68 !important;
        letter-spacing: -0.005em !important;
      }
      /* Harmonize User sent bubble width: control max-width ONLY on _userStack and let _bubble fill 100% (fixes double percentage squeeze!) */
      html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_userStack"] {
        max-width: min(82%, 720px) !important;
      }
      html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] {
        max-width: 100% !important;
        width: fit-content !important;
        padding: 10px 16px !important;
      }

      /* 3. Completely Merge [data-turn-tail] into ONE Single Unified Action + Metadata Bar!
       *    Keep original [data-turn-tail] visually collapsed (mounted in DOM so React & native popovers stay 100% intact)
       *    while our unified .neot-side-actions renders Copy / Speak / Quote / Emoji / Process / Sub-session + Usage + Time! */
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-tail"]:not(:has([class*="_card"])) {
        height: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-tail"]:has([class*="_card"]) [data-turn-tail] > [class*="_actions"] {
        display: none !important;
      }
      body #root [data-composer-card] button:not([data-composer-action="send"]):not([data-composer-action="continue"]):not([data-composer-action="stop"]):not([class*="_add"]):not([data-calling="1"]):not([data-recording="1"]):not([aria-pressed="true"]) {
        color: var(--dsw-alias-label-secondary, var(--neot-cp-muted)) !important;
      }
      body #root [data-composer-card] [class*="_quote_"][data-removable] {
        display: inline-flex !important;
        align-items: center !important;
        gap: 5px !important;
        max-width: min(100%, 560px) !important;
        padding: 3px 10px 3px 8px !important;
        margin: 0 5px 3px 0 !important;
        border-radius: 9px !important;
        background: rgba(78, 114, 95, 0.11) !important;
        border: 0.5px solid rgba(78, 114, 95, 0.22) !important;
        color: #2E5743 !important;
        font-size: 13px !important;
        line-height: 1.38 !important;
        vertical-align: middle !important;
      }
      html[data-neo-theme="dark"] body #root [data-composer-card] [class*="_quote_"][data-removable] {
        background: rgba(123, 176, 148, 0.16) !important;
        border-color: rgba(123, 176, 148, 0.28) !important;
        color: #A2CEB6 !important;
      }
      /* Touch-safe Push-to-Talk Mic Button (prevents iOS Safari long-press callout & scroll hijack!) */
      body #root [data-composer-card] button[aria-label="开始录音"],
      body #root [data-composer-card] button[aria-label="Start recording"] {
        touch-action: none !important;
        -webkit-touch-callout: none !important;
        -webkit-user-select: none !important;
        user-select: none !important;
      }
      /* Push-to-Talk visual ring on composer */
      html[data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card][data-neot-ptt="recording"],
      body #root [class*="_card"][data-composer-card][data-neot-ptt="recording"] {
        border-color: rgba(82, 138, 108, 0.72) !important;
        box-shadow: 0 0 0 3px rgba(82, 138, 108, 0.18) !important;
      }
      html[data-neot-primary-view="1"] body #root [class*="_card"][data-composer-card][data-neot-ptt="cancel"],
      body #root [class*="_card"][data-composer-card][data-neot-ptt="cancel"] {
        border-color: rgba(214, 86, 72, 0.72) !important;
        box-shadow: 0 0 0 3px rgba(214, 86, 72, 0.16) !important;
      }

      /* 4. Pure Primary Thread Process Folding + Side-of-Bubble Quick Rail (beats #root specificity!) */
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-trigger"],
      html[data-neot-primary-view="1"] body #root [data-turn-trigger],
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-process"]:not([data-neot-reveal="1"]),
      html[data-neot-primary-view="1"] body #root [data-step-process]:not([data-neot-reveal="1"]),
      html[data-neot-primary-view="1"] body #root [data-turn-process-member]:not([data-neot-reveal="1"]),
      html[data-neot-primary-view="1"] body #root [data-neot-interim="1"]:not([data-neot-reveal="1"]) {
        display: none !important;
      }
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) .neot-has-actions {
        display: flex !important;
        flex-direction: column !important;
        align-items: flex-start !important;
        gap: 0 !important;
        position: relative !important;
        max-width: 100% !important;
        width: 100% !important;
      }
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) .neot-has-actions > [class*="_body"] {
        width: 100% !important;
        max-width: 100% !important;
      }
      /* Clean Frameless Hover Action Bar (unified with Mobile's clean borderless aesthetic):
       *   - Optical left alignment (-6px offsets 28px button's 6px inner padding -> first icon aligns flush with text!)
       *   - Native 16px icon scale inside 28px hit targets, uniform vertical centerline, zero ugly focus box */
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) {
        margin-bottom: 12px;
      }
      .neot-side-actions {
        display: inline-flex;
        flex-direction: row;
        flex-wrap: nowrap;
        align-items: center;
        gap: 2px;
        width: max-content;
        max-width: calc(100vw - 48px);
        height: 28px;
        padding: 0;
        border-radius: 7px;
        background: transparent;
        border: none;
        box-shadow: none;
        position: absolute;
        top: calc(100% + 4px);
        left: -6px;
        opacity: 0;
        transform: translateY(-2px);
        pointer-events: none;
        transition: opacity 130ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 25;
        user-select: none;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif;
        font-variant-numeric: tabular-nums;
      }
      html[data-neo-theme="dark"] .neot-side-actions {
        background: transparent;
        border: none;
        box-shadow: none;
      }
      .neot-side-actions::before {
        content: "";
        position: absolute;
        top: -10px;
        left: 0;
        right: 0;
        height: 12px;
      }
      html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:hover .neot-side-actions,
      .neot-side-actions:hover,
      .neot-side-actions[data-picker-open="1"] {
        opacity: 1 !important;
        transform: translateY(0) !important;
        pointer-events: auto !important;
      }
      .neot-side-btn {
        width: 28px;
        height: 28px;
        flex: none;
        border-radius: 7px;
        border: none;
        outline: none !important;
        box-shadow: none !important;
        background: transparent;
        color: var(--neot-cp-muted, #78746C);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: background 120ms ease, color 120ms ease;
      }
      .neot-side-btn svg {
        width: 16px;
        height: 16px;
        display: block;
      }
      .neot-side-btn:hover {
        background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.11));
        color: var(--neot-cp-ink, inherit);
      }
      .neot-side-btn[data-tone="sub"] { color: #3E6652; }
      html[data-neo-theme="dark"] .neot-side-btn[data-tone="sub"] { color: #93C4AA; }
      .neot-side-btn[data-active="1"] { background: rgba(82, 117, 99, 0.14); color: #365947; }
      html[data-neo-theme="dark"] .neot-side-btn[data-active="1"] { color: #A2CEB6; }
      .neot-meta-sep {
        width: 1px;
        height: 12px;
        background: var(--neot-cp-hairline-strong, rgba(128, 128, 128, 0.24));
        margin: 0 6px;
        flex: none;
      }
      .neot-meta-usage {
        display: inline-flex;
        align-items: center;
        height: 28px;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        background: transparent;
        padding: 0 6px;
        border-radius: 7px;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 400;
        line-height: 1;
        color: var(--neot-cp-faint, rgba(22, 21, 20, 0.50));
        cursor: pointer;
        transition: background 120ms ease, color 120ms ease;
      }
      .neot-meta-usage:hover {
        background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.10));
        color: var(--neot-cp-ink, inherit);
      }
      .neot-meta-time {
        display: inline-flex;
        align-items: center;
        height: 28px;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 400;
        line-height: 1;
        color: var(--neot-cp-faint, rgba(22, 21, 20, 0.46));
        padding: 0 4px;
      }
      .neot-react-picker {
        position: absolute;
        bottom: calc(100% + 6px);
        left: 0;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 4px 6px;
        border-radius: 999px;
        background: var(--neot-cp-surface, #FFFFFF);
        border: 0.5px solid var(--neot-cp-hairline-strong, rgba(0, 0, 0, 0.12));
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.16);
        z-index: 60;
      }
      .neot-react-opt {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: none;
        background: transparent;
        font-size: 15px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      /* 6. Live In-Flight Reply Status Bar (ensures main thread NEVER looks frozen/silent while waiting) */
      @keyframes neotLivePulse {
        0%, 100% { transform: scale(0.92); opacity: 0.6; box-shadow: 0 0 0 0 rgba(94, 131, 111, 0.35); }
        50% { transform: scale(1.08); opacity: 1; box-shadow: 0 0 0 5px rgba(94, 131, 111, 0); }
      }
      .neot-live-reply-status {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        margin: 14px 0 8px;
        padding: 7px 12px 7px 11px;
        max-width: min(100%, 640px);
        border-radius: 999px;
        background: var(--neot-cp-panel, #F6F4F0);
        border: 0.5px solid var(--neot-cp-hairline-strong, rgba(22, 21, 20, 0.12));
        color: var(--neot-cp-ink, #161514);
        font-size: 13px;
        line-height: 1.35;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
        box-shadow: 0 2px 10px rgba(22, 21, 20, 0.035);
        user-select: none;
      }
      html[data-neo-theme="dark"] .neot-live-reply-status {
        background: var(--neot-cp-panel, #191816);
        border-color: var(--neot-cp-hairline-strong, rgba(243, 241, 236, 0.14));
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
      }
      .neot-live-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex: none;
        background: var(--neot-cp-sage, #5E836F);
        animation: neotLivePulse 1.6s ease-in-out infinite;
      }
      .neot-live-text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--neot-cp-ink, #161514);
        font-weight: 500;
      }
      .neot-live-timer {
        flex: none;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--neot-cp-muted, rgba(22, 21, 20, 0.54));
      }
      .neot-live-toggle {
        flex: none;
        border: none;
        outline: none;
        background: var(--neot-cp-sage-soft, rgba(78, 114, 95, 0.12));
        color: var(--neot-cp-sage-ink, #355243);
        font-size: 12px;
        font-weight: 500;
        padding: 3px 9px;
        border-radius: 999px;
        cursor: pointer;
        transition: background 140ms ease, opacity 140ms ease;
      }
      .neot-live-toggle:hover {
        filter: brightness(0.95);
      }
      html[data-neo-theme="dark"] .neot-live-toggle {
        color: var(--neot-cp-sage-ink, #9BC0AC);
      }
      .neot-react-opt:hover { background: rgba(128, 128, 128, 0.12); transform: scale(1.2); }
      .neot-reaction-bar {
        flex-basis: 100%;
        display: flex;
        align-items: center;
        gap: 5px;
        margin-top: 5px;
        padding-left: 6px;
      }
      .neot-reaction-pill {
        height: 22px;
        padding: 0 8px;
        border-radius: 999px;
        border: 0.5px solid var(--neot-cp-hairline-strong, rgba(0, 0, 0, 0.1));
        background: var(--neot-cp-surface, #FFFFFF);
        font-size: 12.5px;
        cursor: pointer;
      }

      /* 5. Resizable Right Neot Drawer */
      #neot-companion-drawer {
        max-width: min(680px, 92vw) !important;
      }
      html[data-neot-drawer-resizing="1"] #root,
      html[data-neot-drawer-resizing="1"] #neot-companion-drawer {
        transition: none !important;
        user-select: none !important;
      }
      .neot-web-drawer-resizer {
        position: absolute;
        top: 0;
        left: -4px;
        bottom: 0;
        width: 9px;
        cursor: col-resize;
        z-index: 40;
      }
      .neot-web-drawer-resizer::after {
        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        left: 4px;
        width: 1px;
        background: transparent;
        transition: background 140ms ease;
      }
      .neot-web-drawer-resizer:hover::after,
      html[data-neot-drawer-resizing="1"] .neot-web-drawer-resizer::after {
        background: rgba(128, 128, 128, 0.32);
      }

      /* 6. Quiet Apple-style HUD toast */
      #neot-web-hud {
        position: fixed;
        top: max(18px, calc(env(safe-area-inset-top, 0px) + 10px));
        left: 50%;
        transform: translateX(-50%) translateY(-6px);
        max-width: calc(100vw - 32px);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        opacity: 0;
        pointer-events: none;
        z-index: 99999;
        padding: 5px 13px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 500;
        color: var(--neot-cp-ink, #161514);
        background: var(--neot-cp-drawer-bg, rgba(255, 255, 255, 0.92));
        border: 0.5px solid var(--neot-cp-hairline-strong, rgba(0, 0, 0, 0.1));
        backdrop-filter: blur(20px) saturate(180%);
        -webkit-backdrop-filter: blur(20px) saturate(180%);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
        transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      #neot-web-hud.visible {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      /* 7. Mobile & Touch Screen Adaptation (iPhone / Android / iPad Portrait)
       *    - Clean tap-to-reveal (BOTH new action rail & old turn footer stay hidden at rest — zero clutter!)
       *    - Pure normal-flow layout (zero sticky/absolute overlap or 穿模!) */
      @media (max-width: 768px), (hover: none) and (pointer: coarse) {
        html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading]) {
          height: calc(56px + env(safe-area-inset-top, 0px)) !important;
          min-height: calc(56px + env(safe-area-inset-top, 0px)) !important;
          padding-top: max(6px, env(safe-area-inset-top, 0px)) !important;
          padding-left: 12px !important;
          padding-right: 12px !important;
          align-items: flex-start !important;
          box-sizing: border-box !important;
        }
        html[data-neot-primary-view="1"] body #root [data-conversation-header-leading] {
          height: 40px !important;
          display: inline-flex !important;
          align-items: center !important;
        }
        html[data-neot-primary-view="1"] body #root header:has([data-conversation-header-leading])::before {
          height: calc(68px + env(safe-area-inset-top, 0px)) !important;
        }
        html[data-neot-primary-view="1"] body #root #neot-companion-trigger {
          top: max(6px, env(safe-area-inset-top, 0px)) !important;
          width: 40px !important;
          height: 40px !important;
        }
        #neot-companion-trigger .neot-web-living-wrap {
          width: 36px !important;
          height: 36px !important;
        }
        /* Hide top-center emblem whenever mobile left sidebar drawer is open (zero z-index 穿模!) */
        html[data-neot-primary-view="1"] body #root [data-sidebar-drawer]:not([data-sidebar-collapsed]) #neot-companion-trigger {
          opacity: 0 !important;
          pointer-events: none !important;
        }
        html[data-neot-primary-view="1"] body #root [data-conversation-scroll] > [data-slot="conversation.session"] {
          padding-top: calc(54px + env(safe-area-inset-top, 0px)) !important;
        }
        /* Full-width comfortable mobile reading column */
        html[data-neot-primary-view="1"] body #root [class*="_body"]:has([data-conversation-scroll]) {
          --dsh-chat-content-width: calc(100% - 14px) !important;
          --dsh-composer-card-max-width: calc(100% - 14px) !important;
        }
        html[data-neot-primary-view="1"] body #root [data-turn-process],
        html[data-neot-primary-view="1"] body #root [data-step-process],
        html[data-neot-primary-view="1"] body #root [data-turn-process-member],
        html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-tail"],
        html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="turn-tail"] > * {
          max-width: 100% !important;
        }
        html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) .neot-has-actions {
          display: flex !important;
          flex-direction: column !important;
          align-items: flex-start !important;
          flex-wrap: nowrap !important;
          max-width: 100% !important;
          width: 100% !important;
          gap: 0 !important;
        }
        html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member]) .neot-has-actions > [class*="_body"] {
          max-width: 100% !important;
          width: 100% !important;
          flex: none !important;
        }
        html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_userStack"] {
          max-width: 88% !important;
        }
        html[data-neot-primary-view="1"] body #root [class*="_userRow"] [class*="_bubble"] {
          max-width: 100% !important;
          width: fit-content !important;
        }
        /* On mobile: unified bar stays 100% hidden at rest (0px height) & opens cleanly in-flow when tapping the bubble! */
        html[data-neot-primary-view="1"] body #root .neot-side-actions {
          display: none !important;
          position: static !important;
          bottom: auto !important;
          top: auto !important;
          left: auto !important;
          width: auto !important;
          height: auto !important;
          flex-wrap: wrap !important;
          border-radius: 12px !important;
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          transform: none !important;
          opacity: 1 !important;
          pointer-events: auto !important;
          margin: 8px 0 2px -7px !important;
          padding: 0 !important;
          gap: 3px !important;
        }
        html[data-neot-primary-view="1"] body #root .neot-side-actions::before {
          display: none !important;
        }
        html[data-neot-primary-view="1"] body #root [data-chat-flow-kind="assistant-step"][data-neot-mobile-open="1"] .neot-side-actions {
          display: flex !important;
        }
        .neot-side-btn {
          width: 32px !important;
          height: 32px !important;
          background: transparent !important;
        }
        .neot-side-btn svg {
          width: 17px !important;
          height: 17px !important;
        }
        /* In-flow emoji picker on mobile -> NEVER overlaps/clips (穿模) adjacent bubbles! */
        .neot-react-picker {
          position: static !important;
          top: auto !important;
          bottom: auto !important;
          left: auto !important;
          right: auto !important;
          transform: none !important;
          margin-top: 2px !important;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08) !important;
        }
        /* Keep persistent #neot-web-drawer-mascot outside drawer innerHTML on mobile too so switching 活动/文件/记忆 NEVER resets animation! */
        #neot-web-drawer-mascot {
          right: calc(min(88vw, 372px) / 2 - 26px);
        }
        #neot-companion-drawer {
          width: min(88vw, 372px) !important;
          max-width: 88vw !important;
        }
        .neot-web-drawer-resizer {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(st);
    new MutationObserver(pinWebStyleLast).observe(document.head, { childList: true });
  }

  let hudTimer = 0;
  const showWebHud = (text) => {
    let el = document.getElementById("neot-web-hud");
    if (!el) {
      el = document.createElement("div");
      el.id = "neot-web-hud";
      document.body?.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("visible");
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => el.classList.remove("visible"), 1300);
  };

  // 0. Strict Zero-Hero Guard ("非必要不显示"):
  //    - Never show blank "Admin，接下来做什么？" hero on refresh, reconnect, or server restart!
  //    - ONLY allow Hero when the user explicitly clicks a New Session button;
  //      otherwise continuously auto-resume Primary Thread until active conversation mounts!
  (() => {
    const boot = window.__NEOT_PRIMARY_BOOT__;
    const pid = boot?.primarySessionId || "";
    let lastOpenTryAt = 0;

    // Only allow Hero when the user explicitly requests creating a new side session
    document.addEventListener("click", (e) => {
      const target = e.target?.closest?.(
        '#neot-side-chat-new-btn, [class*="_newSession"], button[aria-label*="新会话"], button[aria-label*="新对话"], button[aria-label*="New session"], button[aria-label*="New chat"]'
      );
      if (target) {
        document.documentElement.setAttribute("data-neot-allow-hero", "1");
        document.documentElement.removeAttribute("data-neot-booting");
        return;
      }
      const backHome = e.target?.closest?.('#neot-sidebar-primary-btn, [class*="_logoRow"] button[class*="_brand"], [data-row-key^="session:"]');
      if (backHome) {
        document.documentElement.removeAttribute("data-neot-allow-hero");
      }
    }, true);

    const checkHeroAndResume = () => {
      const activePhase = document.querySelector('[data-phase="active"]');
      const hasChat = Boolean(
        document.querySelector('[data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="user-message"], [data-conversation-content] [class*="_bubble"]')
      );
      if (activePhase || hasChat) {
        document.documentElement.removeAttribute("data-neot-booting");
        if (hasChat) document.documentElement.removeAttribute("data-neot-allow-hero");
        return;
      }
      if (document.documentElement.getAttribute("data-neot-allow-hero") === "1") return;
      if (!pid) return;

      const hero = document.querySelector('[data-phase="hero"], [data-phase="settling"], [class*="_hero"]');
      if (!hero) return;

      const now = performance.now();
      if (now - lastOpenTryAt < 350) return;
      lastOpenTryAt = now;

      try { localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: pid })); } catch {}
      if (typeof window.__runeOpenSession === "function") {
        window.__runeOpenSession(pid);
      } else {
        const nativeRow = document.querySelector(`[data-row-key="session:${CSS.escape(pid)}"]`);
        if (nativeRow) nativeRow.click();
      }
    };

    const bootObs = new MutationObserver(checkHeroAndResume);
    const root = document.getElementById("root") || document.body;
    if (root) {
      bootObs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-phase", "data-conversation-session"] });
    }
    const retryIv = setInterval(() => {
      checkHeroAndResume();
    }, 380);
    setTimeout(() => clearInterval(retryIv), 25000);
    setTimeout(checkHeroAndResume, 80);
    setTimeout(checkHeroAndResume, 300);
  })();

  // 1. Living Neot Band Emblem (Top-Center Agent Activity Trigger + Persistent Drawer Emblem)
  const WEB_EMBLEM_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"101 13 264 264\" width=\"100%\" height=\"100%\" style=\"display:block;overflow:visible\"><g class=\"moving\"><g transform=\"rotate(0 233 145)\"><animateTransform attributeName=\"transform\" type=\"rotate\" dur=\"6s\" repeatCount=\"indefinite\" values=\"0 233 145;0 233 145;0.001 233 145;0.002 233 145;0.006 233 145;0.011 233 145;0.018 233 145;0.029 233 145;0.043 233 145;0.061 233 145;0.083 233 145;0.109 233 145;0.14 233 145;0.177 233 145;0.218 233 145;0.264 233 145;0.317 233 145;0.374 233 145;0.437 233 145;0.506 233 145;0.579 233 145;0.658 233 145;0.742 233 145;0.831 233 145;0.923 233 145;1.02 233 145;1.121 233 145;1.224 233 145;1.33 233 145;1.439 233 145;1.548 233 145;1.659 233 145;1.77 233 145;1.881 233 145;1.99 233 145;2.098 233 145;2.204 233 145;2.306 233 145;2.405 233 145;2.499 233 145;2.588 233 145;2.671 233 145;2.748 233 145;2.818 233 145;2.879 233 145;2.933 233 145;2.978 233 145;3.014 233 145;3.039 233 145;3.055 233 145;3.061 233 145;3.055 233 145;3.039 233 145;3.011 233 145;2.972 233 145;2.922 233 145;2.861 233 145;2.788 233 145;2.705 233 145;2.61 233 145;2.505 233 145;2.39 233 145;2.264 233 145;2.13 233 145;1.986 233 145;1.834 233 145;1.674 233 145;1.507 233 145;1.333 233 145;1.153 233 145;0.969 233 145;0.78 233 145;0.588 233 145;0.394 233 145;0.197 233 145;0 233 145;-0.197 233 145;-0.394 233 145;-0.588 233 145;-0.78 233 145;-0.969 233 145;-1.153 233 145;-1.333 233 145;-1.507 233 145;-1.674 233 145;-1.834 233 145;-1.986 233 145;-2.13 233 145;-2.264 233 145;-2.39 233 145;-2.505 233 145;-2.61 233 145;-2.705 233 145;-2.788 233 145;-2.861 233 145;-2.922 233 145;-2.972 233 145;-3.011 233 145;-3.039 233 145;-3.055 233 145;-3.061 233 145;-3.055 233 145;-3.039 233 145;-3.014 233 145;-2.978 233 145;-2.933 233 145;-2.879 233 145;-2.818 233 145;-2.748 233 145;-2.671 233 145;-2.588 233 145;-2.499 233 145;-2.405 233 145;-2.306 233 145;-2.204 233 145;-2.098 233 145;-1.99 233 145;-1.881 233 145;-1.77 233 145;-1.659 233 145;-1.548 233 145;-1.439 233 145;-1.33 233 145;-1.224 233 145;-1.121 233 145;-1.02 233 145;-0.923 233 145;-0.831 233 145;-0.742 233 145;-0.658 233 145;-0.579 233 145;-0.506 233 145;-0.437 233 145;-0.374 233 145;-0.317 233 145;-0.264 233 145;-0.218 233 145;-0.177 233 145;-0.14 233 145;-0.109 233 145;-0.083 233 145;-0.061 233 145;-0.043 233 145;-0.029 233 145;-0.018 233 145;-0.011 233 145;-0.006 233 145;-0.002 233 145;-0.001 233 145;0 233 145;0 233 145\"/><path transform=\"rotate(-6 233 145)\" d=\"M125 143 C125 97.08 156 89.5 185 89.5 219 89.5 247 113.5 281 113.5 314 113.5 342 97.08 342 144 342 195.93 313 200.5 281 200.5 247 200.5 219 176.5 185 176.5 153 176.5 125 193.93 125 143Z\" fill=\"var(--neot-emblem-band, #7fa893)\" style=\"transition:fill 320ms ease\"><animate attributeName=\"d\" dur=\"6s\" repeatCount=\"indefinite\" values=\"M125 143 C125 97.08 156 89.5 185 89.5 219 89.5 247 113.5 281 113.5 314 113.5 342 97.08 342 144 342 195.93 313 200.5 281 200.5 247 200.5 219 176.5 185 176.5 153 176.5 125 193.93 125 143Z;M125.15 142.93 C125.15 96.95 156.09 89.14 185.17 89.14 219.07 89.14 246.95 113.02 280.86 113.09 313.85 113.16 341.83 97.13 341.83 144.12 341.83 196 312.86 200.86 280.83 200.86 246.93 200.86 219.05 176.98 185.14 176.91 153.14 176.84 125.15 193.86 125.15 142.93Z;M125.6 142.73 C125.6 96.61 156.33 88.09 185.67 88.09 219.27 88.09 246.8 111.62 280.46 111.89 313.4 112.16 341.33 97.28 341.33 144.47 341.33 196.2 312.46 201.91 280.33 201.91 246.73 201.91 219.2 178.38 185.54 178.11 153.54 177.84 125.6 193.66 125.6 142.73Z;M126.32 142.41 C126.32 96.05 156.73 86.42 186.46 86.42 219.59 86.42 246.56 109.4 279.83 109.99 312.68 110.57 340.54 97.52 340.54 145.03 340.54 196.52 311.83 203.58 279.54 203.58 246.41 203.58 219.44 180.6 186.17 180.01 154.17 179.43 126.32 193.34 126.32 142.41Z;M127.25 142 C127.25 95.33 157.25 84.25 187.5 84.25 220 84.25 246.25 106.5 279 107.5 311.75 108.5 339.5 97.83 339.5 145.75 339.5 196.93 311 205.75 278.5 205.75 246 205.75 219.75 183.5 187 182.5 155 181.5 127.25 192.93 127.25 142Z;M128.34 141.52 C128.34 94.48 157.85 81.72 188.71 81.72 220.48 81.72 245.89 103.12 278.04 104.61 310.66 106.09 338.29 98.19 338.29 146.59 338.29 197.41 310.04 208.28 277.29 208.28 245.52 208.28 220.11 186.88 187.96 185.39 155.96 183.91 128.34 192.45 128.34 141.52Z;M129.5 141 C129.5 93.58 158.5 79 190 79 221 79 245.5 99.5 277 101.5 309.5 103.5 337 98.58 337 147.5 337 197.93 309 211 276 211 245 211 220.5 190.5 189 188.5 157 186.5 129.5 191.93 129.5 141Z;M130.66 140.48 C130.66 92.67 159.15 76.28 191.29 76.28 221.52 76.28 245.11 95.88 275.96 98.39 308.34 100.91 335.71 98.97 335.71 148.41 335.71 198.45 307.96 213.72 274.71 213.72 244.48 213.72 220.89 194.12 190.04 191.61 158.04 189.09 130.66 191.41 130.66 140.48Z;M131.75 140 C131.75 91.83 159.75 73.75 192.5 73.75 222 73.75 244.75 92.5 275 95.5 307.25 98.5 334.5 99.33 334.5 149.25 334.5 198.93 307 216.25 273.5 216.25 244 216.25 221.25 197.5 191 194.5 159 191.5 131.75 190.93 131.75 140Z;M132.68 139.59 C132.68 91.11 160.27 71.58 193.54 71.58 222.41 71.58 244.44 89.6 274.17 93.01 306.32 96.43 333.46 99.64 333.46 149.97 333.46 199.34 306.17 218.42 272.46 218.42 243.59 218.42 221.56 200.4 191.83 196.99 159.83 193.57 132.68 190.52 132.68 139.59Z;M133.4 139.27 C133.4 90.55 160.67 69.91 194.33 69.91 222.73 69.91 244.2 87.38 273.54 91.11 305.6 94.84 332.67 99.88 332.67 150.53 332.67 199.66 305.54 220.09 271.67 220.09 243.27 220.09 221.8 202.62 192.46 198.89 160.46 195.16 133.4 190.2 133.4 139.27Z;M133.85 139.07 C133.85 90.2 160.91 68.86 194.83 68.86 222.93 68.86 244.05 85.98 273.14 89.91 305.15 93.84 332.17 100.03 332.17 150.88 332.17 199.86 305.14 221.14 271.17 221.14 243.07 221.14 221.95 204.02 192.86 200.09 160.86 196.16 133.85 190 133.85 139.07Z;M134 139 C134 90.08 161 68.5 195 68.5 223 68.5 244 85.5 273 89.5 305 93.5 332 100.08 332 151 332 199.93 305 221.5 271 221.5 243 221.5 222 204.5 193 200.5 161 196.5 134 189.93 134 139Z;M133.85 139.07 C133.85 90.2 160.91 68.86 194.83 68.86 222.93 68.86 244.05 85.98 273.14 89.91 305.15 93.84 332.17 100.03 332.17 150.88 332.17 199.86 305.14 221.14 271.17 221.14 243.07 221.14 221.95 204.02 192.86 200.09 160.86 196.16 133.85 190 133.85 139.07Z;M133.4 139.27 C133.4 90.55 160.67 69.91 194.33 69.91 222.73 69.91 244.2 87.38 273.54 91.11 305.6 94.84 332.67 99.88 332.67 150.53 332.67 199.66 305.54 220.09 271.67 220.09 243.27 220.09 221.8 202.62 192.46 198.89 160.46 195.16 133.4 190.2 133.4 139.27Z;M132.68 139.59 C132.68 91.11 160.27 71.58 193.54 71.58 222.41 71.58 244.44 89.6 274.17 93.01 306.32 96.43 333.46 99.64 333.46 149.97 333.46 199.34 306.17 218.42 272.46 218.42 243.59 218.42 221.56 200.4 191.83 196.99 159.83 193.57 132.68 190.52 132.68 139.59Z;M131.75 140 C131.75 91.83 159.75 73.75 192.5 73.75 222 73.75 244.75 92.5 275 95.5 307.25 98.5 334.5 99.33 334.5 149.25 334.5 198.93 307 216.25 273.5 216.25 244 216.25 221.25 197.5 191 194.5 159 191.5 131.75 190.93 131.75 140Z;M130.66 140.48 C130.66 92.67 159.15 76.28 191.29 76.28 221.52 76.28 245.11 95.88 275.96 98.39 308.34 100.91 335.71 98.97 335.71 148.41 335.71 198.45 307.96 213.72 274.71 213.72 244.48 213.72 220.89 194.12 190.04 191.61 158.04 189.09 130.66 191.41 130.66 140.48Z;M129.5 141 C129.5 93.58 158.5 79 190 79 221 79 245.5 99.5 277 101.5 309.5 103.5 337 98.58 337 147.5 337 197.93 309 211 276 211 245 211 220.5 190.5 189 188.5 157 186.5 129.5 191.93 129.5 141Z;M128.34 141.52 C128.34 94.48 157.85 81.72 188.71 81.72 220.48 81.72 245.89 103.12 278.04 104.61 310.66 106.09 338.29 98.19 338.29 146.59 338.29 197.41 310.04 208.28 277.29 208.28 245.52 208.28 220.11 186.88 187.96 185.39 155.96 183.91 128.34 192.45 128.34 141.52Z;M127.25 142 C127.25 95.33 157.25 84.25 187.5 84.25 220 84.25 246.25 106.5 279 107.5 311.75 108.5 339.5 97.83 339.5 145.75 339.5 196.93 311 205.75 278.5 205.75 246 205.75 219.75 183.5 187 182.5 155 181.5 127.25 192.93 127.25 142Z;M126.32 142.41 C126.32 96.05 156.73 86.42 186.46 86.42 219.59 86.42 246.56 109.4 279.83 109.99 312.68 110.57 340.54 97.52 340.54 145.03 340.54 196.52 311.83 203.58 279.54 203.58 246.41 203.58 219.44 180.6 186.17 180.01 154.17 179.43 126.32 193.34 126.32 142.41Z;M125.6 142.73 C125.6 96.61 156.33 88.09 185.67 88.09 219.27 88.09 246.8 111.62 280.46 111.89 313.4 112.16 341.33 97.28 341.33 144.47 341.33 196.2 312.46 201.91 280.33 201.91 246.73 201.91 219.2 178.38 185.54 178.11 153.54 177.84 125.6 193.66 125.6 142.73Z;M125.15 142.93 C125.15 96.95 156.09 89.14 185.17 89.14 219.07 89.14 246.95 113.02 280.86 113.09 313.85 113.16 341.83 97.13 341.83 144.12 341.83 196 312.86 200.86 280.83 200.86 246.93 200.86 219.05 176.98 185.14 176.91 153.14 176.84 125.15 193.86 125.15 142.93Z;M125 143 C125 97.08 156 89.5 185 89.5 219 89.5 247 113.5 281 113.5 314 113.5 342 97.08 342 144 342 195.93 313 200.5 281 200.5 247 200.5 219 176.5 185 176.5 153 176.5 125 193.93 125 143Z\"/></path><g fill=\"currentColor\" transform=\"rotate(-34 233 145)\"><path d=\"M272 50 C289 43 294 68 278 70 C250 74 218 93 230 135 C252 189 244 219 187 241 C170 247 163 222 181 218 C227 213 246 183 226.5 136 C214 95 240 66 272 50Z\"/><g transform=\"translate(184.6 107) rotate(38)\"><g transform=\"scale(1 1)\"><animateTransform attributeName=\"transform\" type=\"scale\" dur=\"6s\" repeatCount=\"indefinite\" values=\"1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1\"/><g transform=\"rotate(-38) translate(-184.6 -107)\"><g class=\"neot-eye-gaze\"><ellipse cx=\"184.6\" cy=\"107\" rx=\"15.8\" ry=\"15\" transform=\"rotate(24 185 107)\"/></g></g></g></g><g transform=\"translate(281.4 182) rotate(38)\"><g transform=\"scale(1 1)\"><animateTransform attributeName=\"transform\" type=\"scale\" dur=\"6s\" repeatCount=\"indefinite\" values=\"1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 0.975;1 0.678;1 0.268;1 0.08;1 0.268;1 0.678;1 0.975;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1;1 1\"/><g transform=\"rotate(-38) translate(-281.4 -182)\"><g class=\"neot-eye-gaze\"><ellipse cx=\"281.4\" cy=\"182\" rx=\"15\" ry=\"16\"/></g></g></g></g></g></g></g></svg>";

  const syncDrawerMascotRect = () => {
    const dm = document.getElementById("neot-web-drawer-mascot");
    const placeholder = document.querySelector("#neot-companion-drawer .ncp-mascot");
    if (!dm || !placeholder) return;
    const r = placeholder.getBoundingClientRect();
    if (r.width >= 24 && r.height >= 24) {
      dm.style.top = `${Math.round(r.top)}px`;
      dm.style.left = `${Math.round(r.left)}px`;
      dm.style.right = "auto";
    }
  };

  // Exact native IconPanelLeftOutlineRegular SVG (same path, same 1.2 stroke weight as inside-sidebar toggle!)
  const SVG_SIDEBAR_CLEAN = `<svg class="neot-clean-sb-svg" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke-width="1.2" aria-hidden="true" style="display:block!important;opacity:1!important;visibility:visible!important;pointer-events:none!important;"><path d="M13.5 1.5H2.5C1.94772 1.5 1.5 1.94772 1.5 2.5V13.5C1.5 14.0523 1.94772 14.5 2.5 14.5H13.5C14.0523 14.5 14.5 14.0523 14.5 13.5V2.5C14.5 1.94772 14.0523 1.5 13.5 1.5Z" stroke="currentColor"/><path d="M5.5 1.5V14.5" stroke="currentColor"/></svg>`;

  // Hide Primary Thread row unconditionally inside the sidebar "会话" list (desktop + mobile drawer)
  const hidePrimaryInSessionList = () => {
    const pid = window.__NEOT_PRIMARY_BOOT__?.primarySessionId || "";
    if (!pid) return;
    const key = `session:${pid}`;
    document.querySelectorAll(`[data-row-key="${CSS.escape(key)}"]`).forEach((row) => {
      if (row.getAttribute("data-neot-hidden-primary-row") !== "1") {
        row.setAttribute("data-neot-hidden-primary-row", "1");
      }
      row.style.setProperty("display", "none", "important");
    });
  };

  // Clicking "Neot" brand wordmark returns straight to Primary Thread (NOT creating a new blank session!)
  document.addEventListener("click", (e) => {
    const brandBtn = e.target?.closest?.('[class*="_logoRow"] button[class*="_brand"]');
    if (!brandBtn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const primaryBtn = document.getElementById("neot-sidebar-primary-btn");
    if (primaryBtn) {
      primaryBtn.click();
      return;
    }
    const pid = window.__NEOT_PRIMARY_BOOT__?.primarySessionId || "";
    if (pid && typeof window.__runeOpenSession === "function") {
      try { localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: pid })); } catch {}
      window.__runeOpenSession(pid);
    }
  }, true);

  // Clean top-left sidebar opener on Desktop (preserve native IconPanelLeftOutlineRegular),
  // while Mobile hides the button visually and uses effortless swipe-right gesture instead!
  const cleanTopLeftOpener = () => {
    hidePrimaryInSessionList();
    const isMobile = window.innerWidth <= 900;
    document.querySelectorAll("button[data-sidebar-opener]").forEach((btn) => {
      btn.style.setProperty("background-image", "none", "important");
      btn.style.setProperty("--neot-logo", "none", "important");
      btn.style.setProperty("--neot-harness-emblem", "none", "important");
      if (isMobile) {
        btn.style.removeProperty("opacity");
        btn.style.removeProperty("width");
        btn.style.removeProperty("height");
        return;
      }
      btn.style.setProperty("color", "var(--dsw-alias-label-secondary, var(--neot-cp-muted, #6E6A63))", "important");
      btn.style.setProperty("opacity", "1", "important");
      btn.style.setProperty("align-items", "center", "important");
      btn.style.setProperty("justify-content", "center", "important");
      const nativeSvg = btn.querySelector("svg");
      if (nativeSvg) {
        nativeSvg.style.setProperty("display", "block", "important");
        nativeSvg.style.setProperty("opacity", "1", "important");
        nativeSvg.style.setProperty("visibility", "visible", "important");
      } else if (btn.getAttribute("data-neot-clean-opener") !== "1") {
        btn.setAttribute("data-neot-clean-opener", "1");
        btn.innerHTML = SVG_SIDEBAR_CLEAN;
      }
    });
    document.querySelectorAll('[class*="_logoRow"] [class*="_railMark"], [class*="_logoRow"] [class*="_brandMark"]').forEach((el) => {
      el.style.setProperty("display", "none", "important");
      el.style.setProperty("background", "none", "important");
    });
  };

  // Effortless Mobile Swipe Gestures:
  // - Swipe RIGHT anywhere from the left 85% of the screen -> opens left sidebar drawer (no scraping the bezel!)
  // - Swipe LEFT while left sidebar drawer is open -> closes left sidebar drawer
  // - Swipe RIGHT on right Neot companion drawer -> closes right companion drawer
  (() => {
    let swipe = null;
    let lastToggleAt = 0;

    const isHorizScrollable = (startEl) => {
      let el = startEl instanceof Element ? startEl : null;
      while (el && el !== document.body) {
        if (el.matches('pre, table, [data-composer-card], [role="menu"], [role="listbox"], input, textarea')) {
          return true;
        }
        const style = window.getComputedStyle(el);
        const ox = style.overflowX;
        if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth + 6) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const isLeftDrawerOpen = () => {
      const frame = document.querySelector("[data-sidebar-drawer]");
      return Boolean(frame && !frame.hasAttribute("data-sidebar-collapsed"));
    };

    const openLeftDrawer = () => {
      if (isLeftDrawerOpen()) return;
      const opener =
        document.querySelector("button[data-sidebar-opener]") ||
        document.querySelector("button.neo-sidebar-open");
      if (!opener) return;
      lastToggleAt = performance.now();
      try { navigator.vibrate?.(10); } catch {}
      opener.click();
    };

    const closeLeftDrawer = () => {
      if (!isLeftDrawerOpen()) return;
      const toggle = document.querySelector('[data-sidebar-drawer] [class*="_sidebarCol"] button[class*="_toggle"]');
      const opener =
        document.querySelector("button[data-sidebar-opener]") ||
        document.querySelector("button.neo-sidebar-open");
      const target = toggle || opener;
      if (!target) return;
      lastToggleAt = performance.now();
      try { navigator.vibrate?.(8); } catch {}
      target.click();
    };

    document.addEventListener("touchstart", (e) => {
      if (window.innerWidth > 900 || e.touches.length !== 1) { swipe = null; return; }
      const t = e.touches[0];
      const target = e.target;
      const rightOpen = document.documentElement.getAttribute("data-neot-companion-open") === "1";
      const leftOpen = isLeftDrawerOpen();
      const inRightDrawer = Boolean(target?.closest?.("#neot-companion-drawer"));

      if (rightOpen) {
        if (!inRightDrawer) { swipe = null; return; }
        swipe = { mode: "close-right", x0: t.clientX, y0: t.clientY, t0: performance.now(), locked: false };
        return;
      }
      if (leftOpen) {
        swipe = { mode: "close-left", x0: t.clientX, y0: t.clientY, t0: performance.now(), locked: false };
        return;
      }
      if (t.clientX > window.innerWidth * 0.85) { swipe = null; return; }
      if (isHorizScrollable(target)) { swipe = null; return; }
      const sel = window.getSelection?.();
      if (sel && !sel.isCollapsed) { swipe = null; return; }
      swipe = { mode: "open-left", x0: t.clientX, y0: t.clientY, t0: performance.now(), locked: false };
    }, { passive: true });

    document.addEventListener("touchmove", (e) => {
      if (!swipe || e.touches.length !== 1) { swipe = null; return; }
      const t = e.touches[0];
      const dx = t.clientX - swipe.x0;
      const dy = t.clientY - swipe.y0;
      if (!swipe.locked) {
        if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          swipe = null; // user is scrolling vertically
          return;
        }
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          swipe.locked = true;
        }
      }
      if (swipe && swipe.locked && performance.now() - lastToggleAt > 350) {
        if (swipe.mode === "open-left" && dx >= 52 && dx > Math.abs(dy) * 1.5) {
          swipe = null;
          openLeftDrawer();
        } else if (swipe.mode === "close-left" && dx <= -52 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swipe = null;
          closeLeftDrawer();
        } else if (swipe.mode === "close-right" && dx >= 52 && dx > Math.abs(dy) * 1.5) {
          swipe = null;
          lastToggleAt = performance.now();
          document.querySelector("#neot-companion-drawer .ncp-close")?.click();
        }
      }
    }, { passive: true });

    document.addEventListener("touchend", (e) => {
      if (!swipe) return;
      const s = swipe;
      swipe = null;
      if (performance.now() - lastToggleAt <= 350) return;
      const t = e.changedTouches?.[0];
      if (!t) return;
      const dx = t.clientX - s.x0;
      const dy = t.clientY - s.y0;
      const dt = Math.max(16, performance.now() - s.t0);
      const vx = Math.abs(dx) / dt;
      const isHoriz = Math.abs(dx) > Math.abs(dy) * 1.6;
      if (!isHoriz) return;
      if (s.mode === "open-left" && (dx >= 46 || (dx >= 28 && vx >= 0.36))) {
        openLeftDrawer();
      } else if (s.mode === "close-left" && (dx <= -46 || (dx <= -28 && vx >= 0.36))) {
        closeLeftDrawer();
      } else if (s.mode === "close-right" && (dx >= 46 || (dx >= 28 && vx >= 0.36))) {
        lastToggleAt = performance.now();
        document.querySelector("#neot-companion-drawer .ncp-close")?.click();
      }
    }, { passive: true });

    document.addEventListener("touchcancel", () => { swipe = null; }, { passive: true });
  })();

  // Mobile "+" button & toolbar row polish (100% iOS Safari / Android Chrome cache-proof!):
  // 1. Temporarily set contenteditable="false" during "+" / toolbar tap when keyboard is closed ->
  //    WebKit PHYSICALLY CANNOT summon the virtual keyboard even if a cached plugin bundle calls focusDraftEditor().
  // 2. Stop mousedown bubbling from bottom toolbar row so stray thumb taps next to "+" NEVER trigger onCardMouseDown -> focus!
  // 3. Tap "+" again while command menu is open -> cleanly CLOSE instead of dismiss-on-pointerdown + reopen-on-click!
  (() => {
    const isMobileTouch = () =>
      window.innerWidth <= 900 || window.matchMedia("(pointer: coarse)").matches;
    let wasOpenAtDownAt = 0;
    let lockedEl = null;
    let unlockTimer = 0;

    const unlockEditor = () => {
      clearTimeout(unlockTimer);
      unlockTimer = 0;
      if (lockedEl) {
        if (lockedEl.getAttribute("data-neot-ce-lock") === "1") {
          lockedEl.setAttribute("contenteditable", "true");
          lockedEl.removeAttribute("data-neot-ce-lock");
        }
        lockedEl.removeAttribute("inputmode");
        lockedEl = null;
      }
    };

    const lockEditorBriefly = () => {
      if (!isMobileTouch()) return;
      const ed = document.querySelector("[data-composer-input]");
      if (!ed || document.activeElement === ed) return;
      unlockEditor();
      lockedEl = ed;
      ed.setAttribute("data-neot-ce-lock", "1");
      ed.setAttribute("contenteditable", "false");
      ed.setAttribute("inputmode", "none");
      unlockTimer = setTimeout(unlockEditor, 240);
    };

    const onDown = (e) => {
      if (e.target?.closest?.("[data-composer-input]")) {
        unlockEditor();
        return;
      }
      const btn = e.target?.closest?.('[data-composer-card] button[class*="_add"]');
      if (btn) {
        lockEditorBriefly();
        const expanded = btn.getAttribute("aria-expanded") === "true"
          || Boolean(document.querySelector('[data-composer-overlay] [role="listbox"], [data-composer-overlay] [role="menu"]'));
        if (expanded) {
          wasOpenAtDownAt = performance.now();
        }
        return;
      }
      // Never lock editor when interacting with mic/send buttons!
      if (e.target?.closest?.('button[aria-label="开始录音"], button[aria-label="Start recording"], button[data-composer-action]')) {
        unlockEditor();
        return;
      }
      // Stray tap anywhere on the bottom toolbar row (near +/model) should NOT focus input on mobile
      if (isMobileTouch() && e.target?.closest?.('[data-composer-card] [class*="_row"]')) {
        lockEditorBriefly();
      }
    };

    document.addEventListener("touchstart", onDown, { capture: true, passive: true });
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("mousedown", (e) => {
      if (!isMobileTouch()) return;
      if (e.target?.closest?.('button[aria-label="开始录音"], button[aria-label="Start recording"], button[data-composer-action]')) return;
      if (e.target?.closest?.('[data-composer-card] [class*="_row"]')) {
        lockEditorBriefly();
      }
    }, true);

    document.addEventListener("click", (e) => {
      const btn = e.target?.closest?.('[data-composer-card] button[class*="_add"]');
      if (!btn) return;
      lockEditorBriefly();
      if (wasOpenAtDownAt && performance.now() - wasOpenAtDownAt < 650) {
        wasOpenAtDownAt = 0;
        const stillOpen = btn.getAttribute("aria-expanded") === "true"
          || Boolean(document.querySelector('[data-composer-overlay] [role="listbox"], [data-composer-overlay] [role="menu"]'));
        if (!stillOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }
    }, true);
  })();

  const ensureWebLivingEmblems = () => {
    cleanTopLeftOpener();
    const trig = document.getElementById("neot-companion-trigger");
    if (trig && !trig.querySelector(".neot-web-living-wrap")) {
      const oldDot = trig.querySelector(".neot-ct-dot");
      const hasDot = Boolean(oldDot);
      const isAttn = oldDot?.getAttribute("data-attention") === "1";
      trig.innerHTML = `<span class="neot-web-living-aura"${isAttn ? ' style="opacity:0.55"' : ""}></span><span class="neot-web-living-wrap">${WEB_EMBLEM_SVG}</span>${hasDot ? `<span class="neot-ct-dot" data-attention="${isAttn ? "1" : "0"}" style="position:absolute;right:2px;bottom:2px;width:9px;height:9px;border-radius:50%;background:${isAttn ? "#E2A018" : "#4E725F"};box-shadow:0 0 0 2px var(--neot-cp-bg,#fff);"></span>` : ""}`;
      trig.title = "点击打开 Agent 活动 / 文件 / 记忆";
    }
    if (document.body && !document.getElementById("neot-web-drawer-mascot")) {
      const dm = document.createElement("button");
      dm.id = "neot-web-drawer-mascot";
      dm.type = "button";
      dm.setAttribute("aria-label", "Neot");
      dm.innerHTML = `<span class="neot-web-living-aura"></span><span class="neot-web-living-wrap">${WEB_EMBLEM_SVG}</span>`;
      dm.addEventListener("click", () => {
        dm.classList.remove("neot-hop");
        void dm.offsetWidth;
        dm.classList.add("neot-hop");
      });
      document.body.appendChild(dm);
    }
    if (document.documentElement.getAttribute("data-neot-companion-open") === "1") {
      requestAnimationFrame(syncDrawerMascotRect);
    }
  };

  // Mobile tap-to-reveal for assistant bubble actions & turn footer (never interferes with composer!)
  (() => {
    const isTouchLayout = () =>
      window.matchMedia("(max-width: 768px)").matches ||
      window.matchMedia("(hover: none) and (pointer: coarse)").matches;

    const clearMobileOpen = () => {
      document.querySelectorAll('[data-neot-mobile-open="1"]').forEach((el) => {
        el.removeAttribute("data-neot-mobile-open");
      });
      document.querySelectorAll(".neot-react-picker").forEach((el) => {
        el.parentElement?.removeAttribute("data-picker-open");
        el.remove();
      });
    };

    document.addEventListener("click", (e) => {
      if (!isTouchLayout()) return;
      if (document.documentElement.getAttribute("data-neot-primary-view") !== "1") return;
      // Never touch taps inside composer, menus, popovers, or drawer!
      if (e.target?.closest?.('[data-composer-card], [data-composer-overlay], [role="menu"], [role="listbox"], #neot-companion-drawer')) return;
      if (e.target?.closest?.(".neot-side-actions, [data-turn-tail], .neot-react-picker, .neot-reaction-bar")) return;
      if (e.target?.closest?.("a, button, summary, input, textarea")) {
        clearMobileOpen();
        return;
      }
      const step = e.target?.closest?.('[data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member])');
      if (!step) {
        clearMobileOpen();
        return;
      }
      const wasOpen = step.getAttribute("data-neot-mobile-open") === "1";
      clearMobileOpen();
      if (!wasOpen) {
        step.setAttribute("data-neot-mobile-open", "1");
        const turn = step.getAttribute("data-chat-turn");
        if (turn) {
          const tail = document.querySelector(`[data-chat-turn="${CSS.escape(turn)}"][data-chat-flow-kind="turn-tail"]`);
          tail?.setAttribute("data-neot-mobile-open", "1");
        }
      }
    });
  })();

  let watchedTrig = null;
  const watchTriggerEl = () => {
    const trig = document.getElementById("neot-companion-trigger");
    if (trig && trig !== watchedTrig) {
      watchedTrig = trig;
      new MutationObserver(() => ensureWebLivingEmblems()).observe(trig, { childList: true });
    }
  };
  window.addEventListener("resize", () => requestAnimationFrame(syncDrawerMascotRect), { passive: true });
  new MutationObserver(() => {
    if (document.documentElement.getAttribute("data-neot-companion-open") === "1") {
      setTimeout(syncDrawerMascotRect, 270);
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-neot-companion-open"] });

  (() => {
    const st = { tx: 0, ty: 0, rot: 0, sc: 1, gx: 0, gy: 0, prox: 0, ttx: 0, tty: 0, trot: 0, tsc: 1, tgx: 0, tgy: 0, tprox: 0, raf: 0, active: false, cx: 0, cy: 0, at: 0, id: "" };
    const getTarget = () => document.documentElement.getAttribute("data-neot-companion-open") === "1"
      ? document.getElementById("neot-web-drawer-mascot")
      : document.getElementById("neot-companion-trigger");
    const tick = () => {
      st.raf = 0;
      const el = getTarget();
      if (!el) return;
      st.tx += (st.ttx - st.tx) * 0.18;
      st.ty += (st.tty - st.ty) * 0.18;
      st.rot += (st.trot - st.rot) * 0.18;
      st.sc += (st.tsc - st.sc) * 0.18;
      st.gx += (st.tgx - st.gx) * 0.24;
      st.gy += (st.tgy - st.gy) * 0.24;
      st.prox += (st.tprox - st.prox) * 0.16;
      el.style.setProperty("--neot-tx", `${st.tx.toFixed(2)}px`);
      el.style.setProperty("--neot-ty", `${st.ty.toFixed(2)}px`);
      el.style.setProperty("--neot-rot", `${st.rot.toFixed(2)}deg`);
      el.style.setProperty("--neot-scale", st.sc.toFixed(3));
      el.style.setProperty("--neot-prox", st.prox.toFixed(3));
      const tf = `translate(${st.gx.toFixed(2)}, ${st.gy.toFixed(2)})`;
      el.querySelectorAll(".neot-eye-gaze").forEach((g) => g.setAttribute("transform", tf));
      const settled = Math.abs(st.ttx - st.tx) < 0.04 && Math.abs(st.tty - st.ty) < 0.04 && Math.abs(st.tgx - st.gx) < 0.04;
      if (!settled) st.raf = requestAnimationFrame(tick);
      else if (st.tprox === 0) st.active = false;
    };
    const wake = () => { if (!st.raf) st.raf = requestAnimationFrame(tick); };
    document.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const open = document.documentElement.getAttribute("data-neot-companion-open") === "1";
      if (e.clientY > (open ? 240 : 165) && !st.active) return;
      const el = getTarget();
      if (!el) return;
      const now = performance.now();
      if (!st.at || st.id !== el.id || now - st.at > 600) {
        const r = el.getBoundingClientRect();
        st.cx = r.width ? r.left + r.width / 2 : 0;
        st.cy = r.height ? r.top + r.height / 2 : 0;
        st.id = el.id;
        st.at = now;
      }
      if (!st.cx) return;
      const dx = e.clientX - st.cx;
      const dy = e.clientY - st.cy;
      const dist = Math.hypot(dx, dy);
      const radius = open ? 160 : 120;
      if (dist < radius) {
        st.active = true;
        const p = 1 - dist / radius;
        const ease = p * p * (3 - 2 * p);
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        st.tprox = ease;
        st.ttx = nx * Math.min(7, dist * 0.09) * ease;
        st.tty = ny * Math.min(5, dist * 0.07) * ease;
        st.trot = Math.max(-8, Math.min(8, (dx / 120) * 6.5 * ease));
        st.tsc = dist < 54 ? 1.11 : 1 + ease * 0.07;
        const rad = (34 * Math.PI) / 180;
        st.tgx = (nx * Math.cos(rad) - ny * Math.sin(rad)) * Math.min(5.2, 1.8 + ease * 3.8);
        st.tgy = (nx * Math.sin(rad) + ny * Math.cos(rad)) * Math.min(5.2, 1.8 + ease * 3.8);
        wake();
      } else if (st.active) {
        st.tprox = st.ttx = st.tty = st.trot = st.tgx = st.tgy = 0;
        st.tsc = 1;
        wake();
      }
    }, { passive: true });
    document.addEventListener("click", (e) => {
      const btn = e.target?.closest?.("#neot-companion-trigger");
      if (!btn) return;
      btn.classList.remove("neot-hop");
      void btn.offsetWidth;
      btn.classList.add("neot-hop");
    }, true);
  })();

  // 2. Resizable Right Neot Drawer
  const DRAWER_W_KEY = "neot.web.drawerWidth.v1";
  const setDrawerW = (px, persist) => {
    const clamped = Math.max(280, Math.min(Math.min(680, Math.round(window.innerWidth * 0.55)), Math.round(px)));
    document.documentElement.style.setProperty("--neot-cp-width", `${clamped}px`);
    syncDrawerMascotRect();
    if (persist) {
      try { localStorage.setItem(DRAWER_W_KEY, String(clamped)); } catch {}
    }
  };
  try {
    const saved = Number(localStorage.getItem(DRAWER_W_KEY));
    if (Number.isFinite(saved) && saved >= 280) setDrawerW(saved, false);
  } catch {}

  const mountWebDrawerResizer = () => {
    const drawer = document.getElementById("neot-companion-drawer");
    if (!drawer || drawer.querySelector(":scope > .neot-web-drawer-resizer")) return;
    const h = document.createElement("div");
    h.className = "neot-web-drawer-resizer";
    h.title = "拖动调整宽度（双击恢复默认）";
    h.addEventListener("dblclick", (e) => {
      e.preventDefault();
      setDrawerW(356, true);
    });
    h.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      h.setPointerCapture?.(e.pointerId);
      document.documentElement.setAttribute("data-neot-drawer-resizing", "1");
      let px = e.clientX;
      let raf = 0;
      const flush = () => { raf = 0; setDrawerW(window.innerWidth - px, false); };
      const onMove = (ev) => { px = ev.clientX; if (!raf) raf = requestAnimationFrame(flush); };
      const onUp = () => {
        if (raf) cancelAnimationFrame(raf);
        setDrawerW(window.innerWidth - px, true);
        document.documentElement.removeAttribute("data-neot-drawer-resizing");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
    drawer.appendChild(h);
  };

  // 3. Composer Microphone Button: native click-to-record / click-to-stop (zero PTT interception)

  // 4. Unified Action Rail (Copy / Speak / Quote / Emoji / Process / Sub-session)
  const REACT_KEY = "neot.web.reactions.v1";
  const EMOJIS = ["👍", "❤️", "😂", "🤔", "🔥", "👀"];
  const SVG_COPY = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 7V5.5A2 2 0 0 0 11 3.5H5.5A2 2 0 0 0 3.5 5.5V11A2 2 0 0 0 5.5 13H7"/></svg>`;
  const SVG_CHECK = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>`;
  const SVG_SPEAK = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.2h2.8L10.8 5v10l-4-3.2H4a1 1 0 0 1-1-1V9.2a1 1 0 0 1 1-1Z"/><path d="M13.8 7.5a3.8 3.8 0 0 1 0 5"/><path d="M15.9 5.5a6.6 6.6 0 0 1 0 9"/></svg>`;
  const SVG_SMILE = `<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10.2A6.5 6.5 0 1 1 10 3.5"/><path d="M7.4 11.4a3.2 3.2 0 0 0 5.2 0"/><circle cx="7.7" cy="8.7" r="0.7" fill="currentColor" stroke="none"/><circle cx="12.3" cy="8.7" r="0.7" fill="currentColor" stroke="none"/><path d="M15 2.8v4.4M12.8 5h4.4"/></svg>`;
  const SVG_REPLY = `<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 11.5L4 8l3.5-3.5"/><path d="M4.5 8H13a3 3 0 0 1 3 3v3.5"/></svg>`;
  const SVG_PROC = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M4 10h8M4 14h10"/></svg>`;
  const SVG_SUB = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11L11 5M6.2 5H11v4.8"/></svg>`;

  let routedDossiers = [];
  let dossierRev = 0;
  const pullDossiers = async () => {
    try {
      const r = await fetch(apiBase(), { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      const next = (data?.dossiers || []).filter((d) => d && d.subSessionId);
      const sig = next.map((d) => `${d.id}:${d.subSessionId}`).join("|");
      const prev = routedDossiers.map((d) => `${d.id}:${d.subSessionId}`).join("|");
      if (sig !== prev) {
        routedDossiers = next;
        dossierRev++;
        scheduleEnhance();
      }
    } catch {}
  };
  setTimeout(() => void pullDossiers(), 900);
  setInterval(() => { if (document.visibilityState === "visible") void pullDossiers(); }, 15000);

  const loadReact = () => { try { return JSON.parse(localStorage.getItem(REACT_KEY) || "{}"); } catch { return {}; } };
  const saveReact = (m) => { try { localStorage.setItem(REACT_KEY, JSON.stringify(m)); } catch {} };

  const quoteReply = (text) => {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return;
    const snippet = clean.length > 360 ? `${clean.slice(0, 360)}…` : clean;
    if (typeof window.__runeInsertQuote === "function") {
      try {
        if (window.__runeInsertQuote(snippet)) {
          document.querySelector("[data-composer-input]")?.focus();
          showWebHud("已引用回复");
          return;
        }
      } catch {}
    }
    const ed = document.querySelector("[data-composer-input]");
    if (!ed) return;
    const prefix = `> ${clean.slice(0, 180)}${clean.length > 180 ? "…" : ""}\n\n`;
    ed.focus();
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(ed);
      range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.execCommand("insertText", false, prefix);
    } catch {}
    showWebHud("已引用回复");
  };

  const renderReactions = (rootEl, key) => {
    const map = loadReact();
    const list = Array.isArray(map[key]) ? map[key] : [];
    let bar = rootEl.querySelector(":scope > .neot-reaction-bar");
    if (!list.length) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "neot-reaction-bar";
      rootEl.appendChild(bar);
    }
    bar.innerHTML = "";
    list.forEach((em) => {
      const p = document.createElement("button");
      p.type = "button";
      p.className = "neot-reaction-pill";
      p.textContent = em;
      p.onclick = (e) => {
        e.stopPropagation();
        const cur = loadReact();
        cur[key] = (cur[key] || []).filter((x) => x !== em);
        if (!cur[key].length) delete cur[key];
        saveReact(cur);
        renderReactions(rootEl, key);
      };
      bar.appendChild(p);
    });
  };

  const getProcNodes = (turn) => {
    if (!turn) return [];
    const esc = CSS.escape(turn);
    return Array.from(document.querySelectorAll(
      `[data-chat-turn="${esc}"][data-chat-flow-kind="turn-process"],` +
      `[data-chat-turn="${esc}"][data-step-process],` +
      `[data-chat-turn="${esc}"][data-turn-process-member],` +
      `[data-chat-turn="${esc}"][data-neot-interim="1"]`
    ));
  };

  let liveRunStartedAt = 0;
  let liveRunTurnId = "";
  let liveRunRevealOpen = false;
  let liveTimerTick = 0;

  const isPrimaryTurnRunning = () => {
    if (document.documentElement.getAttribute("data-neot-streaming") === "1") return true;
    return Boolean(document.querySelector('[data-composer-card] button[data-composer-action="stop"]'));
  };

  const getLatestTurnId = () => {
    const content = document.querySelector("[data-conversation-content]");
    if (!content) return "";
    const turnEls = content.querySelectorAll("[data-chat-turn]");
    if (!turnEls.length) return "";
    return turnEls[turnEls.length - 1].getAttribute("data-chat-turn") || "";
  };

  const formatElapsedSec = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
  };

  const extractLiveProgressLabel = (turnId, hasVisibleStep) => {
    if (turnId) {
      const esc = CSS.escape(turnId);
      const procNodes = Array.from(document.querySelectorAll(
        `[data-chat-turn="${esc}"][data-chat-flow-kind="turn-process"],` +
        `[data-chat-turn="${esc}"][data-step-process],` +
        `[data-chat-turn="${esc}"][data-turn-process-member]`
      ));
      for (let i = procNodes.length - 1; i >= 0; i--) {
        const node = procNodes[i];
        const titleEl = node.querySelector('[class*="_title"], [class*="_header"], summary, [data-tool-name]');
        const raw = (titleEl?.textContent || node.textContent || "").replace(/\s+/g, " ").trim();
        if (raw && raw.length >= 2) {
          const clean = raw.replace(/^思考过程\s*/, "").trim();
          if (clean) {
            const clipped = clean.length > 34 ? `${clean.slice(0, 34)}…` : clean;
            return hasVisibleStep ? `继续处理 · ${clipped}` : `正在处理 · ${clipped}`;
          }
        }
      }
      const reasoning = document.querySelector(`[data-chat-turn="${esc}"][data-chat-group-part="reasoning"]`);
      if (reasoning) {
        return hasVisibleStep ? "正在进一步思考并整理完整答复…" : "收到，正在思考并整理回复…";
      }
    }
    return hasVisibleStep ? "正在继续处理，稍后给出完整结论…" : "收到，正在思考并准备回复…";
  };

  const syncLiveReplyStatus = () => {
    const content = document.querySelector("[data-conversation-content]");
    const existing = document.getElementById("neot-live-reply-status");
    const isPrimary = document.documentElement.getAttribute("data-neot-primary-view") === "1";
    const running = isPrimary && isPrimaryTurnRunning();

    if (!running || !content) {
      if (existing) existing.remove();
      if (liveTimerTick) {
        clearInterval(liveTimerTick);
        liveTimerTick = 0;
      }
      liveRunStartedAt = 0;
      liveRunTurnId = "";
      liveRunRevealOpen = false;
      return;
    }

    const turnId = getLatestTurnId();
    if (!liveRunStartedAt || (turnId && turnId !== liveRunTurnId)) {
      liveRunStartedAt = Date.now();
      liveRunTurnId = turnId;
      liveRunRevealOpen = false;
    }

    const hasVisibleStep = Boolean(
      turnId &&
      Array.from(document.querySelectorAll(
        `[data-chat-turn="${CSS.escape(turnId)}"][data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member])`
      )).some((el) => (el.textContent || "").trim().length > 0)
    );

    const procNodes = getProcNodes(turnId);
    if (liveRunRevealOpen) {
      procNodes.forEach((n) => n.setAttribute("data-neot-reveal", "1"));
    }

    let bar = existing;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "neot-live-reply-status";
      bar.className = "neot-live-reply-status";
      bar.setAttribute("role", "status");
      bar.setAttribute("aria-live", "polite");
      bar.innerHTML =
        `<span class="neot-live-dot" aria-hidden="true"></span>` +
        `<span class="neot-live-text"></span>` +
        `<span class="neot-live-timer"></span>` +
        `<button type="button" class="neot-live-toggle"></button>`;
      const toggleBtn = bar.querySelector(".neot-live-toggle");
      toggleBtn.onclick = (e) => {
        e.stopPropagation();
        liveRunRevealOpen = !liveRunRevealOpen;
        const nodes = getProcNodes(liveRunTurnId || getLatestTurnId());
        nodes.forEach((n) => liveRunRevealOpen ? n.setAttribute("data-neot-reveal", "1") : n.removeAttribute("data-neot-reveal"));
        toggleBtn.textContent = liveRunRevealOpen ? "收起过程" : "查看过程";
      };
    }

    const textEl = bar.querySelector(".neot-live-text");
    const timerEl = bar.querySelector(".neot-live-timer");
    const toggleBtn = bar.querySelector(".neot-live-toggle");
    const nextLabel = extractLiveProgressLabel(turnId, hasVisibleStep);
    if (textEl && textEl.textContent !== nextLabel) textEl.textContent = nextLabel;
    const elapsedText = formatElapsedSec((Date.now() - liveRunStartedAt) / 1000);
    if (timerEl && timerEl.textContent !== elapsedText) timerEl.textContent = elapsedText;
    if (toggleBtn) {
      toggleBtn.style.display = procNodes.length > 0 ? "inline-flex" : "none";
      toggleBtn.textContent = liveRunRevealOpen ? "收起过程" : "查看过程";
    }

    if (bar.parentElement !== content || content.lastElementChild !== bar) {
      const scroller = document.querySelector("[data-conversation-scroll]");
      const nearBottom = scroller
        ? (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight) < 220
        : false;
      content.appendChild(bar);
      if (scroller && nearBottom) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    }

    if (!liveTimerTick) {
      liveTimerTick = setInterval(() => {
        if (!isPrimaryTurnRunning()) {
          syncLiveReplyStatus();
          return;
        }
        const tEl = document.querySelector("#neot-live-reply-status .neot-live-timer");
        if (tEl && liveRunStartedAt) {
          tEl.textContent = formatElapsedSec((Date.now() - liveRunStartedAt) / 1000);
        }
      }, 1000);
    }
  };

  const enhanceWebBubbles = () => {
    pinWebStyleLast();
    ensureWebLivingEmblems();
    watchTriggerEl();
    mountWebDrawerResizer();
    syncLiveReplyStatus();
    if (document.documentElement.getAttribute("data-neot-primary-view") !== "1") return;
    const runningNow = isPrimaryTurnRunning();
    const latestTurnId = getLatestTurnId();
    const allSteps = Array.from(document.querySelectorAll(
      '[data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"]):not([data-turn-process-member])'
    ));
    const byTurn = new Map();
    for (const step of allSteps) {
      const bodyEl = step.querySelector('[class*="_root"] > [class*="_body"]') || step.querySelector('[class*="_markdown_"]');
      if (!bodyEl || !bodyEl.querySelector("p, ul, ol, pre, blockquote, table, h1, h2, h3")) continue;
      const t = step.getAttribute("data-chat-turn") || "";
      if (!t) continue;
      const arr = byTurn.get(t) || [];
      arr.push(step);
      byTurn.set(t, arr);
    }
    for (const [turnId, arr] of byTurn.entries()) {
      const turnHasTail = Boolean(document.querySelector(`[data-chat-turn="${CSS.escape(turnId)}"][data-chat-flow-kind="turn-tail"]`));
      const turnInFlight = runningNow && turnId === latestTurnId && !turnHasTail;
      for (let i = 0; i < arr.length; i++) {
        // Keep intermediate acknowledgements & progress replies visible while the turn is still running!
        if (!turnInFlight && i < arr.length - 1) arr[i].setAttribute("data-neot-interim", "1");
        else arr[i].removeAttribute("data-neot-interim");
      }
    }
    const revStr = String(dossierRev);
    for (const step of allSteps) {
      if (step.getAttribute("data-neot-interim") === "1") continue;
      const rootEl = step.querySelector('[class*="_root"]');
      const bodyEl = rootEl?.querySelector(':scope > [class*="_body"]');
      if (!rootEl || !bodyEl) continue;
      const existing = rootEl.querySelector(":scope > .neot-side-actions");
      const turn = step.getAttribute("data-chat-turn") || "";
      const syncUnifiedMeta = (barEl) => {
        if (!turn) return;
        const tailEl = document.querySelector(`[data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail]`);
        if (!tailEl) return;
        const usageTrigger = tailEl.querySelector('button[aria-haspopup="dialog"]');
        const rawUsage = (usageTrigger?.textContent || "").replace(/^用量\s*/, "").trim();
        const rawTime = (tailEl.querySelector('[class*="_timeEnd"], [class*="_timeStart"]')?.textContent || "").trim();
        if (!rawUsage && !rawTime) return;
        let sep = barEl.querySelector(".neot-meta-sep");
        if (!sep) {
          sep = document.createElement("span");
          sep.className = "neot-meta-sep";
          barEl.appendChild(sep);
        }
        if (rawUsage) {
          let uBtn = barEl.querySelector(".neot-meta-usage");
          if (!uBtn) {
            uBtn = document.createElement("button");
            uBtn.type = "button";
            uBtn.className = "neot-meta-usage";
            uBtn.title = "查看 Token 用量详情";
            uBtn.onclick = (ev) => {
              ev.stopPropagation();
              const liveTrigger = document.querySelector(`[data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail] button[aria-haspopup="dialog"]`);
              liveTrigger?.click();
            };
            barEl.appendChild(uBtn);
          }
          if (uBtn.textContent !== rawUsage) uBtn.textContent = rawUsage;
        }
        if (rawTime) {
          let tEl = barEl.querySelector(".neot-meta-time");
          if (!tEl) {
            tEl = document.createElement("span");
            tEl.className = "neot-meta-time";
            barEl.appendChild(tEl);
          }
          if (tEl.textContent !== rawTime) tEl.textContent = rawTime;
        }
      };
      if (existing) syncUnifiedMeta(existing);
      if (existing && step.dataset.neotWebRev === revStr) continue;
      if (!bodyEl.querySelector("p, ul, ol, pre, blockquote, table, h1, h2, h3")) continue;
      const txt = bodyEl.textContent || "";
      const linked = routedDossiers.find((d) => txt.includes(d.subSessionId) || txt.includes(d.id)) || null;
      step.dataset.neotWebRev = revStr;

      const makeSub = (d) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "neot-side-btn";
        b.setAttribute("data-tone", "sub");
        b.title = `进入子会话 · ${d.title}`;
        b.innerHTML = SVG_SUB;
        b.onclick = (e) => {
          e.stopPropagation();
          try { localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: d.subSessionId })); } catch {}
          if (typeof window.__runeOpenSession === "function") window.__runeOpenSession(d.subSessionId);
          else location.reload();
        };
        return b;
      };

      if (existing) {
        if (linked && !existing.querySelector('[data-tone="sub"]')) existing.prepend(makeSub(linked));
        continue;
      }

      const key = step.getAttribute("data-chat-node-key") || step.getAttribute("data-chat-flow-key") || txt.trim().slice(0, 48);
      const actions = document.createElement("div");
      actions.className = "neot-side-actions";
      rootEl.classList.add("neot-has-actions");

      if (linked) actions.appendChild(makeSub(linked));
      if (getProcNodes(turn).length > 0) {
        const pb = document.createElement("button");
        pb.type = "button";
        pb.className = "neot-side-btn";
        pb.title = "查看本轮执行过程";
        pb.innerHTML = SVG_PROC;
        pb.onclick = (e) => {
          e.stopPropagation();
          const show = pb.getAttribute("data-active") !== "1";
          pb.setAttribute("data-active", show ? "1" : "0");
          getProcNodes(turn).forEach((n) => show ? n.setAttribute("data-neot-reveal", "1") : n.removeAttribute("data-neot-reveal"));
        };
        actions.appendChild(pb);
      }

      const rb = document.createElement("button");
      rb.type = "button";
      rb.className = "neot-side-btn";
      rb.title = "添加回应";
      rb.innerHTML = SVG_SMILE;
      rb.onclick = (e) => {
        e.stopPropagation();
        const old = actions.querySelector(".neot-react-picker");
        if (old) { old.remove(); actions.removeAttribute("data-picker-open"); return; }
        document.querySelectorAll(".neot-react-picker").forEach((x) => { x.parentElement?.removeAttribute("data-picker-open"); x.remove(); });
        const picker = document.createElement("div");
        picker.className = "neot-react-picker";
        EMOJIS.forEach((em) => {
          const o = document.createElement("button");
          o.type = "button";
          o.className = "neot-react-opt";
          o.textContent = em;
          o.onclick = (ev) => {
            ev.stopPropagation();
            const cur = loadReact();
            const arr = Array.isArray(cur[key]) ? cur[key] : [];
            cur[key] = arr.includes(em) ? arr.filter((x) => x !== em) : [...arr, em];
            if (!cur[key].length) delete cur[key];
            saveReact(cur);
            renderReactions(rootEl, key);
            picker.remove();
            actions.removeAttribute("data-picker-open");
          };
          picker.appendChild(o);
        });
        actions.setAttribute("data-picker-open", "1");
        actions.appendChild(picker);
        const close = (ev) => {
          if (!actions.contains(ev.target)) {
            picker.remove();
            actions.removeAttribute("data-picker-open");
            document.removeEventListener("pointerdown", close, true);
          }
        };
        document.addEventListener("pointerdown", close, true);
      };

      const cp = document.createElement("button");
      cp.type = "button";
      cp.className = "neot-side-btn";
      cp.title = "复制回复";
      cp.innerHTML = SVG_COPY;
      cp.onclick = (e) => {
        e.stopPropagation();
        const tailCopy = turn
          ? document.querySelector(`[data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail] button[aria-label="复制"], [data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail] button[aria-label="Copy"]`)
          : null;
        if (tailCopy) {
          tailCopy.click();
        } else {
          try { navigator.clipboard?.writeText(bodyEl.innerText || ""); } catch {}
        }
        cp.innerHTML = SVG_CHECK;
        cp.setAttribute("data-active", "1");
        showWebHud("已复制");
        setTimeout(() => { cp.innerHTML = SVG_COPY; cp.removeAttribute("data-active"); }, 1200);
      };

      const sp = document.createElement("button");
      sp.type = "button";
      sp.className = "neot-side-btn";
      sp.title = "朗读回复";
      sp.innerHTML = SVG_SPEAK;
      sp.onclick = (e) => {
        e.stopPropagation();
        const tailSpeak = turn
          ? document.querySelector(`[data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail] button[aria-label="朗读回复"], [data-chat-turn="${CSS.escape(turn)}"] [data-turn-tail] button[aria-label="停止朗读"]`)
          : null;
        if (tailSpeak) {
          tailSpeak.click();
          const active = tailSpeak.getAttribute("data-active") === "1";
          sp.setAttribute("data-active", active ? "1" : "0");
        } else {
          showWebHud("该消息暂不支持朗读");
        }
      };

      const qb = document.createElement("button");
      qb.type = "button";
      qb.className = "neot-side-btn";
      qb.title = "引用回复";
      qb.innerHTML = SVG_REPLY;
      qb.onclick = (e) => { e.stopPropagation(); quoteReply(bodyEl.innerText); };

      actions.append(cp, sp, rb, qb);
      syncUnifiedMeta(actions);
      bodyEl.insertAdjacentElement("afterend", actions);
      renderReactions(rootEl, key);
    }
  };

  let enhanceTimer = 0;
  const scheduleEnhance = () => {
    if (enhanceTimer) return;
    enhanceTimer = setTimeout(() => { enhanceTimer = 0; enhanceWebBubbles(); }, 160);
  };
  new MutationObserver(scheduleEnhance).observe(document.body, { childList: true, subtree: true });
  setTimeout(enhanceWebBubbles, 500);
})();
