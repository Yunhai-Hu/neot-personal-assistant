import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { importDshModule } from "./dsh-resolve.js";
import {
  buildCompanionContextSnapshot,
  createDossier,
  destroyDossier,
  ensureDirs,
  gcDossiers,
  getCompanionConfig,
  listDossiers,
  listFiles,
  listMentionSessions,
  listScheduledActivities,
  readFilePreview,
  resolveExplicitHashReferences,
  resolvePrimarySessionBoot,
  saveCompanionConfig,
  updateDossier,
} from "./store.js";
import {
  loadContextMap,
  loadOrganizerState,
  matchRelevantTopics,
  organizeSessionTurns,
  saveContextMap,
} from "./organizer.js";
import {
  buildControlPlaneSnapshot,
  dispatchDossierTask,
  execOnMachine,
  listMachines,
  pollMachineCommands,
  registerMachine,
  relayDossierUpdateToPrimary,
  submitMachineResult,
} from "./control-plane.js";
import { patchMobileInputHtml } from "./mobile-input-fix.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_FOCUS_SCRIPT = readFileSync(join(__dirname, "client-focus.js"), "utf8");
const DEFAULT_EVEROS_BASE_URL = (process.env.EVEROS_BASE_URL || "http://127.0.0.1:8125").replace(/\/+$/, "");
const DEFAULT_EVEROS_APP_ID = process.env.EVEROS_APP_ID || "dsh";
const DEFAULT_EVEROS_USER_ID = process.env.EVEROS_USER_ID || "default";
const DEFAULT_BRAND_TITLE = process.env.NEOT_BRAND_TITLE || "Neot 个人助理";

function loadAssetSvgDataUri(filename, transform) {
  const candidates = [
    join(__dirname, "../../../assets", filename),
    join(__dirname, "../assets", filename),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      let svg = readFileSync(p, "utf8");
      if (transform) svg = transform(svg);
      return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
    }
  }
  return "";
}

const FAVICON_DATA_URI = loadAssetSvgDataUri("mark-still.svg", (svg) =>
  svg.replace(
    'color="#151312">',
    'color="#151312"><rect x="101" y="13" width="264" height="264" rx="60" fill="#faf9f5"/>',
  ),
);
const LOCKUP_LIGHT_URI = loadAssetSvgDataUri("neot-harness-lockup.svg");
const LOCKUP_DARK_URI = loadAssetSvgDataUri("neot-harness-lockup-dark.svg") || LOCKUP_LIGHT_URI;
const EMBLEM_LIGHT_URI = loadAssetSvgDataUri("neot-band-emblem.svg");
const EMBLEM_DARK_URI = loadAssetSvgDataUri("neot-band-emblem-dark.svg") || EMBLEM_LIGHT_URI;

const NEOT_BRAND_STYLE_TAG = LOCKUP_LIGHT_URI
  ? `<style id="neot-brand-assets">
:root {
  --neot-harness-lockup: url("${LOCKUP_LIGHT_URI}");
  --neot-harness-emblem: url("${EMBLEM_LIGHT_URI}");
}
html[data-neo-theme="dark"], html[data-ds-dark-theme] {
  --neot-harness-lockup: url("${LOCKUP_DARK_URI}");
  --neot-harness-emblem: url("${EMBLEM_DARK_URI}");
}
@media (prefers-color-scheme: dark) {
  html:not([data-neo-theme]):not([data-ds-light-theme]) {
    --neot-harness-lockup: url("${LOCKUP_DARK_URI}");
    --neot-harness-emblem: url("${EMBLEM_DARK_URI}");
  }
}
html body #root [class*="_logoRow"] [class*="_brandName"] {
  display: inline-block !important;
  width: 108px !important;
  min-width: 108px !important;
  height: 36px !important;
  min-height: 36px !important;
  flex: 0 0 108px !important;
  background: transparent var(--neot-harness-lockup) left center / contain no-repeat !important;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1) !important;
}
html body #root [class*="_logoRow"] button[class*="_brand"]:hover [class*="_brandName"] {
  transform: scale(1.04) !important;
}
</style>`
  : "";

function escapeHtmlText(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function queryEverosMemory(everosOpts, route, payload, timeoutMs = 1500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${everosOpts.baseUrl}/api/v2/memory/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!r.ok) return null;
    const json = await r.json();
    return json?.data || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUnifiedMemories(everosOpts, query = "") {
  const q = String(query || "").trim();
  const ql = q.toLowerCase();
  const ctxMap = loadContextMap();
  const basePayload = { app_id: everosOpts.appId, user_id: everosOpts.userId };

  // Pull live EverOS profiles & episodes in parallel (fail-open if empty or offline)
  const [profData, epData, searchData] = await Promise.all([
    queryEverosMemory(everosOpts, "get", { ...basePayload, memory_type: "profile" }),
    queryEverosMemory(everosOpts, "get", { ...basePayload, memory_type: "episode" }),
    q ? queryEverosMemory(everosOpts, "search", { ...basePayload, query: q, method: "keyword" }) : Promise.resolve(null),
  ]);

  const everosProfiles = [
    ...(Array.isArray(profData?.profiles) ? profData.profiles : []),
    ...(Array.isArray(searchData?.profiles) ? searchData.profiles : []),
  ];
  const everosEpisodes = [
    ...(Array.isArray(epData?.episodes) ? epData.episodes : []),
    ...(Array.isArray(searchData?.episodes) ? searchData.episodes : []),
  ];

  // Normalize profile & preference items
  const prefSeen = new Set();
  const impressions = [];
  for (const p of everosProfiles) {
    const text = String(p?.content || p?.summary || p?.description || p?.text || "").trim();
    if (!text || prefSeen.has(text)) continue;
    if (ql && !text.toLowerCase().includes(ql)) continue;
    prefSeen.add(text);
    impressions.push({ text, source: "profile", deletable: false });
  }
  for (const text of ctxMap.preferences || []) {
    const clean = String(text || "").trim();
    if (!clean || prefSeen.has(clean)) continue;
    if (ql && !clean.toLowerCase().includes(ql)) continue;
    prefSeen.add(clean);
    impressions.push({ text: clean, source: "context", deletable: true });
  }

  // Normalize episodes & historical topics
  const threadSeen = new Set();
  const threads = [];
  for (const ep of everosEpisodes) {
    const title = String(ep?.title || ep?.subject || "记忆片段").trim();
    const summary = String(ep?.summary || ep?.content || ep?.episode || "").trim();
    if (!summary) continue;
    const key = `ep:${ep?.id || title.slice(0, 32)}`;
    if (threadSeen.has(key)) continue;
    if (ql && !`${title} ${summary}`.toLowerCase().includes(ql)) continue;
    threadSeen.add(key);
    threads.push({
      key,
      title,
      summary,
      status: "memory",
      updatedAt: ep?.timestamp || ep?.updated_at || ep?.created_at || "",
    });
  }
  for (const t of ctxMap.topics || []) {
    const title = String(t?.title || "").trim();
    const summary = String(t?.summary || "").trim();
    if (!title && !summary) continue;
    const key = String(t?.key || title);
    if (threadSeen.has(key)) continue;
    const hay = `${title} ${summary} ${(t?.keywords || []).join(" ")}`.toLowerCase();
    if (ql && !hay.includes(ql)) continue;
    threadSeen.add(key);
    threads.push({
      key,
      title: title || "历史话题",
      summary,
      status: t?.status || "resolved",
      updatedAt: t?.updatedAt || "",
    });
  }

  return {
    query: q,
    impressions,
    threads,
    counts: {
      impressions: impressions.length,
      threads: threads.length,
    },
  };
}

async function loadCreateUserMessage() {
  const mod = await importDshModule("@deepseek-ai/dsh-llm");
  return mod.createUserMessage;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes = 128 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Request body too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  return JSON.parse(text);
}

async function fetchEverosStatus(everosOpts) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 800);
  try {
    const r = await fetch(`${everosOpts.baseUrl}/health`, { signal: ctrl.signal });
    if (!r.ok) return { ok: false, status: "unreachable" };
    const data = await r.json();
    const rows = data?.cascade?.index_rows || {};
    return {
      ok: data?.status === "ok",
      version: data?.version || "",
      profileCount: rows.user_profile ?? 0,
      episodeCount: rows.episode ?? 0,
      factCount: rows.atomic_fact ?? 0,
      pending: data?.memorize_queue?.pending ?? 0,
    };
  } catch {
    return { ok: false, status: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

export const name = "neot-assistant";

export function apply(ctx, config = {}) {
  const everosOpts = {
    baseUrl: String(config?.everosBaseUrl || DEFAULT_EVEROS_BASE_URL).replace(/\/+$/, ""),
    appId: String(config?.everosAppId || DEFAULT_EVEROS_APP_ID),
    userId: String(config?.everosUserId || DEFAULT_EVEROS_USER_ID),
  };
  const brandTitle = String(config?.brandTitle || DEFAULT_BRAND_TITLE);
  ensureDirs();

  // Periodic automatic GC for expired ephemeral dossiers (every 30 min)
  ctx.effect(() => {
    const timer = setInterval(() => {
      try {
        const cleaned = gcDossiers(false);
        if (cleaned.length > 0) {
          console.log(`[dsh-dossier-manager] Auto-GC destroyed ${cleaned.length} expired dossiers`);
        }
      } catch {}
    }, 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, "dossier-manager: auto-gc");

  // Live diff-based companion & task-board context injection into model turns
  ctx.inject(["agents"], async (agentCtx) => {
    let createUserMessage;
    try {
      createUserMessage = await loadCreateUserMessage();
    } catch (err) {
      console.warn(`[dsh-dossier-manager] Failed to load dsh-llm: ${String(err)}`);
      return;
    }

    const lastDigestBySession = new Map();
    const seenTopicsBySession = new Map();
    const pendingTimers = new Map();
    const inToolByAgent = new Map();

    // Track active tool execution so immediate-steer never aborts a running shell/file command mid-write
    agentCtx.on("agent/tool-start", ({ agent }) => {
      if (!agent?.id) return;
      inToolByAgent.set(agent.id, (inToolByAgent.get(agent.id) || 0) + 1);
    });
    agentCtx.on("agent/tool-end", ({ agent }) => {
      if (!agent?.id) return;
      const nextCnt = Math.max(0, (inToolByAgent.get(agent.id) || 0) - 1);
      if (nextCnt === 0) inToolByAgent.delete(agent.id);
      else inToolByAgent.set(agent.id, nextCnt);
    });

    // Immediate-steer while thinking: abort ONLY the uncommitted thinking request when no tool is running
    agentCtx.on("agent/ready", ({ agent }) => {
      if (!agent || typeof agent.steer !== "function" || typeof agent.cancel !== "function") return;
      if (agent.__neotImmediateSteerWrapped) return;
      agent.__neotImmediateSteerWrapped = true;
      const origSteer = agent.steer.bind(agent);
      agent.steer = (input) => {
        const runningTools = inToolByAgent.get(agent.id) || 0;
        if (agent.status === "running" && runningTools === 0) {
          try {
            agent.cancel({ kind: "user" }, { keepInbox: true });
          } catch {}
        }
        return origSteer(input);
      };
    });

    function extractDirectUserText(messages) {
      const parts = [];
      for (const m of messages || []) {
        if (!m || m.source?.kind !== "user") continue;
        if (typeof m.content === "string") {
          parts.push(m.content);
        } else if (Array.isArray(m.content)) {
          for (const b of m.content) {
            if (b?.type === "text" && typeof b.text === "string") parts.push(b.text);
          }
        }
      }
      return parts.join("\n").trim();
    }

    agentCtx.on(
      "agent/pre-step",
      async ({ agent, signal, step, turn }, next) => {
        const decision = await next();
        if (decision.kind === "reject" || signal.aborted) return decision;
        if (!Array.isArray(decision.messages)) return decision;

        // 0. Automatic Mid-Turn Interjection Merge & Multi-Message Queue Coalescing (ALL sessions!)
        // Normally dsh drains inbox.nextTurn strictly 1 message per turn and ignores it during mid-turn
        // steps. Here we automatically coalesce ALL queued user messages into the very next step so
        // rapid-fire follow-ups and mid-turn interjections ("插队输入") merge cleanly instead of
        // executing one-by-one as separate turns.
        let messages = decision.messages;
        try {
          const inbox = agent?.inbox;
          const pendingNextTurn = inbox?.nextTurn;
          if (Array.isArray(pendingNextTurn) && pendingNextTurn.length > 0) {
            let leadingUserCount = 0;
            for (const m of pendingNextTurn) {
              if (m?.source?.kind === "user") leadingUserCount++;
              else break;
            }
            if (leadingUserCount > 0) {
              const drained = typeof inbox.mutate === "function"
                ? inbox.mutate("next-turn", 0, leadingUserCount, [], false)
                : inbox.splice("next-turn", 0, leadingUserCount, []);
              if (Array.isArray(drained) && drained.length > 0) {
                const seenIds = new Set(messages.map((m) => m?.id).filter(Boolean));
                const extras = drained.filter((m) => !m?.id || !seenIds.has(m.id));
                if (extras.length > 0) {
                  messages = [...messages, ...extras];
                }
              }
            }
          }
        } catch (err) {
          console.warn(`[dsh-dossier-manager] Inbox coalesce failed open: ${String(err)}`);
        }

        if (step !== 1 || messages.length === 0) {
          return messages === decision.messages ? decision : { ...decision, messages };
        }

        try {
          const sid = agent?.session?.id;
          const boot = resolvePrimarySessionBoot();
          const isPrimary = !boot.primarySessionId || (sid && sid === boot.primarySessionId);
          const queryText = extractDirectUserText(messages);
          const ctxMap = loadContextMap();
          const explicitRefs = resolveExplicitHashReferences(queryText, ctxMap);

          // Side workspace sessions stay isolated & lightweight; only resolve explicit `#` references if user typed them
          if (!isPrimary) {
            if (!explicitRefs) {
              return messages === decision.messages ? decision : { ...decision, messages };
            }
            const refMsg = createUserMessage({
              content: [{ type: "text", text: explicitRefs }],
              source: { kind: "dossier-manager", form: "instructions" },
            });
            return { ...decision, messages: [refMsg, ...messages] };
          }

          const sections = [];
          if (explicitRefs) sections.push(explicitRefs);

          // 1. Diff-based base layer (persona, custom instructions, extracted prefs, active task board, live control plane)
          const snapshot = buildCompanionContextSnapshot();
          const cpSnapshot = buildControlPlaneSnapshot();
          const prefLine = ctxMap.preferences.length > 0
            ? `Known user background/preferences:\n${ctxMap.preferences.slice(-10).map((p) => `- ${p}`).join("\n")}`
            : "";
          const baseText = [snapshot?.text || "", cpSnapshot?.text || "", prefLine].filter(Boolean).join("\n\n");
          const baseDigest = baseText ? createHash("sha256").update(baseText).digest("hex").slice(0, 16) : "";

          if (baseText && (!sid || lastDigestBySession.get(sid) !== baseDigest)) {
            sections.push(baseText);
            if (sid) lastDigestBySession.set(sid, baseDigest);
          }

          // 2. Dynamic query-linked historical topic context (deduplicated per session)
          if (queryText.length >= 4) {
            let seenSet = sid ? seenTopicsBySession.get(sid) : undefined;
            if (sid && !seenSet) {
              seenSet = new Set();
              seenTopicsBySession.set(sid, seenSet);
            }
            const matched = matchRelevantTopics(queryText, seenSet, 3);
            if (matched.length > 0) {
              const topicLines = matched.map((t) => {
                if (seenSet) seenSet.add(t.key);
                const ref = t.dossierId ? ` [task:${t.dossierId}]` : "";
                return `- ${t.title} (${t.status})${ref}: ${t.summary}`;
              });
              sections.push(`<neot_linked_topics>\nRelevant prior discussion topics matched to the current message:\n${topicLines.join("\n")}\n</neot_linked_topics>`);
            }
          }

          if (sections.length === 0) {
            return messages === decision.messages ? decision : { ...decision, messages };
          }

          const ctxMsg = createUserMessage({
            content: [{ type: "text", text: sections.join("\n\n") }],
            source: { kind: "dossier-manager", form: "instructions" },
          });
          // Place background companion & linked topic context BEFORE the user's current direct message(s)
          return { ...decision, messages: [ctxMsg, ...messages] };
        } catch (err) {
          console.warn(`[dsh-dossier-manager] Context injection failed open: ${String(err)}`);
          return messages === decision.messages ? decision : { ...decision, messages };
        }
      },
      { prepend: true },
    );

    // Background automatic activity & topic organizer (Primary Thread)
    // + Automatic completion relay back to Primary Thread (Routed Sub-Sessions!)
    agentCtx.on("agent/turn-stopping", ({ agent }) => {
      const sid = agent?.session?.id;
      if (!sid) return;
      const boot = resolvePrimarySessionBoot();
      if (boot.primarySessionId && sid !== boot.primarySessionId) {
        // Check if this finished sub-session belongs to a routed Dossier
        try {
          const bound = listDossiers("all").find((d) => d.subSessionId === sid);
          if (bound && (bound.status === "running" || bound.status === "active" || bound.status === "completed" || bound.status === "needs_attention")) {
            let finalText = "";
            try {
              const evs = typeof agent.session.snapshotEvents === "function" ? agent.session.snapshotEvents() : [];
              for (let i = evs.length - 1; i >= 0; i--) {
                const ev = evs[i];
                if (ev?.type === "assistant/message") {
                  const blocks = ev.data?.message?.content;
                  if (Array.isArray(blocks)) {
                    finalText = blocks.filter((b) => b?.type === "text" && b.text).map((b) => b.text).join("\n").trim();
                  } else if (typeof blocks === "string") {
                    finalText = blocks.trim();
                  }
                  if (finalText) break;
                }
              }
            } catch {}

            let dossierToRelay = bound;
            if (bound.status === "running" || bound.status === "active") {
              const firstLine = finalText.split("\n").map((l) => l.trim()).find(Boolean) || "子会话执行完毕";
              dossierToRelay = updateDossier({
                id: bound.id,
                status: "completed",
                summary: bound.summary && !bound.summary.includes("创建独立") && !bound.summary.includes("继续处理")
                  ? bound.summary
                  : firstLine.slice(0, 120),
                notes: bound.notes || finalText.slice(0, 1600),
              });
            }
            const sessionController = ctx.root?.get?.("sessionController") || ctx.get?.("sessionController");
            void relayDossierUpdateToPrimary({
              sessionController,
              dossier: dossierToRelay,
              finalReplyExcerpt: finalText,
            });
          }
        } catch (err) {
          console.warn(`[dsh-dossier-manager] Sub-session completion relay failed open: ${String(err)}`);
        }
        return;
      }
      const prevTimer = pendingTimers.get(sid);
      if (prevTimer) clearTimeout(prevTimer);
      const timer = setTimeout(() => {
        pendingTimers.delete(sid);
        let events = [];
        try {
          if (typeof agent.session.snapshotEvents === "function") {
            events = agent.session.snapshotEvents();
          }
        } catch {}
        void organizeSessionTurns({ sessionId: sid, events });
      }, 2500);
      pendingTimers.set(sid, timer);
    });

    agentCtx.on("session/disposed", (session) => {
      if (!session?.id) return;
      const t = pendingTimers.get(session.id);
      if (t) {
        clearTimeout(t);
        pendingTimers.delete(session.id);
      }
      lastDigestBySession.delete(session.id);
      seenTopicsBySession.delete(session.id);
    });

    // Startup automatic backfill: if the primary conversation has never been organized, run once asynchronously
    agentCtx.effect(() => {
      const startupTimer = setTimeout(() => {
        try {
          const boot = resolvePrimarySessionBoot();
          const st = loadOrganizerState();
          if (boot.primarySessionId && !st.sessions[boot.primarySessionId]?.lastSeq) {
            void organizeSessionTurns({ sessionId: boot.primarySessionId });
          }
        } catch {}
      }, 12000);
      return () => clearTimeout(startupTimer);
    }, "dossier-manager: startup primary-session backfill");
  });

  // Authenticated HTTP API + Dot-style Right-Side Companion UI + Mobile Input Fix
  ctx.inject(["webServer", "connection"], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: "prefix",
      path: "/api/dossiers",
      handler: async (req, res) => {
        const admission = webCtx.connection.admit(req);
        if ("rejection" in admission) {
          res.writeHead(admission.rejection);
          res.end(admission.rejection === 401 ? "unauthorized" : "forbidden");
          return;
        }

        const urlObj = new URL(req.url || "/", "http://127.0.0.1");
        const subpath = urlObj.pathname.replace(/^\/api\/dossiers\/?/, "");

        try {
          // GET /api/dossiers — Overview (activities, schedules, companion config, EverOS stats)
          if (req.method === "GET" && subpath === "") {
            const dossiers = listDossiers("all");
            const schedules = listScheduledActivities();
            const companion = getCompanionConfig();
            const primarySession = resolvePrimarySessionBoot();
            const everos = await fetchEverosStatus(everosOpts);
            const ctxMap = loadContextMap();
            const orgState = loadOrganizerState();
            const inProgress = dossiers.filter(
              (d) => d.status === "needs_attention" || d.status === "running" || d.status === "active",
            );
            const attention = dossiers.filter((d) => d.status === "needs_attention");
            const cleanable = dossiers.filter(
              (d) => d.lifecycle === "ephemeral" && (d.status === "completed" || d.status === "ready_to_clean"),
            );
            sendJson(res, 200, {
              dossiers,
              machines: listMachines(),
              schedules,
              companion,
              primarySession: {
                sessionId: primarySession.primarySessionId,
                title: primarySession.primaryTitle,
                pinnedSessionId: primarySession.pinnedSessionId,
                autoResume: primarySession.autoResume,
              },
              organizer: {
                topicCount: ctxMap.topics.length,
                preferenceCount: ctxMap.preferences.length,
                lastRunAt: orgState.lastRunAt,
                lastError: orgState.lastError,
              },
              everos,
              counts: {
                total: dossiers.length,
                active: inProgress.length,
                attention: attention.length,
                cleanable: cleanable.length,
              },
            });
            return;
          }

          // POST /api/dossiers — Create task/dossier manually from UI
          if (req.method === "POST" && subpath === "") {
            const body = await readJsonBody(req);
            const created = createDossier(body);
            sendJson(res, 201, created);
            return;
          }

          // POST /api/dossiers/gc — Purge cleanable ephemeral dossiers
          if (req.method === "POST" && subpath === "gc") {
            const destroyed = gcDossiers(true);
            sendJson(res, 200, { destroyedCount: destroyed.length, destroyed });
            return;
          }

          // GET /api/dossiers/memories?q=... — Unified personal memory view (EverOS + long-term context)
          if (req.method === "GET" && subpath === "memories") {
            const q = urlObj.searchParams.get("q") || "";
            const data = await fetchUnifiedMemories(everosOpts, q);
            sendJson(res, 200, data);
            return;
          }

          // DELETE /api/dossiers/memories/preference — Forget one extracted preference
          if (req.method === "DELETE" && subpath === "memories/preference") {
            const body = await readJsonBody(req);
            const target = String(body?.text || "").trim();
            const map = loadContextMap();
            const nextPrefs = (map.preferences || []).filter((p) => String(p).trim() !== target);
            saveContextMap({ ...map, preferences: nextPrefs });
            sendJson(res, 200, { ok: true, remaining: nextPrefs.length });
            return;
          }

          // POST /api/dossiers/organize — Trigger background context & activity organizer now
          if (req.method === "POST" && subpath === "organize") {
            const body = await readJsonBody(req);
            const boot = resolvePrimarySessionBoot();
            const targetSessionId = String(body.sessionId || boot.primarySessionId || "").trim();
            const result = await organizeSessionTurns({
              sessionId: targetSessionId,
              force: body.force === true,
            });
            sendJson(res, 200, { sessionId: targetSessionId, ...result });
            return;
          }

          // GET /api/dossiers/mentions — Unified candidates for the `#` quick-reference picker
          if (req.method === "GET" && subpath === "mentions") {
            const dossiers = listDossiers("all");
            const schedules = listScheduledActivities();
            const ctxMap = loadContextMap();
            const sessions = listMentionSessions(20).filter((s) => !s.isPrimary);
            const files = listFiles("dossiers").slice(0, 20);
            sendJson(res, 200, {
              tasks: [
                ...dossiers.map((d) => ({
                  id: d.id,
                  title: d.title,
                  sub: d.summary || d.status,
                  status: d.status,
                })),
                ...schedules.filter((s) => s.status === "active").map((s) => ({
                  id: s.id,
                  title: s.title,
                  sub: s.scheduledAt ? `定时 · ${s.scheduledAt}` : "定时任务",
                  status: "scheduled",
                })),
              ],
              topics: (ctxMap.topics || []).slice(0, 24).map((t) => ({
                id: t.key,
                title: t.title,
                sub: t.summary || t.status,
                status: t.status,
              })),
              sessions: sessions.map((s) => ({
                id: s.id,
                title: s.title,
                sub: `${s.lastTurn} 轮 · ${s.updatedAt.slice(5, 16).replace("T", " ")}`,
              })),
              files: files.map((f) => ({
                id: f.path,
                title: f.name,
                path: f.path,
                sub: f.relPath || f.path,
              })),
            });
            return;
          }

          // GET /api/dossiers/files — List files in dossiers or workspace
          if (req.method === "GET" && subpath === "files") {
            const scope = urlObj.searchParams.get("scope") === "workspace" ? "workspace" : "dossiers";
            const files = listFiles(scope);
            sendJson(res, 200, { scope, files });
            return;
          }

          // GET /api/dossiers/files/preview?path=... — Preview a text file
          if (req.method === "GET" && subpath === "files/preview") {
            const targetPath = urlObj.searchParams.get("path") || "";
            const preview = readFilePreview(targetPath);
            sendJson(res, 200, preview);
            return;
          }

          // GET / PUT /api/dossiers/companion — Companion customization
          if (subpath === "companion") {
            if (req.method === "GET") {
              sendJson(res, 200, getCompanionConfig());
              return;
            }
            if (req.method === "PUT" || req.method === "PATCH" || req.method === "POST") {
              const body = await readJsonBody(req);
              const saved = saveCompanionConfig(body);
              sendJson(res, 200, saved);
              return;
            }
          }

          // --- Neot Cloud Control Plane HTTP API ---
          if (subpath === "control/machines" && req.method === "GET") {
            sendJson(res, 200, { machines: listMachines() });
            return;
          }
          if (subpath === "control/machines/register" && req.method === "POST") {
            const body = await readJsonBody(req);
            const machine = registerMachine(body);
            sendJson(res, 200, { ok: true, machine });
            return;
          }
          if (subpath.startsWith("control/machines/") && subpath.endsWith("/poll") && req.method === "GET") {
            const machineId = decodeURIComponent(subpath.slice("control/machines/".length, -"/poll".length));
            const waitMs = Number(urlObj.searchParams.get("waitMs") || 20000);
            const ac = new AbortController();
            req.on("close", () => ac.abort());
            const commands = await pollMachineCommands(machineId, waitMs, ac.signal);
            if (!res.writableEnded) {
              sendJson(res, 200, { ok: true, machineId, commands });
            }
            return;
          }
          if (subpath.startsWith("control/machines/") && subpath.endsWith("/result") && req.method === "POST") {
            const machineId = decodeURIComponent(subpath.slice("control/machines/".length, -"/result".length));
            const body = await readJsonBody(req, 2 * 1024 * 1024);
            const ack = submitMachineResult(machineId, body);
            sendJson(res, 200, ack);
            return;
          }
          if (subpath === "control/exec" && req.method === "POST") {
            const body = await readJsonBody(req, 512 * 1024);
            const result = await execOnMachine(body);
            sendJson(res, 200, result);
            return;
          }
          if (subpath === "control/dispatch" && req.method === "POST") {
            const body = await readJsonBody(req);
            const sessionController = ctx.root?.get?.("sessionController") || ctx.get?.("sessionController");
            const result = await dispatchDossierTask({
              sessionController,
              ...body,
            });
            sendJson(res, 200, result);
            return;
          }

          // PATCH / DELETE /api/dossiers/:id
          if (subpath && !subpath.includes("/")) {
            const id = decodeURIComponent(subpath);
            if (req.method === "PATCH") {
              const body = await readJsonBody(req);
              const updated = updateDossier({ ...body, id });
              sendJson(res, 200, updated);
              return;
            }
            if (req.method === "DELETE") {
              const result = destroyDossier(id);
              sendJson(res, 200, result);
              return;
            }
          }

          sendJson(res, 404, { error: "not_found" });
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err) });
        }
      },
    }), "dossier-manager: /api/dossiers route");

    webCtx.effect(
      () => webCtx.webServer.tapIndex((html) => {
        let out = patchMobileInputHtml(html);
        if (brandTitle) {
          out = out.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlText(brandTitle)}</title>`);
        }
        if (FAVICON_DATA_URI) {
          out = out.replace(/<link\s+rel="icon"[^>]*>/gi, "");
          out = out.replace("</head>", () => `<link rel="icon" href="${FAVICON_DATA_URI}"></head>`);
        }
        if (NEOT_BRAND_STYLE_TAG) {
          out = out.replace("</head>", () => `${NEOT_BRAND_STYLE_TAG}</head>`);
        }
        try {
          const boot = resolvePrimarySessionBoot();
          if (boot.primarySessionId) {
            const payload = JSON.stringify({
              autoResume: boot.autoResume,
              primarySessionId: boot.primarySessionId,
              pinnedSessionId: boot.pinnedSessionId,
              nonBlankIds: boot.nonBlankIds,
              blankIds: boot.blankIds,
              archivedIds: boot.archivedIds,
              companion: (() => { const c = getCompanionConfig(); return { name: c.name, colors: c.colors }; })(),
              initialOverview: (() => {
                try {
                  const dossiers = listDossiers("all");
                  const schedules = listScheduledActivities();
                  const machines = listMachines();
                  const c = getCompanionConfig();
                  return {
                    dossiers,
                    schedules,
                    machines,
                    companion: c,
                    counts: {
                      total: dossiers.length,
                      active: dossiers.filter((d) => d.status === "running" || d.status === "active").length,
                      attention: dossiers.filter((d) => d.status === "needs_attention").length,
                      cleanable: dossiers.filter((d) => d.lifecycle === "ephemeral" && (d.status === "ready_to_clean" || d.status === "completed")).length,
                    },
                  };
                } catch { return null; }
              })(),
            }).replaceAll("<", "\\u003c");
            const preboot = `<style id="neot-boot-hide-hero">html:not([data-neot-allow-hero="1"]) #root [data-phase="hero"],html:not([data-neot-allow-hero="1"]) #root [data-phase="settling"],html:not([data-neot-allow-hero="1"]) #root [class*="_hero"]{opacity:0!important;visibility:hidden!important;pointer-events:none!important;}html[data-neot-boot-instant="1"] #root,html[data-neot-boot-instant="1"] #neot-companion-drawer,html[data-neot-boot-instant="1"] #neot-web-drawer-mascot,html[data-neot-boot-instant="1"] #neot-companion-trigger{transition:none!important;}html[data-neot-booting="1"] #neot-companion-drawer,html[data-neot-booting="1"] #neot-web-drawer-mascot{opacity:0!important;pointer-events:none!important;}</style><script id="neot-primary-thread-boot">(() => { try { const b = ${payload}; window.__NEOT_PRIMARY_BOOT__ = b; const col = b?.companion?.colors; if (col) { const rt = document.documentElement.style; const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h||"")); return m ? [parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4,6),16)].join(", ") : ""; }; if (col.band) rt.setProperty("--neot-emblem-band", col.band); if (col.aura || col.band) { const r = rgb(col.aura || col.band); if (r) rt.setProperty("--neot-emblem-aura-rgb", r); } if (col.accent) { rt.setProperty("--neot-cp-sage", col.accent); const r = rgb(col.accent); if (r) { rt.setProperty("--neot-accent-rgb", r); rt.setProperty("--neot-cp-sage-soft", "rgba("+r+", 0.13)"); } } if (col.userBubble && col.userBubble.toUpperCase() !== "#4F695B") { rt.setProperty("--neot-user-bubble", col.userBubble); document.documentElement.setAttribute("data-neot-custom-bubble", "1"); } } if (!b || !b.primarySessionId) return; const k = "dsh.sessions.current"; let isPrim = false; if (b.autoResume) { localStorage.setItem(k, JSON.stringify({ sessionId: b.primarySessionId })); isPrim = true; } else { const raw = localStorage.getItem(k); let cur = ""; try { cur = raw ? (JSON.parse(raw)?.sessionId || "") : ""; } catch {} if (cur === b.primarySessionId) isPrim = true; } if (isPrim) { document.documentElement.setAttribute("data-neot-primary-view", "1"); document.documentElement.setAttribute("data-neot-booting", "1"); setTimeout(() => document.documentElement.removeAttribute("data-neot-booting"), 2400); if (localStorage.getItem("neot_companion_drawer_open_v1") === "1") { document.documentElement.setAttribute("data-neot-boot-instant", "1"); document.documentElement.setAttribute("data-neot-companion-open", "1"); if (sessionStorage.getItem("neot_companion_expanded_id_v1")) document.documentElement.setAttribute("data-neot-detail-view", "1"); setTimeout(() => document.documentElement.removeAttribute("data-neot-boot-instant"), 650); } } } catch {} })();</script>`;
            if (out.includes("<script type=\"module\"")) {
              out = out.replace("<script type=\"module\"", () => `${preboot}<script type="module"`);
            } else if (out.includes("</head>")) {
              out = out.replace("</head>", () => `${preboot}</head>`);
            }
          }
        } catch (err) {
          console.warn(`[dsh-dossier-manager] primary-thread preboot failed open: ${String(err)}`);
        }
        return out;
      }),
      "dossier-manager: mobile-input fix & continuous primary-thread boot",
    );

    webCtx.on("webserver/index-inject", (table) => {
      table.push({
        kind: "script",
        placement: "body",
        text: CLIENT_FOCUS_SCRIPT,
      });
    });
  });
}
