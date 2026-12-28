import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { zstdDecompressSync } from "node:zlib";
import {
  DOSSIER_DATA_DIR,
  DSH_HOME,
  VALID_STATUSES,
  createDossier,
  ensureDirs,
  getCompanionConfig,
  listDossiers,
  updateDossier,
} from "./store.js";

export const CONTEXT_MAP_PATH = join(DOSSIER_DATA_DIR, "context-map.json");
export const ORGANIZER_STATE_PATH = join(DOSSIER_DATA_DIR, "organizer-state.json");
const SESSIONS_ROOT = join(DSH_HOME, "sessions");
const ORGANIZER_LLM_URL = (process.env.NEOT_ORGANIZER_URL || "").trim();
const ORGANIZER_MODEL = (process.env.NEOT_ORGANIZER_MODEL || "").trim();
const ORGANIZER_API_KEY = (
  process.env.NEOT_ORGANIZER_API_KEY
  || process.env.OPENAI_API_KEY
  || ""
).trim();

const DEFAULT_CONTEXT_MAP = {
  topics: [],
  preferences: [],
  updatedAt: null,
};

export function loadContextMap() {
  ensureDirs();
  if (!existsSync(CONTEXT_MAP_PATH)) return { ...DEFAULT_CONTEXT_MAP, topics: [], preferences: [] };
  try {
    const parsed = JSON.parse(readFileSync(CONTEXT_MAP_PATH, "utf8"));
    return {
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      preferences: Array.isArray(parsed.preferences) ? parsed.preferences : [],
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return { ...DEFAULT_CONTEXT_MAP, topics: [], preferences: [] };
  }
}

export function saveContextMap(map) {
  ensureDirs();
  const payload = {
    topics: Array.isArray(map.topics) ? map.topics.slice(0, 80) : [],
    preferences: Array.isArray(map.preferences) ? map.preferences.slice(0, 30) : [],
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(CONTEXT_MAP_PATH, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

export function loadOrganizerState() {
  ensureDirs();
  if (!existsSync(ORGANIZER_STATE_PATH)) {
    return { sessions: {}, lastRunAt: null, lastError: null };
  }
  try {
    const parsed = JSON.parse(readFileSync(ORGANIZER_STATE_PATH, "utf8"));
    return {
      sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
      lastRunAt: parsed.lastRunAt || null,
      lastError: parsed.lastError || null,
    };
  } catch {
    return { sessions: {}, lastRunAt: null, lastError: null };
  }
}

function saveOrganizerState(state) {
  ensureDirs();
  writeFileSync(ORGANIZER_STATE_PATH, JSON.stringify(state, null, 2), "utf8");
}

function blocksToPlainText(blocks) {
  if (typeof blocks === "string") return blocks.trim();
  if (!Array.isArray(blocks)) return "";
  const parts = [];
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    if (b.type === "text" && typeof b.text === "string") {
      parts.push(b.text);
    } else if (b.type === "image") {
      parts.push("[图片]");
    }
  }
  return parts.join("\n").trim();
}

function clip(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, Math.max(0, max - 1))}…`;
}

export function extractDialogTurnsFromEvents(events, afterSeq = 0) {
  const turns = [];
  let maxSeq = afterSeq;
  for (const ev of events || []) {
    if (!ev || typeof ev !== "object") continue;
    const seq = Number(ev.seq || 0);
    if (seq <= afterSeq) continue;
    if (seq > maxSeq) maxSeq = seq;

    if (ev.type === "user/message") {
      if (ev.data?.source?.kind !== "user") continue;
      const text = blocksToPlainText(ev.data?.content);
      if (!text) continue;
      turns.push({
        seq,
        role: "user",
        time: ev.time ? new Date(ev.time).toISOString().slice(0, 16) : "",
        text: clip(text, 600),
      });
    } else if (ev.type === "assistant/message") {
      const text = blocksToPlainText(ev.data?.message?.content);
      if (!text) continue;
      turns.push({
        seq,
        role: "assistant",
        time: ev.time ? new Date(ev.time).toISOString().slice(0, 16) : "",
        text: clip(text, 700),
      });
    }
  }
  return { turns, maxSeq };
}

function findSessionLogPath(sessionId) {
  if (!sessionId || !existsSync(SESSIONS_ROOT)) return null;
  let dirs = [];
  try { dirs = readdirSync(SESSIONS_ROOT, { withFileTypes: true }); } catch { return null; }
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const candidate = join(SESSIONS_ROOT, d.name, sessionId, "session.v4.jsonl.zstd");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function readEventsFromSessionFile(sessionId) {
  const path = findSessionLogPath(sessionId);
  if (!path) return [];
  const raw = zstdDecompressSync(readFileSync(path)).toString("utf8");
  const events = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try { events.push(JSON.parse(trimmed)); } catch {}
  }
  return events;
}

function extractJsonObject(rawText) {
  const text = String(rawText || "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1].trim() : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in organizer response");
  return JSON.parse(body.slice(start, end + 1));
}

async function callOrganizerLlm(messages, timeoutMs = 45000) {
  if (!ORGANIZER_LLM_URL || !ORGANIZER_MODEL) {
    throw new Error("Organizer LLM not configured (set NEOT_ORGANIZER_URL and NEOT_ORGANIZER_MODEL)");
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { "Content-Type": "application/json" };
    if (ORGANIZER_API_KEY) {
      headers.Authorization = `Bearer ${ORGANIZER_API_KEY}`;
    }
    const res = await fetch(ORGANIZER_LLM_URL, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: ORGANIZER_MODEL,
        temperature: 0.1,
        max_tokens: 1536,
        response_format: { type: "json_object" },
        ...(process.env.NEOT_ORGANIZER_DISABLE_THINKING === "1" ? { reasoning_effort: "none", chat_template_kwargs: { thinking: false, enable_thinking: false } } : {}),
        messages,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Organizer LLM HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    return extractJsonObject(content);
  } finally {
    clearTimeout(timer);
  }
}

function normalizeKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function applyOrganizerPatch(patch, sessionId) {
  const now = new Date().toISOString();
  const existingDossiers = listDossiers("all");
  const byId = new Map(existingDossiers.map((d) => [d.id, d]));
  const byTitleNorm = new Map(existingDossiers.map((d) => [normalizeKey(d.title), d]));

  let createdCount = 0;
  let updatedCount = 0;

  const actPatch = patch?.activities || {};
  if (Array.isArray(actPatch.update)) {
    for (const u of actPatch.update.slice(0, 8)) {
      if (!u || typeof u !== "object") continue;
      const target = (u.id && byId.get(String(u.id))) || (u.title && byTitleNorm.get(normalizeKey(u.title)));
      if (!target) continue;
      const nextStatus = VALID_STATUSES.includes(u.status) ? u.status : undefined;
      try {
        updateDossier({
          id: target.id,
          status: nextStatus,
          attentionReason: typeof u.attentionReason === "string" ? u.attentionReason : undefined,
          summary: typeof u.summary === "string" ? clip(u.summary, 140) : undefined,
          notes: typeof u.notes === "string" ? clip(u.notes, 600) : undefined,
        });
        updatedCount++;
      } catch {}
    }
  }

  if (Array.isArray(actPatch.create)) {
    for (const c of actPatch.create.slice(0, 5)) {
      if (!c || typeof c !== "object" || !c.title) continue;
      const title = clip(c.title, 28);
      if (title.length < 2) continue;
      const norm = normalizeKey(title);
      if (byTitleNorm.has(norm)) {
        // Deduplicate by updating existing matching title instead of creating duplicates
        const existing = byTitleNorm.get(norm);
        try {
          updateDossier({
            id: existing.id,
            status: VALID_STATUSES.includes(c.status) ? c.status : existing.status,
            attentionReason: typeof c.attentionReason === "string" ? c.attentionReason : undefined,
            summary: typeof c.summary === "string" && c.summary.trim() ? clip(c.summary, 140) : existing.summary,
          });
          updatedCount++;
        } catch {}
        continue;
      }
      try {
        const rec = createDossier({
          title,
          summary: clip(c.summary || "", 140),
          notes: clip(c.notes || "", 500),
          status: VALID_STATUSES.includes(c.status) ? c.status : "active",
          attentionReason: clip(c.attentionReason || "", 80),
          lifecycle: c.lifecycle === "persistent" ? "persistent" : "ephemeral",
          sessionId,
        });
        byId.set(rec.id, rec);
        byTitleNorm.set(norm, rec);
        createdCount++;
      } catch {}
    }
  }

  // Merge rolling Topic Memory Map + Persistent Preferences
  const ctxMap = loadContextMap();
  const topicByKey = new Map(ctxMap.topics.map((t) => [t.key, t]));

  if (Array.isArray(patch?.topics)) {
    for (const t of patch.topics.slice(0, 10)) {
      if (!t || typeof t !== "object" || !t.title || !t.summary) continue;
      const key = normalizeKey(t.key || t.title);
      if (!key) continue;
      const keywords = Array.isArray(t.keywords)
        ? t.keywords.map((k) => String(k || "").trim()).filter(Boolean).slice(0, 8)
        : [];
      const prev = topicByKey.get(key);
      topicByKey.set(key, {
        key,
        title: clip(t.title, 36),
        summary: clip(t.summary, 180),
        keywords: Array.from(new Set([...(prev?.keywords || []), ...keywords])).slice(0, 10),
        dossierId: (typeof t.dossierId === "string" && byId.has(t.dossierId))
          ? t.dossierId
          : (prev?.dossierId || ""),
        status: t.status === "resolved" ? "resolved" : "open",
        sessionId,
        updatedAt: now,
      });
    }
  }

  const nextTopics = Array.from(topicByKey.values())
    .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0))
    .slice(0, 80);

  const prefSet = new Set(ctxMap.preferences.map((p) => String(p).trim()).filter(Boolean));
  if (Array.isArray(patch?.preferences)) {
    for (const p of patch.preferences.slice(0, 6)) {
      const clean = clip(p, 90);
      if (clean.length >= 3) prefSet.add(clean);
    }
  }

  const savedMap = saveContextMap({
    topics: nextTopics,
    preferences: Array.from(prefSet).slice(-24),
  });

  return {
    createdCount,
    updatedCount,
    topicCount: savedMap.topics.length,
    preferenceCount: savedMap.preferences.length,
  };
}

/** Tokenize Chinese & English text into lowercase keywords + CJK bigrams for fast relevance matching. */
function tokenizeForMatch(text) {
  const s = String(text || "").toLowerCase();
  const tokens = new Set();
  for (const m of s.matchAll(/[a-z0-9][a-z0-9._-]{1,24}/g)) {
    tokens.add(m[0]);
  }
  const cjkRuns = s.match(/[\u4e00-\u9fff]{2,}/g) || [];
  for (const run of cjkRuns) {
    if (run.length <= 4) tokens.add(run);
    for (let i = 0; i < run.length - 1; i++) {
      tokens.add(run.slice(i, i + 2));
    }
  }
  return tokens;
}

/**
 * Find the top relevant historical topics from context-map.json for the user's current message.
 * Excludes keys already injected in this session so each topic is linked at most once.
 */
export function matchRelevantTopics(queryText, seenTopicKeys, limit = 3) {
  const qTokens = tokenizeForMatch(queryText);
  if (qTokens.size === 0) return [];
  const ctxMap = loadContextMap();
  const scored = [];

  for (const topic of ctxMap.topics) {
    if (seenTopicKeys && seenTopicKeys.has(topic.key)) continue;
    const hayTokens = tokenizeForMatch(
      `${topic.title} ${topic.summary} ${(topic.keywords || []).join(" ")}`,
    );
    let overlap = 0;
    for (const tok of qTokens) {
      if (hayTokens.has(tok)) overlap += tok.length >= 3 ? 2 : 1;
    }
    if (overlap >= 2) {
      scored.push({ topic, score: overlap });
    }
  }

  scored.sort((a, b) => b.score - a.score || Date.parse(b.topic.updatedAt || 0) - Date.parse(a.topic.updatedAt || 0));
  return scored.slice(0, limit).map((x) => x.topic);
}

const inFlightBySession = new Map();

/**
 * Incrementally organize new dialog turns into Activities (dossiers) + Topic Context Map.
 * Runs asynchronously in background; safe single-flight per sessionId.
 */
export async function organizeSessionTurns({ sessionId, events, force = false } = {}) {
  if (!sessionId) return { skipped: true, reason: "no_session" };
  if (!ORGANIZER_LLM_URL || !ORGANIZER_MODEL) {
    return { skipped: true, reason: "organizer_unconfigured" };
  }
  const cfg = getCompanionConfig();
  if (!force && cfg.autoTrackTasks === false) {
    return { skipped: true, reason: "disabled" };
  }
  if (inFlightBySession.has(sessionId)) {
    return inFlightBySession.get(sessionId);
  }

  const runPromise = (async () => {
    const state = loadOrganizerState();
    const prevSeq = force ? 0 : Number(state.sessions[sessionId]?.lastSeq || 0);
    const sourceEvents = Array.isArray(events) && events.length > 0
      ? events
      : readEventsFromSessionFile(sessionId);

    const { turns, maxSeq } = extractDialogTurnsFromEvents(sourceEvents, prevSeq);
    if (turns.length === 0) {
      return { skipped: true, reason: "no_new_turns", lastSeq: prevSeq };
    }

    // Process in chunks of up to 16 messages so long backfills stay fast & accurate
    const CHUNK_SIZE = 16;
    let totalCreated = 0;
    let totalUpdated = 0;
    let lastTopicCount = loadContextMap().topics.length;

    for (let i = 0; i < turns.length; i += CHUNK_SIZE) {
      const chunk = turns.slice(i, i + CHUNK_SIZE);
      const chunkMaxSeq = chunk[chunk.length - 1].seq;

      const currentDossiers = listDossiers("all").slice(0, 20).map((d) => ({
        id: d.id,
        title: d.title,
        status: d.status,
        summary: d.summary,
      }));
      const currentTopics = loadContextMap().topics.slice(0, 15).map((t) => ({
        key: t.key,
        title: t.title,
        status: t.status,
        summary: t.summary,
      }));

      const transcript = chunk
        .map((t) => `[${t.role}${t.time ? ` ${t.time}` : ""}] ${t.text}`)
        .join("\n");

      const systemPrompt = `你是后台「对话整理与任务追踪引擎」。请阅读新增对话片段，对比现有活动列表与话题索引，输出严格 JSON（不要 markdown 说明）：
{
  "activities": {
    "create": [{ "title": "简短标题(<=18字)", "status": "active|running|needs_attention|completed", "attentionReason": "若为needs_attention填简短原因，否则空字符串", "summary": "一句客观进展或结论(<=60字)", "lifecycle": "ephemeral|persistent" }],
    "update": [{ "id": "已有任务id", "status": "active|running|needs_attention|completed", "attentionReason": "", "summary": "最新一句进展或结论", "notes": "可选补充细节" }]
  },
  "topics": [{ "key": "英文或中文短slug", "title": "话题名称(<=20字)", "summary": "压缩后的关键事实、决定与待办(<=120字)", "keywords": ["关键词1","关键词2","关键词3"], "status": "open|resolved" }],
  "preferences": ["长期有效的用户个人背景、设备环境或明确偏好（非闲聊情绪）"]
}

严格规则（请把「活动任务」和「话题记忆」严格区分）：
1. activities（右侧任务板）必须极其克制：只记录真正可执行的工程/代码/排查/调研/核对/选型/文件处理/明确待办或提醒事项。
   - 纯闲聊、情感聊天、打招呼、历史/科普/观点类纯问答讨论 -> 绝对不要放进 activities（activities.create 必须为空 []），只能放进 topics！
2. 若对话属于已有 activity 的后续，必须放进 activities.update（用原 id），绝不重复 create。
3. 当任务需要用户确认、补充信息或做决定时，设 status="needs_attention" 并写清 attentionReason；已完成后设 status="completed" 并写一句结果摘要。
4. topics（长对话上下文关联索引）：把有信息量的讨论、问答结论、技术方案、生活事项都浓缩成简洁话题节点（含关键词），方便后续跨几十上百轮对话时按需自动关联召回；仅跳过纯“你好/嗯/测试”无信息量寒暄。
5. 若本片段没有任何值得记录的新内容，所有数组返回空 []。`;

      const userPrompt = `现有活动列表:\n${JSON.stringify(currentDossiers)}\n\n已有话题索引:\n${JSON.stringify(currentTopics)}\n\n新增对话片段:\n${transcript}`;

      const patch = await callOrganizerLlm([
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ]);

      const applied = applyOrganizerPatch(patch, sessionId);
      totalCreated += applied.createdCount;
      totalUpdated += applied.updatedCount;
      lastTopicCount = applied.topicCount;

      state.sessions[sessionId] = {
        lastSeq: chunkMaxSeq,
        updatedAt: new Date().toISOString(),
        turnsProcessed: Number(state.sessions[sessionId]?.turnsProcessed || 0) + chunk.length,
      };
      state.lastRunAt = new Date().toISOString();
      state.lastError = null;
      saveOrganizerState(state);
    }

    // Advance seq watermark to true maxSeq (including non-text events)
    state.sessions[sessionId] = {
      ...(state.sessions[sessionId] || {}),
      lastSeq: Math.max(Number(state.sessions[sessionId]?.lastSeq || 0), maxSeq),
      updatedAt: new Date().toISOString(),
    };
    saveOrganizerState(state);

    return {
      skipped: false,
      turnsProcessed: turns.length,
      createdCount: totalCreated,
      updatedCount: totalUpdated,
      topicCount: lastTopicCount,
      lastSeq: state.sessions[sessionId].lastSeq,
    };
  })()
    .catch((err) => {
      const state = loadOrganizerState();
      state.lastError = String(err?.message || err);
      state.lastRunAt = new Date().toISOString();
      saveOrganizerState(state);
      console.warn(`[dsh-dossier-manager] Organizer failed open: ${state.lastError}`);
      return { skipped: true, error: state.lastError };
    })
    .finally(() => {
      inFlightBySession.delete(sessionId);
    });

  inFlightBySession.set(sessionId, runPromise);
  return runPromise;
}
