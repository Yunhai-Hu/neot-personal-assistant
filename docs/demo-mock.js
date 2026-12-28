/**
 * Neot 个人助理 — In-Browser Interactive Preview Shim
 * ----------------------------------------------------------------------------
 * Intercepts `/api/dossiers*` requests with realistic, 100% synthetic demo data
 * so visitors on GitHub Pages and Hugging Face Spaces can interact with the
 * real `client-focus.js` UI (Focus Mode, Companion Drawer, Working Dossiers,
 * EverOS Memory View, Schedules, File Preview, `#` Mentions, Theme Customizer,
 * Message Action Rail) with zero backend or API keys required.
 */
(() => {
  "use strict";

  const nowIso = (offsetMin = 0) => new Date(Date.now() - offsetMin * 60_000).toISOString();

  // ── Synthetic Demo State ────────────────────────────────────────────────────
  const state = {
    companion: {
      name: "Neot",
      colors: {
        band: "#7FA893",
        accent: "#527563",
        aura: "#7EA893",
        userBubble: "#4F695B",
      },
      persona: "克制、直接、能持续记住上下文的长期个人助理。",
      customInstructions: "回答简洁有条理，实质性任务自动沉淀到右侧活动看板。",
      autoResumeMainThread: true,
      primarySessionId: "demo-primary-thread",
      autoTrackTasks: true,
      injectTaskBoard: true,
      memoryEnabled: true,
      memoryBudgetChars: 2400,
      memoryMinScore: 1.5,
    },
    dossiers: [
      {
        id: "dos-release-checklist",
        title: "开源发布与合规核对",
        summary: "已核对 MIT / Apache-2.0 上游引用与隐私去敏，待确认 GitHub Pages 预览效果",
        notes: "DeepSeek Harness (MIT) 通过 peerDependencies + Cordis 插件接入；EverOS (Apache-2.0) 通过本地 HTTP API 联动。",
        status: "needs_attention",
        attentionReason: "待确认预览文案与默认主题色",
        lifecycle: "persistent",
        path: "/workspace/dossiers/open-source-release",
        subSessionId: "demo-sub-release",
        machineId: "local-host",
        createdAt: nowIso(185),
        updatedAt: nowIso(6),
      },
      {
        id: "dos-everos-memory",
        title: "EverOS 跨会话记忆调优",
        summary: "正在验证 keyword + episode 混合检索召回预算（2400 chars）",
        notes: "本地 EverOS 服务监听 127.0.0.1:8125，fail-open 降级验证通过。",
        status: "running",
        attentionReason: "",
        lifecycle: "persistent",
        path: "/workspace/dossiers/everos-tuning",
        subSessionId: "demo-sub-everos",
        machineId: "local-host",
        createdAt: nowIso(420),
        updatedAt: nowIso(18),
      },
      {
        id: "dos-weekend-trip",
        title: "周末徒步装备与路线备忘",
        summary: "已整理 12km 环线轨迹与轻量化装备清单，随时可继续补充",
        notes: "建议携带 1.5L 水、防风壳与头灯，出发前一天复查天气预报。",
        status: "active",
        attentionReason: "",
        lifecycle: "ephemeral",
        path: "/workspace/dossiers/weekend-hike",
        subSessionId: "",
        machineId: "local-host",
        createdAt: nowIso(1200),
        updatedAt: nowIso(95),
      },
      {
        id: "dos-css-audit",
        title: "移动端 Safari 输入栏视口适配",
        summary: "已完成 visualViewport 锁定与软键盘防抖验证，可随时清理",
        notes: "移除了 sticky 祖先元素的 will-change: transform，避免光标错位。",
        status: "completed",
        attentionReason: "",
        lifecycle: "ephemeral",
        path: "/workspace/dossiers/mobile-viewport",
        subSessionId: "",
        machineId: "local-host",
        createdAt: nowIso(2880),
        updatedAt: nowIso(360),
      },
    ],
    schedules: [
      {
        id: "sch-morning-brief",
        title: "每日 09:00 汇总进行中事项与日程",
        status: "active",
        cron: "0 9 * * *",
        scheduledAt: "每天 09:00",
        summary: "扫描需要关注的工作档案并生成简短晨间待办",
      },
      {
        id: "sch-memory-gc",
        title: "每周日清理过期临时档案",
        status: "active",
        cron: "0 21 * * 0",
        scheduledAt: "每周日 21:00",
        summary: "自动回收超过 TTL 的已完成 ephemeral 工作目录",
      },
    ],
    machines: [
      {
        machineId: "local-host",
        displayName: "Local Host",
        hostname: "neot-demo-host",
        platform: "linux",
        arch: "x64",
        role: "primary-host",
        capabilities: ["shell", "files", "python", "node", "long-running"],
        online: true,
        local: true,
        activeTaskCount: 2,
        lastSeenAt: nowIso(0),
      },
      {
        machineId: "desktop-node",
        displayName: "Desktop Companion",
        hostname: "my-desktop.local",
        platform: "darwin",
        arch: "arm64",
        role: "desktop",
        capabilities: ["files", "clipboard", "notify", "open_app"],
        online: true,
        local: false,
        activeTaskCount: 0,
        lastSeenAt: nowIso(1),
      },
    ],
    impressions: [
      { text: "偏好克制、信息密度高、结论先行的中文回复风格", source: "profile", deletable: false },
      { text: "日常使用 DeepSeek Harness (dsh) + EverOS 构建个人工作流", source: "profile", deletable: false },
      { text: "代码改动后习惯先跑静态语法检查与隐私扫描再提交", source: "context", deletable: true },
      { text: "喜欢温润纸感浅色（Alabaster）与鼠尾草绿点缀配色", source: "context", deletable: true },
    ],
    threads: [
      {
        key: "ep:architecture",
        title: "Neot 个人助理零侵入插件架构",
        summary: "通过 Cordis 的 tapIndex 与 webserver/index-inject 挂载前端，不 Fork dsh 与 EverOS 上游仓库，保持协议清晰且易于升级。",
        status: "memory",
        updatedAt: nowIso(35),
      },
      {
        key: "ep:everos-recall",
        title: "EverOS 本地记忆服务接入策略",
        summary: "EverOS 运行在本地 127.0.0.1:8125，前端通过 /api/v2/memory/get 与 search 实时展示画像与情景记忆，服务离线时 fail-open 降级。",
        status: "memory",
        updatedAt: nowIso(240),
      },
      {
        key: "topic:focus-mode",
        title: "单一连续主对话流体验设计",
        summary: "将高频日常对话收敛到连续主线程，仅在实质性多步骤工程/调研任务时自动派生工作档案与隔离工作区。",
        status: "resolved",
        updatedAt: nowIso(720),
      },
    ],
    files: [
      {
        name: "cordis.patch.example.yml",
        path: "/workspace/templates/cordis.patch.example.yml",
        relPath: "templates/cordis.patch.example.yml",
        groupName: "开源发布与合规核对",
        groupId: "dos-release-checklist",
        size: 1620,
        mtime: nowIso(12),
        content: `# Neot 个人助理 — Cordis 配置示例\n- insert:\n    - id: neot-assistant\n      name: neot-assistant\n      config:\n        brandTitle: Neot 个人助理\n        everosBaseUrl: http://127.0.0.1:8125\n        everosAppId: dsh\n        everosUserId: default\n\n- insert:\n    - id: everos-memory\n      name: "@everos-ai/dsh-plugin"\n      config:\n        baseUrl: http://127.0.0.1:8125\n        recallMethod: keyword\n`,
      },
      {
        name: "architecture-notes.md",
        path: "/workspace/dossiers/everos-tuning/architecture-notes.md",
        relPath: "everos-tuning/architecture-notes.md",
        groupName: "EverOS 跨会话记忆调优",
        groupId: "dos-everos-memory",
        size: 980,
        mtime: nowIso(28),
        content: `# EverOS 记忆联动笔记\n\n1. Recall：每轮对话开始前并行检索用户画像与情景记忆。\n2. Capture：回合结束后写入 EverOS 本地 SQLite 缓冲。\n3. Flush：空闲 30s 或达到阈值后后台批量提炼为 Markdown 记忆。\n4. UI 展示：右侧「记忆」面板实时拉取 /api/v2/memory/get 与 search。\n`,
      },
      {
        name: "packing-list.md",
        path: "/workspace/dossiers/weekend-hike/packing-list.md",
        relPath: "weekend-hike/packing-list.md",
        groupName: "周末徒步装备与路线备忘",
        groupId: "dos-weekend-trip",
        size: 540,
        mtime: nowIso(110),
        content: `# 12km 环线轻量化清单\n\n- 饮水 1.5L + 电解质粉\n- 防风软壳 / 轻薄雨衣\n- 头灯（备用电池）\n- 离线轨迹 GPX 与充电宝\n`,
      },
    ],
  };

  function computeCounts() {
    const dossiers = state.dossiers;
    return {
      total: dossiers.length,
      active: dossiers.filter((d) => ["needs_attention", "running", "active"].includes(d.status)).length,
      attention: dossiers.filter((d) => d.status === "needs_attention").length,
      cleanable: dossiers.filter((d) => d.lifecycle === "ephemeral" && ["completed", "ready_to_clean"].includes(d.status)).length,
    };
  }

  function buildOverview() {
    return {
      dossiers: state.dossiers,
      machines: state.machines,
      schedules: state.schedules,
      companion: state.companion,
      primarySession: {
        sessionId: "demo-primary-thread",
        title: "Neot 个人助理 · 主对话",
        pinnedSessionId: "demo-primary-thread",
        autoResume: true,
      },
      organizer: {
        topicCount: state.threads.length,
        preferenceCount: state.impressions.length,
        lastRunAt: nowIso(8),
        lastError: null,
      },
      everos: {
        ok: true,
        version: "1.8.0 (preview)",
        profileCount: state.impressions.filter((i) => i.source === "profile").length,
        episodeCount: state.threads.filter((t) => t.status === "memory").length,
        factCount: 24,
        pending: 0,
      },
      counts: computeCounts(),
    };
  }

  // Expose initial boot snapshot expected by client-focus.js
  window.__NEOT_PRIMARY_BOOT__ = {
    autoResume: true,
    primarySessionId: "demo-primary-thread",
    pinnedSessionId: "demo-primary-thread",
    nonBlankIds: ["demo-primary-thread"],
    blankIds: [],
    archivedIds: [],
    companion: { name: state.companion.name, colors: { ...state.companion.colors } },
    initialOverview: buildOverview(),
  };

  // Pre-open companion drawer on wide viewports for immediate visual showcase
  try {
    if (window.innerWidth >= 1080 && localStorage.getItem("neot_companion_drawer_open_v1") === null) {
      localStorage.setItem("neot_companion_drawer_open_v1", "1");
    }
    localStorage.setItem("dsh.sessions.current", JSON.stringify({ sessionId: "demo-primary-thread" }));
  } catch {}

  // ── Fetch Interceptor for `/api/dossiers*` ──────────────────────────────────
  const nativeFetch = window.fetch.bind(window);
  function jsonResp(payload, status = 200) {
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }),
    );
  }

  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === "string" ? input : input?.url || "";
    const url = new URL(rawUrl, window.location.href);
    const match = url.pathname.match(/\/api\/dossiers(?:\/(.*))?$/);
    if (!match) {
      return nativeFetch(input, init);
    }

    const method = (init.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
    const subpath = decodeURIComponent(match[1] || "").replace(/^\/+|\/+$/g, "");
    let body = {};
    if (init.body && typeof init.body === "string") {
      try { body = JSON.parse(init.body); } catch {}
    }

    if (method === "GET" && subpath === "") {
      return jsonResp(buildOverview());
    }
    if (method === "POST" && subpath === "") {
      const id = "dos-" + Math.random().toString(36).slice(2, 8);
      const item = {
        id,
        title: String(body.title || "新事项").slice(0, 40),
        summary: String(body.summary || "由预览界面新建的示例工作档案"),
        notes: String(body.notes || ""),
        status: body.status || "active",
        attentionReason: String(body.attentionReason || ""),
        lifecycle: body.lifecycle || "ephemeral",
        path: `/workspace/dossiers/${id}`,
        subSessionId: "",
        machineId: "local-host",
        createdAt: nowIso(0),
        updatedAt: nowIso(0),
      };
      state.dossiers.unshift(item);
      return jsonResp(item, 201);
    }
    if (method === "POST" && subpath === "gc") {
      const before = state.dossiers.length;
      const destroyed = state.dossiers.filter(
        (d) => d.lifecycle === "ephemeral" && (d.status === "completed" || d.status === "ready_to_clean"),
      );
      state.dossiers = state.dossiers.filter((d) => !destroyed.includes(d));
      return jsonResp({ destroyedCount: before - state.dossiers.length, destroyed });
    }
    if (method === "GET" && subpath === "memories") {
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const impressions = q
        ? state.impressions.filter((i) => i.text.toLowerCase().includes(q))
        : state.impressions;
      const threads = q
        ? state.threads.filter((t) => `${t.title} ${t.summary}`.toLowerCase().includes(q))
        : state.threads;
      return jsonResp({
        query: q,
        impressions,
        threads,
        counts: { impressions: impressions.length, threads: threads.length },
      });
    }
    if (method === "DELETE" && subpath === "memories/preference") {
      const target = String(body.text || "").trim();
      state.impressions = state.impressions.filter((i) => i.text !== target);
      return jsonResp({ ok: true, remaining: state.impressions.length });
    }
    if (method === "POST" && subpath === "organize") {
      return jsonResp({
        sessionId: "demo-primary-thread",
        skipped: false,
        turnsProcessed: 4,
        createdCount: 0,
        updatedCount: 1,
        topicCount: state.threads.length,
      });
    }
    if (method === "GET" && subpath === "mentions") {
      return jsonResp({
        tasks: [
          ...state.dossiers.map((d) => ({ id: d.id, title: d.title, sub: d.summary || d.status, status: d.status })),
          ...state.schedules.map((s) => ({ id: s.id, title: s.title, sub: `定时 · ${s.scheduledAt}`, status: "scheduled" })),
        ],
        topics: state.threads.map((t) => ({ id: t.key, title: t.title, sub: t.summary, status: t.status })),
        sessions: [
          { id: "demo-sub-release", title: "开源发布与合规核对", sub: "12 轮 · 今天" },
          { id: "demo-sub-everos", title: "EverOS 跨会话记忆调优", sub: "8 轮 · 今天" },
        ],
        files: state.files.map((f) => ({ id: f.path, title: f.name, path: f.path, sub: f.relPath })),
      });
    }
    if (method === "GET" && subpath === "files") {
      const scope = url.searchParams.get("scope") || "dossiers";
      return jsonResp({
        scope,
        files: state.files.map(({ content: _c, ...meta }) => meta),
      });
    }
    if (method === "GET" && subpath === "files/preview") {
      const target = url.searchParams.get("path") || "";
      const found = state.files.find((f) => f.path === target) || state.files[0];
      return jsonResp({
        path: found.path,
        name: found.name,
        size: found.size,
        mtime: found.mtime,
        binary: false,
        truncated: false,
        content: found.content,
      });
    }
    if (subpath === "companion") {
      if (method === "GET") return jsonResp(state.companion);
      state.companion = {
        ...state.companion,
        ...body,
        colors: { ...state.companion.colors, ...(body.colors || {}) },
      };
      return jsonResp(state.companion);
    }
    if (subpath && !subpath.includes("/")) {
      const idx = state.dossiers.findIndex((d) => d.id === subpath);
      if (idx >= 0) {
        if (method === "PATCH") {
          state.dossiers[idx] = { ...state.dossiers[idx], ...body, updatedAt: nowIso(0) };
          return jsonResp(state.dossiers[idx]);
        }
        if (method === "DELETE") {
          const [removed] = state.dossiers.splice(idx, 1);
          return jsonResp({ ok: true, id: removed.id });
        }
      }
    }
    return jsonResp({ error: "not_found" }, 404);
  };

  // ── Demo Composer & Simulated Reply Engine ──────────────────────────────────
  let turnCounter = 3;

  function escapeHtml(s) {
    return String(s || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function formatDemoReply(userText) {
    const q = userText.trim();
    if (/everos|记忆|memory/i.test(q)) {
      return {
        thinking: "检索 EverOS 本地记忆服务（/api/v2/memory/search）并核对当前画像条目…",
        html: `<p>当前预览已接入模拟的 <strong>EverOS（Apache-2.0）</strong> 记忆视图：右侧抽屉切换至「记忆」即可检索用户画像与情景片段。</p><p>实际部署时，只需运行 <code>uv tool install everos &amp;&amp; everos server start --port 8125</code> 并启用上游 <code>@everos-ai/dsh-plugin</code> 即可自动跨会话采集与召回。</p>`,
      };
    }
    if (/dsh|deepseek|引用|开源|协议|license/i.test(q)) {
      return {
        thinking: "核对 DeepSeek Harness MIT 协议与品牌规范，整理零侵入插件接线方式…",
        html: `<p><strong>Neot 个人助理</strong>采用零 Fork 插件层架构：</p><ul><li><strong>DeepSeek Harness (<code>dsh</code>)</strong>：作为宿主框架通过 <code>peerDependencies</code> 引用，借助 Cordis <code>tapIndex</code> 与 <code>webserver/index-inject</code> 挂载界面，不修改上游源码。</li><li><strong>EverOS</strong>：记忆核心交由上游 <code>@everos-ai/dsh-plugin</code> 与本地服务负责，本前端以 fail-open HTTP API 读取展示。</li></ul>`,
      };
    }
    if (/新建|创建|任务|档案|todo|提醒/i.test(q)) {
      const id = "dos-demo-" + Math.random().toString(36).slice(2, 6);
      const title = q.replace(/^(帮我|请)?(新建|创建)(一个)?(任务|档案|事项)[:：\s]*/i, "").slice(0, 18) || "体验新建事项";
      state.dossiers.unshift({
        id,
        title,
        summary: `来自预览对话自动记录：${q.slice(0, 48)}`,
        notes: "这是交互预览生成的示例工作档案，可在右侧活动面板标记完成或删除。",
        status: "running",
        attentionReason: "",
        lifecycle: "ephemeral",
        path: `/workspace/dossiers/${id}`,
        subSessionId: "",
        machineId: "local-host",
        createdAt: nowIso(0),
        updatedAt: nowIso(0),
      });
      return {
        thinking: `调用 dossier_create 创建活动档案「${title}」并刷新右侧伴随抽屉…`,
        html: `<p>已为你创建活动档案 <strong>「${escapeHtml(title)}」</strong>（状态：进行中）。</p><p>你可以点击右侧伴随抽屉查看或直接编辑状态、清理临时档案。</p>`,
      };
    }
    return {
      thinking: "结合 <neot_companion_context> 活动看板与 <everos_memory> 背景记忆组织回复…",
      html: `<p>收到你的消息：「${escapeHtml(q)}」。</p><p>当前是 <strong>Neot 个人助理</strong> 的纯前端在线交互预览（零后端、零密钥）。你可以试试：</p><ul><li>在输入框键入 <code>#</code> 唤起任务 / 话题 / 文件快捷引用面板；</li><li>点击右上角灵动徽标或拖拽右侧伴随抽屉，体验<strong>活动看板、EverOS 记忆检索、文件预览与主题定制</strong>；</li><li>悬停任意消息体验<strong>引用回复、Emoji 反应与思考过程折叠</strong>。</li></ul>`,
    };
  }

  function appendDemoTurn(userText) {
    const content = document.querySelector("[data-conversation-content]");
    const scroller = document.querySelector("[data-conversation-scroll]");
    const sendBtn = document.querySelector("[data-composer-action]");
    if (!content) return;

    const turnId = `demo-turn-${++turnCounter}`;
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const userRow = document.createElement("div");
    userRow.className = "demo-user-row _userRow_demo";
    userRow.setAttribute("data-chat-flow-kind", "user");
    userRow.setAttribute("data-chat-turn", turnId);
    userRow.innerHTML = `
      <div class="_userStack_demo">
        <div class="_bubble_demo" data-chat-flow-kind="user-message">${escapeHtml(userText)}</div>
        <div class="_timeEnd_demo">${timeStr}</div>
      </div>`;
    content.appendChild(userRow);

    const { thinking, html } = formatDemoReply(userText);

    // 1. Immediate acknowledgement + live running state so user never stares at blank space
    document.documentElement.setAttribute("data-neot-streaming", "1");
    if (sendBtn) sendBtn.setAttribute("data-composer-action", "stop");

    const ackStep = document.createElement("div");
    ackStep.className = "demo-assistant-step";
    ackStep.setAttribute("data-chat-flow-kind", "assistant-step");
    ackStep.setAttribute("data-chat-turn", turnId);
    ackStep.innerHTML = `<div class="_markdown_demo"><p>收到，我先帮你核对一下相关上下文和档案，马上给你完整答复…</p></div>`;
    content.appendChild(ackStep);

    const proc = document.createElement("div");
    proc.className = "demo-turn-process";
    proc.setAttribute("data-chat-flow-kind", "turn-process");
    proc.setAttribute("data-chat-turn", turnId);
    proc.innerHTML = `
      <div class="demo-reasoning" data-chat-group-part="reasoning">
        <span class="demo-reasoning-label">思考过程</span>
        <span>${escapeHtml(thinking)}</span>
      </div>`;
    content.appendChild(proc);

    if (scroller) scroller.scrollTop = scroller.scrollHeight;

    // 2. After realistic processing delay, stream final reply and complete turn cleanly
    setTimeout(() => {
      const asst = document.createElement("div");
      asst.className = "demo-assistant-step";
      asst.setAttribute("data-chat-flow-kind", "assistant-step");
      asst.setAttribute("data-chat-turn", turnId);
      asst.innerHTML = `<div class="_markdown_demo">${html}</div>`;
      content.appendChild(asst);

      const tail = document.createElement("div");
      tail.className = "demo-turn-tail";
      tail.setAttribute("data-chat-flow-kind", "turn-tail");
      tail.setAttribute("data-chat-turn", turnId);
      tail.innerHTML = `<span class="_timeStart_demo">${timeStr}</span>`;
      content.appendChild(tail);

      document.documentElement.removeAttribute("data-neot-streaming");
      if (sendBtn) sendBtn.setAttribute("data-composer-action", "send");
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }, 1600);
  }

  window.__runeInsertQuote = (snippet) => {
    const input = document.querySelector("[data-composer-input]");
    if (!input) return false;
    const prev = (input.innerText || "").trim();
    input.innerText = prev ? `${snippet}\n${prev}` : snippet;
    input.focus();
    return true;
  };

  window.__runeOpenSession = (sid) => {
    const toast = document.getElementById("demo-toast");
    if (!toast) return;
    toast.textContent = `预览模式：切换到会话 ${sid}`;
    toast.classList.add("is-visible");
    clearTimeout(window.__demoToastTimer);
    window.__demoToastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2200);
  };

  function wireDemoControls() {
    const input = document.querySelector("[data-composer-input]");
    const sendBtn = document.querySelector('[data-composer-action="send"]');
    const themeBtn = document.getElementById("demo-theme-toggle");

    const submit = () => {
      if (!input) return;
      const text = (input.innerText || "").trim();
      if (!text) return;
      input.innerText = "";
      appendDemoTurn(text);
    };

    if (sendBtn) sendBtn.addEventListener("click", submit);
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          // Let `#` mention popover handle Enter if open
          if (document.getElementById("neot-mention-popover")?.style.display === "block") return;
          e.preventDefault();
          submit();
        }
      });
    }

    if (themeBtn) {
      const updateThemeLabel = () => {
        const dark = document.documentElement.getAttribute("data-neo-theme") === "dark";
        themeBtn.textContent = dark ? "☀️ 浅色" : "🌙 深色";
      };
      themeBtn.addEventListener("click", () => {
        const dark = document.documentElement.getAttribute("data-neo-theme") === "dark";
        document.documentElement.setAttribute("data-neo-theme", dark ? "light" : "dark");
        updateThemeLabel();
      });
      updateThemeLabel();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireDemoControls, { once: true });
  } else {
    wireDemoControls();
  }
})();
