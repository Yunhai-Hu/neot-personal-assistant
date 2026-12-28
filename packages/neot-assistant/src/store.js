import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, extname, join, relative, resolve } from "node:path";

export const DSH_HOME = process.env.DSH_HOME
  || (existsSync("/data/storages") ? "/data" : join(homedir(), ".dsh"));
export const WORKSPACE_ROOT = process.env.NEOT_WORKSPACE_ROOT
  || (existsSync("/workspace") ? "/workspace" : process.cwd());
export const DOSSIER_DATA_DIR = join(DSH_HOME, "dossiers");
export const DOSSIER_INDEX_PATH = join(DOSSIER_DATA_DIR, "index.json");
export const COMPANION_CONFIG_PATH = join(DOSSIER_DATA_DIR, "companion.json");
export const DOSSIER_WORK_ROOT = join(WORKSPACE_ROOT, "dossiers");
export const SCHEDULE_STORAGE_PATH = join(DSH_HOME, "storages", "schedule.json");
export const WORKSPACE_STORAGE_PATH = join(DSH_HOME, "storages", "workspace.json");
export const SESSION_PROJCACHE_DIR = join(DSH_HOME, "storages", "session_projcache", "sessions");

export const VALID_STATUSES = [
  "needs_attention",
  "running",
  "active",
  "completed",
  "ready_to_clean",
];

const STATUS_RANK = {
  needs_attention: 0,
  running: 1,
  active: 2,
  completed: 3,
  ready_to_clean: 4,
};

export const DEFAULT_COMPANION_COLORS = {
  band: "#7FA893",
  accent: "#527563",
  aura: "#7EA893",
  userBubble: "#4F695B",
};

function normalizeHex(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const t = raw.trim();
  const m6 = /^#?([0-9a-f]{6})$/i.exec(t);
  if (m6) return "#" + m6[1].toUpperCase();
  const m3 = /^#?([0-9a-f]{3})$/i.exec(t);
  if (m3) return "#" + m3[1].split("").map((c) => c + c).join("").toUpperCase();
  return fallback;
}

export function scaleHex(hex, factor) {
  const n = normalizeHex(hex, "#7FA893");
  const r = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(1, 3), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(3, 5), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(n.slice(5, 7), 16) * factor)));
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const DEFAULT_COMPANION_CONFIG = {
  name: "Neot",
  colors: { ...DEFAULT_COMPANION_COLORS },
  persona: "",
  customInstructions: "",
  autoResumeMainThread: true,
  primarySessionId: "",
  autoTrackTasks: true,
  injectTaskBoard: true,
  memoryEnabled: true,
  memoryBudgetChars: 2400,
  memoryMinScore: 1.5,
};

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".venv",
  "venv",
  "__pycache__",
  ".next",
  ".cache",
  "dist",
  ".DS_Store",
]);

export function ensureDirs() {
  mkdirSync(DOSSIER_DATA_DIR, { recursive: true });
  mkdirSync(DOSSIER_WORK_ROOT, { recursive: true });
}

export function loadIndex() {
  ensureDirs();
  if (!existsSync(DOSSIER_INDEX_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(DOSSIER_INDEX_PATH, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveIndex(items) {
  ensureDirs();
  writeFileSync(DOSSIER_INDEX_PATH, JSON.stringify(items, null, 2), "utf8");
}

export function getCompanionConfig() {
  ensureDirs();
  if (!existsSync(COMPANION_CONFIG_PATH)) {
    return { ...DEFAULT_COMPANION_CONFIG };
  }
  try {
    const parsed = JSON.parse(readFileSync(COMPANION_CONFIG_PATH, "utf8"));
    return normalizeCompanionConfig(parsed);
  } catch {
    return { ...DEFAULT_COMPANION_CONFIG };
  }
}

function normalizeCompanionConfig(input) {
  const src = input && typeof input === "object" ? input : {};
  const name = typeof src.name === "string" && src.name.trim()
    ? src.name.trim().slice(0, 32)
    : DEFAULT_COMPANION_CONFIG.name;
  const persona = typeof src.persona === "string" ? src.persona.trim().slice(0, 800) : "";
  const customInstructions = typeof src.customInstructions === "string"
    ? src.customInstructions.trim().slice(0, 2000)
    : "";
  const budgetRaw = Number(src.memoryBudgetChars);
  const memoryBudgetChars = Number.isFinite(budgetRaw)
    ? Math.max(600, Math.min(8000, Math.round(budgetRaw)))
    : DEFAULT_COMPANION_CONFIG.memoryBudgetChars;
  const scoreRaw = Number(src.memoryMinScore);
  const memoryMinScore = Number.isFinite(scoreRaw)
    ? Math.max(0, Math.min(10, Math.round(scoreRaw * 10) / 10))
    : DEFAULT_COMPANION_CONFIG.memoryMinScore;
  const primarySessionId = typeof src.primarySessionId === "string"
    ? src.primarySessionId.trim().slice(0, 128)
    : "";
  const rawCol = src.colors && typeof src.colors === "object" ? src.colors : {};
  const colors = {
    band: normalizeHex(rawCol.band, DEFAULT_COMPANION_COLORS.band),
    accent: normalizeHex(rawCol.accent, DEFAULT_COMPANION_COLORS.accent),
    aura: normalizeHex(rawCol.aura, normalizeHex(rawCol.band, DEFAULT_COMPANION_COLORS.aura)),
    userBubble: normalizeHex(rawCol.userBubble, DEFAULT_COMPANION_COLORS.userBubble),
  };
  return {
    name,
    colors,
    persona,
    customInstructions,
    autoResumeMainThread: src.autoResumeMainThread !== false,
    primarySessionId,
    autoTrackTasks: src.autoTrackTasks !== false,
    injectTaskBoard: src.injectTaskBoard !== false,
    memoryEnabled: src.memoryEnabled !== false,
    memoryBudgetChars,
    memoryMinScore,
  };
}

export function saveCompanionConfig(patch) {
  const merged = normalizeCompanionConfig({ ...getCompanionConfig(), ...(patch || {}) });
  ensureDirs();
  writeFileSync(COMPANION_CONFIG_PATH, JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

function slugify(text) {
  const ascii = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const ts = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6);
  return `${ts}-${ascii || "task"}-${rand}`;
}

export function dirStats(dirPath) {
  if (!dirPath || !existsSync(dirPath)) return { files: 0, bytes: 0, exists: false };
  let files = 0;
  let bytes = 0;
  const stack = [dirPath];
  while (stack.length > 0 && files < 2000) {
    const cur = stack.pop();
    let entries;
    try { entries = readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (IGNORED_DIRS.has(e.name)) continue;
      const full = join(cur, e.name);
      if (e.isDirectory()) {
        stack.push(full);
      } else {
        files++;
        try { bytes += statSync(full).size; } catch {}
      }
    }
  }
  return { files, bytes, exists: true };
}

function writeDossierMarkdown(item) {
  if (!item.managedDir || !existsSync(item.path)) return;
  const md = [
    `# ${item.title}`,
    "",
    `- **ID**: \`${item.id}\``,
    `- **Lifecycle**: \`${item.lifecycle}\` (TTL: ${item.ttlHours}h)`,
    `- **Status**: \`${item.status}\``,
    ...(item.attentionReason ? [`- **Attention**: ${item.attentionReason}`] : []),
    `- **Created**: ${item.createdAt}`,
    `- **Updated**: ${item.updatedAt}`,
    "",
    "## Summary",
    item.summary || "(none)",
    "",
    "## Notes",
    item.notes || "(none)",
    "",
  ].join("\n");
  try { writeFileSync(join(item.path, "DOSSIER.md"), md, "utf8"); } catch {}
}

function isSafeManagedPath(p) {
  if (!p) return false;
  const abs = resolve(p);
  const root = resolve(DOSSIER_WORK_ROOT);
  return abs.startsWith(root + "/") && abs !== root;
}

export function createDossier({
  title,
  summary = "",
  notes = "",
  status = "active",
  attentionReason = "",
  lifecycle = "ephemeral",
  ttlHours = 24,
  existingPath = "",
  sessionId = "",
}) {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) throw new Error("title is required");

  const items = loadIndex();
  const id = slugify(cleanTitle);
  const now = new Date().toISOString();
  let targetPath = join(DOSSIER_WORK_ROOT, id);
  let managedDir = true;

  if (existingPath && String(existingPath).trim()) {
    const resolved = resolve(String(existingPath).trim());
    if (!existsSync(resolved)) {
      throw new Error(`existingPath does not exist: ${resolved}`);
    }
    targetPath = resolved;
    managedDir = false;
  } else {
    mkdirSync(targetPath, { recursive: true });
  }

  const normalizedStatus = VALID_STATUSES.includes(status) ? status : "active";
  const record = {
    id,
    title: cleanTitle,
    lifecycle: lifecycle === "persistent" ? "persistent" : "ephemeral",
    status: normalizedStatus,
    attentionReason: String(attentionReason || "").trim(),
    path: targetPath,
    managedDir,
    sessionId: String(sessionId || "").trim(),
    summary: String(summary || "").trim(),
    notes: String(notes || "").trim(),
    ttlHours: Number(ttlHours) > 0 ? Number(ttlHours) : 24,
    createdAt: now,
    updatedAt: now,
    completedAt: (normalizedStatus === "completed" || normalizedStatus === "ready_to_clean") ? now : null,
    history: [{ at: now, status: normalizedStatus, text: String(summary || "已创建任务").trim() }],
  };
  items.unshift(record);
  saveIndex(items);
  writeDossierMarkdown(record);
  return record;
}

export function listDossiers(statusFilter = "all") {
  const items = loadIndex();
  const filtered = statusFilter && statusFilter !== "all"
    ? items.filter((i) => {
      if (statusFilter === "in_progress") {
        return i.status === "needs_attention" || i.status === "running" || i.status === "active";
      }
      if (statusFilter === "done") {
        return i.status === "completed" || i.status === "ready_to_clean";
      }
      return i.status === statusFilter;
    })
    : items;

  return filtered
    .map((item) => {
      const st = dirStats(item.path);
      return {
        attentionReason: "",
        history: [],
        ...item,
        files: st.files,
        bytes: st.bytes,
        dirExists: st.exists,
      };
    })
    .sort((a, b) => {
      const ra = STATUS_RANK[a.status] ?? 9;
      const rb = STATUS_RANK[b.status] ?? 9;
      if (ra !== rb) return ra - rb;
      return Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0);
    });
}

export function updateDossier({ id, title, status, attentionReason, summary, notes, lifecycle, milestoneTitle, milestoneDetail, machineId, workspaceId, subSessionId, workspacePath, clientTier }) {
  const items = loadIndex();
  const idx = items.findIndex((i) => i.id === id);
  if (idx < 0) throw new Error(`Dossier not found: ${id}`);
  const item = items[idx];
  const now = new Date().toISOString();
  const prevStatus = item.status;

  if (typeof title === "string" && title.trim()) {
    item.title = title.trim();
  }
  if (status && VALID_STATUSES.includes(status)) {
    item.status = status;
    if (status === "completed" || status === "ready_to_clean") {
      item.completedAt = item.completedAt || now;
      if (typeof attentionReason !== "string") item.attentionReason = "";
    } else {
      item.completedAt = null;
      if (status !== "needs_attention" && typeof attentionReason !== "string") {
        item.attentionReason = "";
      }
    }
  }
  if (typeof attentionReason === "string") item.attentionReason = attentionReason.trim();
  if (typeof summary === "string") item.summary = summary.trim();
  if (typeof notes === "string") item.notes = notes.trim();
  if (lifecycle && ["ephemeral", "persistent"].includes(lifecycle)) {
    item.lifecycle = lifecycle;
  }
  if (typeof machineId === "string" && machineId.trim()) item.machineId = machineId.trim();
  if (typeof workspaceId === "string" && workspaceId.trim()) item.workspaceId = workspaceId.trim();
  if (typeof subSessionId === "string" && subSessionId.trim()) item.subSessionId = subSessionId.trim();
  if (typeof workspacePath === "string" && workspacePath.trim()) item.workspacePath = workspacePath.trim();
  if (typeof clientTier === "string" && clientTier.trim()) item.clientTier = clientTier.trim();

  item.updatedAt = now;
  if (!Array.isArray(item.history)) item.history = [];
  const mTitle = typeof milestoneTitle === "string" ? milestoneTitle.trim() : "";
  const mDetail = typeof milestoneDetail === "string" ? milestoneDetail.trim() : "";
  const rawText = (typeof summary === "string" && summary.trim())
    || (typeof attentionReason === "string" && attentionReason.trim())
    || (mTitle ? (mDetail ? `${mTitle}：${mDetail}` : mTitle) : "")
    || (item.status !== prevStatus ? `状态更新为 ${item.status}` : "");

  if (rawText) {
    const prev = item.history[0];
    const norm = (v) => String(v || "").replace(/\*\*/g, "").trim();
    if (prev && norm(prev.text) === norm(rawText)) {
      prev.at = now;
      prev.status = item.status;
      if (mTitle) prev.title = mTitle;
      if (mDetail) prev.detail = mDetail;
    } else {
      const entry = { at: now, status: item.status, text: rawText };
      if (mTitle) entry.title = mTitle;
      if (mDetail) entry.detail = mDetail;
      item.history.unshift(entry);
    }
  }
  if (item.history.length > 40) item.history = item.history.slice(0, 40);

  saveIndex(items);
  writeDossierMarkdown(item);
  return item;
}

export function destroyDossier(id) {
  const items = loadIndex();
  const idx = items.findIndex((i) => i.id === id);
  if (idx < 0) throw new Error(`Dossier not found: ${id}`);
  const [removed] = items.splice(idx, 1);
  let freedBytes = 0;
  let removedDir = false;

  if (removed.managedDir && isSafeManagedPath(removed.path) && existsSync(removed.path)) {
    freedBytes = dirStats(removed.path).bytes;
    rmSync(removed.path, { recursive: true, force: true });
    removedDir = true;
  }
  saveIndex(items);
  return { id: removed.id, title: removed.title, removedDir, freedBytes };
}

export function gcDossiers(forceAllReady = false) {
  const items = loadIndex();
  const nowMs = Date.now();
  const destroyed = [];
  const kept = [];

  for (const item of items) {
    const isEphemeral = item.lifecycle === "ephemeral";
    const isCleanableStatus = item.status === "ready_to_clean" || item.status === "completed";
    const completedAtMs = item.completedAt
      ? Date.parse(item.completedAt)
      : Date.parse(item.updatedAt || item.createdAt);
    const ageHours = (nowMs - completedAtMs) / 3600000;
    const expired = isEphemeral && isCleanableStatus && (forceAllReady || ageHours >= (item.ttlHours || 24));

    if (expired) {
      let freedBytes = 0;
      let removedDir = false;
      if (item.managedDir && isSafeManagedPath(item.path) && existsSync(item.path)) {
        freedBytes = dirStats(item.path).bytes;
        rmSync(item.path, { recursive: true, force: true });
        removedDir = true;
      }
      destroyed.push({ id: item.id, title: item.title, removedDir, freedBytes });
    } else {
      kept.push(item);
    }
  }
  if (destroyed.length > 0) saveIndex(kept);
  return destroyed;
}

export function listScheduledActivities() {
  if (!existsSync(SCHEDULE_STORAGE_PATH)) return [];
  try {
    const raw = JSON.parse(readFileSync(SCHEDULE_STORAGE_PATH, "utf8"));
    const tasks = raw?.tables?.tasks;
    if (!tasks || typeof tasks !== "object") return [];
    return Object.values(tasks)
      .map((entry) => {
        const rec = entry?.record || {};
        const statusRaw = String(entry?.status || "ended");
        const isDone = statusRaw === "ended" || statusRaw === "cancelled" || statusRaw === "completed";
        return {
          id: String(rec.id || ""),
          title: String(rec.title || rec.prompt || "定时提醒").trim(),
          summary: String(rec.prompt || "").trim(),
          status: isDone ? "completed" : "active",
          rawStatus: statusRaw,
          scheduledAt: rec.scheduledAt || entry?.updatedAt || entry?.createdAt || null,
          updatedAt: entry?.updatedAt || entry?.createdAt || null,
          kind: "schedule",
        };
      })
      .filter((x) => x.id)
      .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0))
      .slice(0, 15);
  } catch {
    return [];
  }
}

function collectFilesInDir(rootDir, { maxFiles = 120, maxDepth = 4, groupName = "", groupId = "" } = {}) {
  if (!rootDir || !existsSync(rootDir)) return [];
  const results = [];
  const queue = [{ dir: rootDir, depth: 0 }];
  while (queue.length > 0 && results.length < maxFiles) {
    const { dir, depth } = queue.shift();
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (results.length >= maxFiles) break;
      if (IGNORED_DIRS.has(e.name)) continue;
      if (depth === 0 && e.name.startsWith(".")) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < maxDepth) queue.push({ dir: full, depth: depth + 1 });
      } else {
        try {
          const st = statSync(full);
          results.push({
            name: e.name,
            ext: extname(e.name).toLowerCase(),
            path: full,
            relPath: relative(rootDir, full),
            size: st.size,
            mtime: st.mtime.toISOString(),
            groupName,
            groupId,
          });
        } catch {}
      }
    }
  }
  return results;
}

export function listFiles(scope = "dossiers") {
  ensureDirs();
  if (scope === "workspace") {
    const items = collectFilesInDir(WORKSPACE_ROOT, {
      maxFiles: 120,
      maxDepth: 3,
      groupName: "工作区",
      groupId: "workspace",
    });
    items.sort((a, b) => Date.parse(b.mtime) - Date.parse(a.mtime));
    return items;
  }

  const dossiers = listDossiers("all");
  const all = [];
  const seen = new Set();
  for (const d of dossiers) {
    if (!d.path || !existsSync(d.path)) continue;
    const files = collectFilesInDir(d.path, {
      maxFiles: 40,
      maxDepth: 3,
      groupName: d.title,
      groupId: d.id,
    });
    for (const f of files) {
      if (seen.has(f.path)) continue;
      seen.add(f.path);
      all.push(f);
    }
  }
  // Also include any untracked directories inside /workspace/dossiers
  const direct = collectFilesInDir(DOSSIER_WORK_ROOT, {
    maxFiles: 60,
    maxDepth: 3,
    groupName: "归档目录",
    groupId: "dossiers-root",
  });
  for (const f of direct) {
    if (seen.has(f.path)) continue;
    seen.add(f.path);
    all.push(f);
  }
  all.sort((a, b) => Date.parse(b.mtime) - Date.parse(a.mtime));
  return all.slice(0, 150);
}

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp",
  ".pdf", ".zip", ".gz", ".tar", ".zst", ".7z", ".rar",
  ".mp3", ".wav", ".ogg", ".mp4", ".mov", ".webm",
  ".woff", ".woff2", ".ttf", ".otf", ".so", ".bin", ".exe", ".pt", ".safetensors",
]);

function isPathAllowedForRead(absPath) {
  const wsRoot = resolve(WORKSPACE_ROOT);
  if (absPath === wsRoot || absPath.startsWith(wsRoot + "/")) return true;
  const dossiers = loadIndex();
  for (const d of dossiers) {
    if (!d.path) continue;
    const dp = resolve(d.path);
    if (absPath === dp || absPath.startsWith(dp + "/")) return true;
  }
  return false;
}

export function readFilePreview(rawPath) {
  if (!rawPath || typeof rawPath !== "string") throw new Error("path is required");
  const abs = resolve(rawPath);
  if (!isPathAllowedForRead(abs)) throw new Error("Access denied");
  if (!existsSync(abs)) throw new Error("File not found");
  const st = statSync(abs);
  if (!st.isFile()) throw new Error("Not a file");
  const ext = extname(abs).toLowerCase();
  if (BINARY_EXTS.has(ext)) {
    return {
      path: abs,
      name: basename(abs),
      size: st.size,
      mtime: st.mtime.toISOString(),
      binary: true,
      truncated: false,
      content: "",
    };
  }
  const MAX_BYTES = 48 * 1024;
  const buf = readFileSync(abs);
  const slice = buf.length > MAX_BYTES ? buf.subarray(0, MAX_BYTES) : buf;
  return {
    path: abs,
    name: basename(abs),
    size: st.size,
    mtime: st.mtime.toISOString(),
    binary: false,
    truncated: buf.length > MAX_BYTES,
    content: slice.toString("utf8"),
  };
}

function clip(s, n) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

/**
 * Build a compact, deduplicatable live companion & task-board snapshot for model context.
 * Returns { text, digest } or null when nothing needs to be injected.
 */
export function buildCompanionContextSnapshot() {
  const cfg = getCompanionConfig();
  const lines = [];

  const col = cfg.colors || DEFAULT_COMPANION_COLORS;
  lines.push(`Identity: Your display name is "${cfg.name || "Neot"}" (shown under your living emblem). Current colors: band=${col.band}, accent=${col.accent}, userBubble=${col.userBubble}. You can customize your own name, persona, and visual colors anytime using the companion_customize tool.`);
  if (cfg.persona) {
    lines.push(`Persona & style: ${clip(cfg.persona, 400)}`);
  }
  if (cfg.customInstructions) {
    lines.push(`User custom directives:\n${cfg.customInstructions.slice(0, 900)}`);
  }

  if (cfg.injectTaskBoard) {
    const dossiers = listDossiers("all");
    const inProgress = dossiers.filter(
      (d) => d.status === "needs_attention" || d.status === "running" || d.status === "active",
    );
    const done = dossiers
      .filter((d) => d.status === "completed" || d.status === "ready_to_clean")
      .slice(0, 3);
    const activeSchedules = listScheduledActivities()
      .filter((s) => s.status === "active")
      .slice(0, 4);

    if (inProgress.length > 0 || done.length > 0 || activeSchedules.length > 0) {
      lines.push("Live Activity Board (visible to user in right-side panel):");
      if (inProgress.length > 0) {
        lines.push("In Progress:");
        for (const d of inProgress.slice(0, 8)) {
          const flag = d.status === "needs_attention"
            ? `needs_attention${d.attentionReason ? `: ${clip(d.attentionReason, 80)}` : ""}`
            : d.status;
          const sum = d.summary ? ` — ${clip(d.summary, 110)}` : "";
          lines.push(`- [${flag}] ${d.title} (id=${d.id}, dir=${d.path})${sum}`);
        }
      }
      if (activeSchedules.length > 0) {
        lines.push("Scheduled Reminders:");
        for (const s of activeSchedules) {
          lines.push(`- [scheduled] ${s.title}${s.scheduledAt ? ` @ ${s.scheduledAt}` : ""}`);
        }
      }
      if (done.length > 0) {
        lines.push("Recently Completed:");
        for (const d of done) {
          const sum = d.summary ? ` — ${clip(d.summary, 90)}` : "";
          lines.push(`- [completed] ${d.title} (id=${d.id})${sum}`);
        }
      }
    }
  }

  if (lines.length === 0) return null;

  const responsivenessRule =
    "\nResponsiveness & Progress Continuity (IMPORTANT): Never leave the user waiting in silence during multi-step or tool-heavy work. Before running slow tools or dispatching a sub-session, first give a brief, natural 1-sentence acknowledgement explaining what you are about to check or do; share concise milestone updates if a task takes a while, then deliver a clear final answer.";

  const footer = cfg.autoTrackTasks
    ? `\nKeep this Activity Board accurate via dossier_create / dossier_update (use status='running', 'needs_attention' when waiting for user confirmation/input, or 'completed' with a crisp 1-line summary).${responsivenessRule}`
    : responsivenessRule;

  const text = `<neot_companion_context>\n${lines.join("\n")}${footer}\n</neot_companion_context>`;
  const digest = createHash("sha256").update(text).digest("hex").slice(0, 16);
  return { text, digest };
}

/**
 * Resolve the user's continuous main conversation thread (non-blank, non-archived)
 * so opening /ai/ boots directly into the active thread instead of a blank New Session.
 */
export function resolvePrimarySessionBoot() {
  const cfg = getCompanionConfig();
  const archivedSet = new Set();
  const workspaceSessionOrder = new Set();

  if (existsSync(WORKSPACE_STORAGE_PATH)) {
    try {
      const ws = JSON.parse(readFileSync(WORKSPACE_STORAGE_PATH, "utf8"));
      for (const id of ws?.global?.archivedSessionIds || []) archivedSet.add(String(id));
      const tables = ws?.tables?.workspaces || {};
      for (const w of Object.values(tables)) {
        if (w && Array.isArray(w.sessionIds)) {
          for (const id of w.sessionIds) workspaceSessionOrder.add(String(id));
        }
      }
    } catch {}
  }

  const blankIds = [];
  const candidates = [];

  if (existsSync(SESSION_PROJCACHE_DIR)) {
    let files = [];
    try { files = readdirSync(SESSION_PROJCACHE_DIR); } catch {}
    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      const sid = file.slice(0, -5);
      const full = join(SESSION_PROJCACHE_DIR, file);
      try {
        const st = statSync(full);
        const parsed = JSON.parse(readFileSync(full, "utf8"));
        const rows = parsed?.record?.rows || {};
        const tb = rows?.turnBoundary?.val || {};
        const meta = rows?.sessionListMetadata?.val || {};
        const title = String(rows?.title?.val || "").trim();
        const lastTurn = Number(tb.lastTurn || 0);
        const isBlank = meta.blank === true || lastTurn <= 0;

        if (isBlank) {
          blankIds.push(sid);
          continue;
        }
        if (archivedSet.has(sid)) continue;
        // Prefer sessions belonging to a known workspace
        const inWorkspace = workspaceSessionOrder.size === 0 || workspaceSessionOrder.has(sid);
        const lastPromptAt = Number(meta.lastPromptAt || 0);
        candidates.push({
          id: sid,
          title,
          lastTurn,
          lastPromptAt,
          mtimeMs: st.mtimeMs,
          inWorkspace,
        });
      } catch {}
    }
  }

  candidates.sort((a, b) => {
    if (a.inWorkspace !== b.inWorkspace) return a.inWorkspace ? -1 : 1;
    const ta = a.lastPromptAt || a.mtimeMs;
    const tb = b.lastPromptAt || b.mtimeMs;
    return tb - ta;
  });

  let primary = null;
  if (cfg.primarySessionId) {
    primary = candidates.find((c) => c.id === cfg.primarySessionId) || null;
  }
  if (!primary && candidates.length > 0) {
    primary = candidates[0];
    // Auto-pin the canonical single primary conversation so desktop & mobile always share one continuous thread
    try {
      saveCompanionConfig({ primarySessionId: primary.id });
    } catch {}
  }

  return {
    autoResume: cfg.autoResumeMainThread !== false,
    pinnedSessionId: primary ? primary.id : (cfg.primarySessionId || ""),
    primarySessionId: primary ? primary.id : "",
    primaryTitle: primary ? primary.title : "",
    blankIds,
    nonBlankIds: candidates.map((c) => c.id),
    archivedIds: Array.from(archivedSet),
  };
}

/**
 * List recent non-blank, non-archived sessions for the `#` quick-reference picker.
 */
export function listMentionSessions(limit = 20) {
  const boot = resolvePrimarySessionBoot();
  const archivedSet = new Set(boot.archivedIds || []);
  const out = [];
  if (!existsSync(SESSION_PROJCACHE_DIR)) return out;
  let files = [];
  try { files = readdirSync(SESSION_PROJCACHE_DIR); } catch {}
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    const sid = file.slice(0, -5);
    if (archivedSet.has(sid)) continue;
    const full = join(SESSION_PROJCACHE_DIR, file);
    try {
      const st = statSync(full);
      const parsed = JSON.parse(readFileSync(full, "utf8"));
      const rows = parsed?.record?.rows || {};
      const tb = rows?.turnBoundary?.val || {};
      const meta = rows?.sessionListMetadata?.val || {};
      const title = String(rows?.title?.val || "").trim();
      const lastTurn = Number(tb.lastTurn || 0);
      if (meta.blank === true || lastTurn <= 0) continue;
      out.push({
        id: sid,
        title: title || sid.slice(0, 18),
        lastTurn,
        updatedAt: new Date(Number(meta.lastPromptAt || 0) || st.mtimeMs).toISOString(),
        isPrimary: sid === boot.primarySessionId,
      });
    } catch {}
  }
  out.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return out.slice(0, limit);
}

/**
 * Resolve explicit `#任务[...]`, `#话题[...]`, `#会话[...]`, `#文件[...]` references
 * inserted via the `#` composer menu so the model gets exact grounded context.
 */
export function resolveExplicitHashReferences(text, ctxMap = { topics: [] }) {
  const raw = String(text || "");
  if (!raw.includes("#")) return "";
  const matches = [...raw.matchAll(/#(任务|话题|会话|文件)\[([^\]]{1,120})\]/g)];
  if (matches.length === 0) return "";

  const dossiers = listDossiers("all");
  const schedules = listScheduledActivities();
  const topics = Array.isArray(ctxMap?.topics) ? ctxMap.topics : [];
  const sessions = listMentionSessions(30);
  const lines = [];
  const seen = new Set();

  for (const m of matches.slice(0, 6)) {
    const kind = m[1];
    const target = m[2].trim();
    const key = `${kind}:${target}`;
    if (!target || seen.has(key)) continue;
    seen.add(key);

    if (kind === "任务") {
      const d = dossiers.find((x) => x.title === target || x.id === target || x.title.includes(target));
      if (d) {
        lines.push(`- [任务] ${d.title} (id=${d.id}, status=${d.status}, dir=${d.path}): ${clip(d.summary || d.notes || "", 260)}`);
        continue;
      }
      const s = schedules.find((x) => x.title === target || x.title.includes(target));
      if (s) {
        lines.push(`- [定时任务] ${s.title} (status=${s.status}${s.scheduledAt ? `, @ ${s.scheduledAt}` : ""}): ${clip(s.summary || "", 200)}`);
      }
    } else if (kind === "话题") {
      const t = topics.find((x) => x.title === target || x.key === target || x.title.includes(target));
      if (t) {
        lines.push(`- [历史话题] ${t.title} (${t.status}): ${clip(t.summary || "", 320)}`);
      }
    } else if (kind === "会话") {
      const s = sessions.find((x) => x.title === target || x.id === target || x.title.includes(target));
      if (s) {
        lines.push(`- [关联会话] ${s.title} (sessionId=${s.id}, turns=${s.lastTurn}, updated=${s.updatedAt.slice(0, 16)})`);
      }
    } else if (kind === "文件") {
      try {
        const preview = readFilePreview(target);
        if (preview && !preview.binary && preview.content) {
          lines.push(`- [文件] ${preview.name} (${preview.path}):\n${preview.content.slice(0, 800)}`);
        } else {
          lines.push(`- [文件] ${target}`);
        }
      } catch {
        lines.push(`- [文件] ${target}`);
      }
    }
  }

  if (lines.length === 0) return "";
  return `<neot_explicit_references>\nUser explicitly referenced the following items via #:\n${lines.join("\n")}\n</neot_explicit_references>`;
}
