/**
 * Neot Personal Assistant — Multi-Machine Control Plane
 * ----------------------------------------------------------------------------
 * - Live Machine Registry (built-in local host + outbound-connected Mac/Linux/Win nodes)
 * - Authenticated HTTP Long-Poll Command Bus (zero inbound ports needed on client nodes)
 * - Multi-Machine Task Auto-Scheduler & Isolated Sub-Session / Workspace Router
 * - Primary-Thread Context Continuity (matches active dossiers & resumes sub-sessions)
 */

import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname as osHostname, platform as osPlatform, arch as osArch } from "node:os";
import { join, resolve } from "node:path";
import {
  DOSSIER_DATA_DIR,
  DOSSIER_WORK_ROOT,
  createDossier,
  ensureDirs,
  listDossiers,
  resolvePrimarySessionBoot,
  updateDossier,
} from "./store.js";

const MACHINES_STATE_PATH = join(DOSSIER_DATA_DIR, "machines.json");
const MACHINE_OFFLINE_MS = 45_000;
const LOCAL_MACHINE_ID =
  process.env.NEOT_HOST_MACHINE_ID
  || process.env.NEOT_SERVER_MACHINE_ID
  || "local-host";

const LOCAL_MACHINE_DEF = {
  machineId: LOCAL_MACHINE_ID,
  displayName: process.env.NEOT_HOST_DISPLAY_NAME || "Local Host",
  hostname: osHostname() || "localhost",
  platform: osPlatform(),
  arch: osArch(),
  clientTier: "server",
  role: "primary-host",
  capabilities: (process.env.NEOT_HOST_CAPABILITIES || "shell,files,python,node,long-running").split(",").map(x => x.trim()).filter(Boolean),
  workspaceRoot: DOSSIER_WORK_ROOT,
  local: true,
};

// In-memory runtime state
const machines = new Map();       // machineId -> machine record
const pendingQueues = new Map();  // machineId -> Array<command>
const pollWaiters = new Map();    // machineId -> Array<{ resolve, timer }>
const inflightCommands = new Map(); // commandId -> { resolve, reject, timer, machineId, startedAt }

function loadPersistedMachines() {
  ensureDirs();
  // Always ensure local cloud server node is registered
  machines.set(LOCAL_MACHINE_ID, {
    ...LOCAL_MACHINE_DEF,
    online: true,
    lastSeenAt: new Date().toISOString(),
    lastSeenMs: Date.now(),
  });
  if (!existsSync(MACHINES_STATE_PATH)) return;
  try {
    const saved = JSON.parse(readFileSync(MACHINES_STATE_PATH, "utf8"));
    if (Array.isArray(saved)) {
      for (const m of saved) {
        if (!m?.machineId || m.machineId === LOCAL_MACHINE_ID) continue;
        machines.set(m.machineId, {
          ...m,
          online: false,
          lastSeenMs: m.lastSeenAt ? Date.parse(m.lastSeenAt) || 0 : 0,
        });
      }
    }
  } catch {}
}

function persistMachines() {
  try {
    ensureDirs();
    const list = Array.from(machines.values())
      .filter((m) => m.machineId !== LOCAL_MACHINE_ID)
      .map(({ lastSeenMs: _drop, ...rest }) => rest);
    writeFileSync(MACHINES_STATE_PATH, JSON.stringify(list, null, 2), "utf8");
  } catch {}
}

loadPersistedMachines();

function isMachineOnline(m) {
  if (!m) return false;
  if (m.local || m.machineId === LOCAL_MACHINE_ID) return true;
  if (pollWaiters.get(m.machineId)?.length > 0) return true;
  return (Date.now() - (m.lastSeenMs || 0)) < MACHINE_OFFLINE_MS;
}

export function registerMachine(payload = {}) {
  const machineId = String(payload.machineId || "").trim().replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
  if (!machineId) throw new Error("machineId is required");
  if (machineId === LOCAL_MACHINE_ID) {
    return getMachine(LOCAL_MACHINE_ID);
  }
  const now = Date.now();
  const prev = machines.get(machineId) || {};
  const record = {
    machineId,
    displayName: String(payload.displayName || prev.displayName || machineId).trim().slice(0, 64),
    hostname: String(payload.hostname || prev.hostname || machineId).trim().slice(0, 128),
    platform: String(payload.platform || prev.platform || "unknown").trim().slice(0, 32),
    arch: String(payload.arch || prev.arch || "unknown").trim().slice(0, 32),
    osVersion: String(payload.osVersion || prev.osVersion || "").trim().slice(0, 64),
    clientTier: String(payload.clientTier || prev.clientTier || "desktop").trim().slice(0, 32),
    role: String(payload.role || prev.role || "worker").trim().slice(0, 32),
    capabilities: Array.isArray(payload.capabilities)
      ? payload.capabilities.map((c) => String(c).trim()).filter(Boolean).slice(0, 32)
      : (prev.capabilities || ["shell", "files"]),
    workspaceRoot: String(payload.workspaceRoot || prev.workspaceRoot || "").trim().slice(0, 256),
    local: false,
    online: true,
    lastSeenAt: new Date(now).toISOString(),
    lastSeenMs: now,
  };
  machines.set(machineId, record);
  persistMachines();
  return sanitizeMachine(record);
}

function sanitizeMachine(m) {
  if (!m) return null;
  const activeDossiers = listDossiers("in_progress").filter((d) => d.machineId === m.machineId);
  return {
    machineId: m.machineId,
    displayName: m.displayName,
    hostname: m.hostname,
    platform: m.platform,
    arch: m.arch,
    osVersion: m.osVersion || "",
    clientTier: m.clientTier,
    role: m.role,
    capabilities: m.capabilities || [],
    workspaceRoot: m.workspaceRoot || "",
    local: Boolean(m.local),
    online: isMachineOnline(m),
    lastSeenAt: m.local ? new Date().toISOString() : m.lastSeenAt,
    activeTaskCount: activeDossiers.length,
    activeDossiers: activeDossiers.map((d) => ({
      id: d.id,
      title: d.title,
      status: d.status,
      subSessionId: d.subSessionId || "",
      workspacePath: d.workspacePath || d.path || "",
    })),
  };
}

export function getMachine(machineId) {
  const m = machines.get(machineId);
  return m ? sanitizeMachine(m) : null;
}

export function listMachines() {
  const list = Array.from(machines.values()).map(sanitizeMachine);
  return list.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    if (a.platform === "darwin" && b.platform !== "darwin") return -1;
    if (b.platform === "darwin" && a.platform !== "darwin") return 1;
    return a.machineId.localeCompare(b.machineId);
  });
}

/**
 * Long-poll endpoint for remote machine workers.
 */
export function pollMachineCommands(machineId, waitMs = 20_000, signal = null) {
  const m = machines.get(machineId);
  if (m && !m.local) {
    m.lastSeenMs = Date.now();
    m.lastSeenAt = new Date(m.lastSeenMs).toISOString();
    m.online = true;
  }

  const queue = pendingQueues.get(machineId);
  if (queue && queue.length > 0) {
    const batch = queue.splice(0, 8);
    return Promise.resolve(batch);
  }

  const clampedWait = Math.max(1000, Math.min(25_000, Number(waitMs) || 20_000));
  return new Promise((resolvePromise) => {
    const waiters = pollWaiters.get(machineId) || [];
    const entry = {
      resolve: (cmds) => {
        clearTimeout(entry.timer);
        resolvePromise(cmds);
      },
      timer: null,
    };
    const cleanup = () => {
      const list = pollWaiters.get(machineId);
      if (list) {
        const idx = list.indexOf(entry);
        if (idx >= 0) list.splice(idx, 1);
      }
    };
    entry.timer = setTimeout(() => {
      cleanup();
      const rec = machines.get(machineId);
      if (rec && !rec.local) {
        rec.lastSeenMs = Date.now();
        rec.lastSeenAt = new Date(rec.lastSeenMs).toISOString();
      }
      resolvePromise([]);
    }, clampedWait);

    if (signal) {
      signal.addEventListener("abort", () => {
        clearTimeout(entry.timer);
        cleanup();
        resolvePromise([]);
      }, { once: true });
    }

    waiters.push(entry);
    pollWaiters.set(machineId, waiters);
  });
}

function enqueueForMachine(machineId, cmd) {
  const waiters = pollWaiters.get(machineId);
  if (waiters && waiters.length > 0) {
    const waiter = waiters.shift();
    waiter.resolve([cmd]);
    return;
  }
  const q = pendingQueues.get(machineId) || [];
  q.push(cmd);
  pendingQueues.set(machineId, q);
}

export function submitMachineResult(machineId, payload = {}) {
  const commandId = String(payload.commandId || "").trim();
  const rec = machines.get(machineId);
  if (rec && !rec.local) {
    rec.lastSeenMs = Date.now();
    rec.lastSeenAt = new Date(rec.lastSeenMs).toISOString();
  }
  const waiter = inflightCommands.get(commandId);
  if (!waiter || waiter.machineId !== machineId) {
    return { accepted: false, reason: "unknown_or_expired_command" };
  }
  clearTimeout(waiter.timer);
  inflightCommands.delete(commandId);
  waiter.resolve({
    commandId,
    machineId,
    ok: Boolean(payload.ok),
    exitCode: payload.exitCode ?? (payload.ok ? 0 : 1),
    stdout: typeof payload.stdout === "string" ? payload.stdout : "",
    stderr: typeof payload.stderr === "string" ? payload.stderr : "",
    data: payload.data ?? null,
    error: payload.error || "",
    durationMs: payload.durationMs ?? (Date.now() - waiter.startedAt),
  });
  return { accepted: true, commandId };
}

/**
 * Local host execution fallback.
 */
async function execOnLocalServer({ action = "shell", command = "", cwd = DOSSIER_WORK_ROOT, path: filePath = "", content = "", slug = "", timeoutMs = 30_000 }) {
  const startedAt = Date.now();
  if (action === "ensure_workspace") {
    const safeSlug = String(slug || "task").replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64);
    const dir = join(DOSSIER_WORK_ROOT, safeSlug);
    mkdirSync(dir, { recursive: true });
    return { ok: true, machineId: LOCAL_MACHINE_ID, data: { workspacePath: dir }, stdout: dir, stderr: "", exitCode: 0, durationMs: Date.now() - startedAt };
  }
  if (action === "read_file") {
    const abs = resolve(cwd || DOSSIER_WORK_ROOT, filePath);
    const text = readFileSync(abs, "utf8");
    return { ok: true, machineId: LOCAL_MACHINE_ID, stdout: text.slice(0, 64_000), stderr: "", exitCode: 0, durationMs: Date.now() - startedAt };
  }
  if (action === "write_file") {
    const abs = resolve(cwd || DOSSIER_WORK_ROOT, filePath);
    mkdirSync(resolve(abs, ".."), { recursive: true });
    writeFileSync(abs, String(content ?? ""), "utf8");
    return { ok: true, machineId: LOCAL_MACHINE_ID, stdout: `Wrote ${abs}`, stderr: "", exitCode: 0, durationMs: Date.now() - startedAt };
  }
  if (action === "list_dir") {
    const abs = resolve(cwd || DOSSIER_WORK_ROOT, filePath || ".");
    const entries = readdirSync(abs, { withFileTypes: true }).map((e) => `${e.isDirectory() ? "dir " : "file"} ${e.name}`);
    return { ok: true, machineId: LOCAL_MACHINE_ID, stdout: entries.join("\n"), stderr: "", exitCode: 0, durationMs: Date.now() - startedAt };
  }
  if (action === "sysinfo") {
    return {
      ok: true,
      machineId: LOCAL_MACHINE_ID,
      data: { hostname: osHostname(), platform: osPlatform(), arch: osArch(), workspaceRoot: DOSSIER_WORK_ROOT },
      stdout: `${LOCAL_MACHINE_ID} (${osPlatform()}/${osArch()})`,
      stderr: "",
      exitCode: 0,
      durationMs: Date.now() - startedAt,
    };
  }
  // shell
  return new Promise((resolvePromise) => {
    const safeCwd = cwd && existsSync(cwd) ? cwd : DOSSIER_WORK_ROOT;
    execFile("/bin/bash", ["-lc", String(command || "")], {
      cwd: safeCwd,
      timeout: Math.max(1000, Math.min(120_000, Number(timeoutMs) || 30_000)),
      maxBuffer: 2 * 1024 * 1024,
    }, (err, stdout, stderr) => {
      resolvePromise({
        ok: !err,
        machineId: LOCAL_MACHINE_ID,
        exitCode: err ? (typeof err.code === "number" ? err.code : 1) : 0,
        stdout: String(stdout || "").slice(0, 64_000),
        stderr: String(stderr || "").slice(0, 16_000),
        error: err ? String(err.message || err) : "",
        durationMs: Date.now() - startedAt,
      });
    });
  });
}

/**
 * Execute an action on any registered machine (local host or remote connected nodes).
 */
export async function execOnMachine({
  machineId,
  action = "shell",
  command = "",
  path = "",
  content = "",
  app = "",
  url = "",
  script = "",
  title = "",
  message = "",
  cwd = "",
  slug = "",
  dossierId = "",
  timeoutMs = 30_000,
}) {
  let targetId = String(machineId || "").trim();
  let resolvedCwd = String(cwd || "").trim();

  // If dossierId is given, inherit its bound machineId and isolated workspacePath
  if (dossierId) {
    const dossier = listDossiers("all").find((d) => d.id === dossierId);
    if (dossier) {
      if (!targetId && dossier.machineId) targetId = dossier.machineId;
      if (!resolvedCwd && dossier.workspacePath) resolvedCwd = dossier.workspacePath;
    }
  }

  // Default to online darwin machine for macOS-specific actions, otherwise local cloud server
  if (!targetId) {
    const macActions = new Set(["open_app", "open_url", "reveal_finder", "applescript", "clipboard_get", "clipboard_set", "notify"]);
    if (macActions.has(action)) {
      const mac = listMachines().find((m) => m.online && m.platform === "darwin");
      targetId = mac ? mac.machineId : LOCAL_MACHINE_ID;
    } else {
      targetId = LOCAL_MACHINE_ID;
    }
  }

  if (targetId === LOCAL_MACHINE_ID || targetId === "cloud" || targetId === "server") {
    return execOnLocalServer({ action, command, cwd: resolvedCwd || DOSSIER_WORK_ROOT, path, content, slug, timeoutMs });
  }

  const machine = machines.get(targetId);
  if (!machine) {
    throw new Error(`Machine "${targetId}" is not registered. Online machines: ${listMachines().filter((m) => m.online).map((m) => m.machineId).join(", ")}`);
  }
  if (!isMachineOnline(machine)) {
    throw new Error(`Machine "${targetId}" (${machine.displayName}) is currently offline (last seen ${machine.lastSeenAt || "never"}).`);
  }

  const commandId = `cmd-${randomUUID().slice(0, 12)}`;
  const clampedTimeout = Math.max(2000, Math.min(120_000, Number(timeoutMs) || 30_000));
  const payload = {
    commandId,
    action,
    command,
    path,
    content,
    app,
    url,
    script,
    title,
    message,
    cwd: resolvedCwd,
    slug,
    dossierId,
    timeoutMs: clampedTimeout,
  };

  return new Promise((resolvePromise, rejectPromise) => {
    const timer = setTimeout(() => {
      inflightCommands.delete(commandId);
      const queue = pendingQueues.get(targetId);
      if (queue) pendingQueues.set(targetId, queue.filter(cmd => cmd.commandId !== commandId));
      rejectPromise(new Error(`Machine "${targetId}" timed out after ${clampedTimeout}ms for action "${action}"`));
    }, clampedTimeout + 3000);

    inflightCommands.set(commandId, {
      resolve: resolvePromise,
      reject: rejectPromise,
      timer,
      machineId: targetId,
      startedAt: Date.now(),
    });
    enqueueForMachine(targetId, payload);
  });
}

/**
 * Automatically select the best online machine for a task description.
 */
export function pickMachineForTask(text = "", preferredMachineId = "") {
  const online = listMachines().filter((m) => m.online);
  if (preferredMachineId) {
    const exact = online.find((m) => m.machineId === preferredMachineId || m.hostname === preferredMachineId);
    if (exact) return exact;
  }

  const lower = String(text || "").toLowerCase();
  const macHints = [
    "mac", "macos", "macbook", "finder", "xcode", "swift", "safari", "chrome",
    "剪贴板", "clipboard", "桌面", "desktop", "本地", "本机", "下载目录", "downloads",
    "打开应用", "通知", "备忘录", "日历", "提醒事项", "applescript", "osascript",
    "/applications", "/users/", "homebrew", "brew", "截图", "微信", "音乐",
  ];
  const cloudHints = [
    "gpu", "cuda", "vllm", "docker", "服务器", "云端",
    "部署", "容器", "nginx", "训练", "微调", "爬虫", "定时任务", "everos",
    "linux", "systemd", "后台长跑", "deepseek-harness",
  ];

  let macScore = 0;
  let cloudScore = 0;
  for (const h of macHints) if (lower.includes(h)) macScore += 2;
  for (const h of cloudHints) if (lower.includes(h)) cloudScore += 2;

  const macNode = online.find((m) => m.platform === "darwin");
  const cloudNode = online.find((m) => m.machineId === LOCAL_MACHINE_ID) || online[0];

  if (macScore > cloudScore && macNode) return macNode;
  if (cloudScore > macScore && cloudNode) return cloudNode;
  return cloudNode || macNode || sanitizeMachine(machines.get(LOCAL_MACHINE_ID));
}

/**
 * Find an existing active dossier matching a dossierId or query text.
 */
export function findMatchingDossier(query = "", dossierId = "") {
  const all = listDossiers("all");
  if (dossierId) {
    const exact = all.find((d) => d.id === dossierId);
    if (exact) return exact;
  }
  const clean = String(query || "").toLowerCase().trim();
  if (!clean) return null;

  const tokens = clean
    .replace(/[^\p{L}\p{N}_-]+/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;

  let best = null;
  let bestScore = 0;
  for (const d of all) {
    if (d.status === "ready_to_clean") continue;
    const hay = `${d.title} ${d.summary} ${d.notes} ${d.workspacePath || ""} ${d.machineId || ""}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += d.title.toLowerCase().includes(tok) ? 3 : 1;
    }
    if (d.status === "running" || d.status === "active" || d.status === "needs_attention") {
      score += 0.5;
    }
    if (score > bestScore && score >= 3) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/**
 * Dispatch a task to the optimal machine in an isolated Dossier Sub-Session + Workspace,
 * or continue an existing Dossier's Sub-Session along its full context.
 */
export async function dispatchDossierTask({
  sessionController,
  dossierId = "",
  title = "",
  prompt = "",
  machineId = "",
  workspacePath = "",
  lifecycle = "ephemeral",
  clientTier = "",
}) {
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) throw new Error("prompt is required");

  // 1. Match existing dossier or create a new one
  let dossier = findMatchingDossier(`${title} ${cleanPrompt}`, dossierId);
  let targetMachine = null;

  if (dossier && dossier.machineId && !machineId) {
    targetMachine = getMachine(dossier.machineId);
  }
  if (!targetMachine || !targetMachine.online) {
    targetMachine = pickMachineForTask(`${title} ${cleanPrompt}`, machineId || dossier?.machineId || "");
  }

  const chosenMachineId = targetMachine?.machineId || LOCAL_MACHINE_ID;
  const isNewDossier = !dossier;

  if (!dossier) {
    const cleanTitle = String(title || cleanPrompt.slice(0, 22)).trim();
    dossier = createDossier({
      title: cleanTitle,
      summary: `已分配至 ${targetMachine?.displayName || chosenMachineId} 执行中`,
      status: "running",
      lifecycle,
      machineId: chosenMachineId,
      clientTier,
    });
  }

  // 2. Provision isolated workspace on the target machine if not yet assigned
  let isolatedWorkspace = workspacePath || dossier.workspacePath || "";
  if (!isolatedWorkspace) {
    try {
      const wsRes = await execOnMachine({
        machineId: chosenMachineId,
        action: "ensure_workspace",
        slug: dossier.id,
        timeoutMs: 12_000,
      });
      isolatedWorkspace = wsRes?.data?.workspacePath || wsRes?.stdout?.trim() || dossier.path;
    } catch {
      isolatedWorkspace = dossier.path;
    }
  }

  // 3. Register a REAL visible Workspace in workspaceRegistry + create/reuse isolated dsh sub-session
  let workspaceId = dossier.workspaceId || "";
  let subSessionId = dossier.subSessionId || "";
  let createdSubSession = false;
  let createdWorkspace = false;
  let dispatched = false;
  let dispatchNote = "";

  if (sessionController?.commands) {
    const badge = targetMachine?.platform === "darwin"
      ? "Mac"
      : (targetMachine?.displayName || "Host");
    const workspaceRegistry = sessionController.ctx?.workspaceRegistry;
    if (!workspaceId && workspaceRegistry && dossier.path) {
      try {
        const ws = await workspaceRegistry.create(dossier.path, `[${badge}] ${dossier.title}`);
        if (ws?.id) {
          workspaceId = ws.id;
          createdWorkspace = true;
        }
      } catch (err) {
        console.warn(`[control-plane] workspaceRegistry.create failed open: ${String(err?.message || err)}`);
      }
    }

    if (!subSessionId) {
      const created = await sessionController.commands.create(
        workspaceId
          ? { workspaceId }
          : { cwd: dossier.path || DOSSIER_WORK_ROOT },
      );
      subSessionId = created?.sessionId || created?.session?.id || "";
      createdSubSession = Boolean(subSessionId);
      if (subSessionId) {
        try {
          await sessionController.commands.rename({
            sessionId: subSessionId,
            title: `[${badge}] ${dossier.title}`,
          });
        } catch {}
      }
    }

    // Persist routing binding on dossier BEFORE prompting so sub-session & UI can see it
    dossier = updateDossier({
      id: dossier.id,
      status: "running",
      machineId: chosenMachineId,
      workspaceId,
      subSessionId,
      workspacePath: isolatedWorkspace,
      summary: createdSubSession
        ? `已在 ${targetMachine?.displayName || chosenMachineId} 创建独立工作区与子会话`
        : `正在 ${targetMachine?.displayName || chosenMachineId} 沿原上下文继续处理`,
    });

    if (subSessionId) {
      const machineDirective = chosenMachineId === LOCAL_MACHINE_ID
        ? `[Control Plane Route] Dossier: ${dossier.id} ("${dossier.title}") | Machine: ${chosenMachineId} (${targetMachine?.displayName}) | Isolated Workspace: ${isolatedWorkspace}\nWork inside this isolated workspace and call dossier_update(id="${dossier.id}", ...) as you make progress or complete.`
        : `[Control Plane Route] Dossier: ${dossier.id} ("${dossier.title}") | Target Machine: ${chosenMachineId} (${targetMachine?.displayName}, ${targetMachine?.platform}) | Isolated Mac Workspace: ${isolatedWorkspace}\nIMPORTANT: Execute all local macOS commands, file operations, and app controls on "${chosenMachineId}" using the machine_exec tool with machineId="${chosenMachineId}" and dossierId="${dossier.id}". Keep dossier "${dossier.id}" updated via dossier_update when done or if user attention is needed.`;

      const textToSend = createdSubSession
        ? `${machineDirective}\n\nUser Task:\n${cleanPrompt}`
        : `[Follow-up routed from Primary Thread for Dossier ${dossier.id} on ${chosenMachineId} @ ${isolatedWorkspace}]\n${cleanPrompt}`;

      const requestId = `cp-${randomUUID().slice(0, 12)}`;
      await sessionController.commands.prompt(
        {
          sessionId: subSessionId,
          content: [{ type: "text", text: textToSend }],
          requestId,
        },
        { kind: "user", rpcId: requestId },
      );
      dispatched = true;
      dispatchNote = createdSubSession
        ? `Created isolated sub-session ${subSessionId} on ${chosenMachineId} (${isolatedWorkspace})`
        : `Continued existing sub-session ${subSessionId} on ${chosenMachineId} (${isolatedWorkspace})`;
    }
  } else {
    dossier = updateDossier({
      id: dossier.id,
      machineId: chosenMachineId,
      workspacePath: isolatedWorkspace,
    });
    dispatchNote = "sessionController unavailable; dossier & workspace bound without auto-prompt";
  }

  return {
    ok: true,
    isNewDossier,
    createdWorkspace,
    createdSubSession,
    dispatched,
    dossierId: dossier.id,
    title: dossier.title,
    machineId: chosenMachineId,
    machineName: targetMachine?.displayName || chosenMachineId,
    workspaceId,
    subSessionId,
    workspacePath: isolatedWorkspace,
    note: dispatchNote,
  };
}

const relayedCompletions = new Map(); // dossierId -> `${status}:${updatedAt}`

/**
 * Proactively relay a routed Sub-Session's completion / needs_attention outcome
 * back into the Primary Continuous Thread AND send a native macOS Notification!
 */
export async function relayDossierUpdateToPrimary({
  sessionController,
  dossier,
  finalReplyExcerpt = "",
}) {
  if (!dossier || !dossier.id) return { relayed: false, reason: "no_dossier" };
  if (dossier.status !== "completed" && dossier.status !== "needs_attention") {
    return { relayed: false, reason: "status_not_terminal" };
  }
  // Only auto-relay dossiers that were actually dispatched to a sub-session
  if (!dossier.subSessionId) return { relayed: false, reason: "not_routed_subsession" };

  const dedupeKey = `${dossier.status}:${dossier.updatedAt || ""}`;
  if (relayedCompletions.get(dossier.id) === dedupeKey) {
    return { relayed: false, reason: "already_relayed" };
  }
  relayedCompletions.set(dossier.id, dedupeKey);

  const boot = resolvePrimarySessionBoot();
  const primaryId = boot?.primarySessionId;
  const isAttention = dossier.status === "needs_attention";
  const shortSummary = (dossier.summary || finalReplyExcerpt || "已完成处理").slice(0, 260);

  // 1. Fire-and-forget native macOS Notification on any online darwin node
  const macNode = listMachines().find((m) => m.online && m.platform === "darwin");
  if (macNode) {
    void execOnMachine({
      machineId: macNode.machineId,
      action: "notify",
      title: isAttention ? `Neot · 需要确认` : `Neot · 任务已完成`,
      message: `${dossier.title}：${shortSummary.slice(0, 120)}`,
      timeoutMs: 6000,
    }).catch(() => {});
  }

  // 2. Proactively prompt the Primary Continuous Thread so Neot reports back automatically!
  if (sessionController?.commands && primaryId && primaryId !== dossier.subSessionId) {
    try {
      const requestId = `relay-${randomUUID().slice(0, 12)}`;
      const detailParts = [
        dossier.summary ? `摘要：${dossier.summary}` : "",
        dossier.notes ? `详细笔记与产出：\n${dossier.notes.slice(0, 1600)}` : "",
        finalReplyExcerpt ? `子会话最终回复节选：\n${finalReplyExcerpt.slice(0, 1600)}` : "",
        dossier.workspacePath ? `工作区路径：${dossier.workspacePath}` : "",
      ].filter(Boolean).join("\n");

      const relayPrompt = isAttention
        ? `[系统自动汇报 · 后台子会话需要用户确认] 任务「${dossier.title}」(id=${dossier.id}, 设备=${dossier.machineId || LOCAL_MACHINE_ID}) 暂停等待确认。\n${detailParts}\n请用自然简洁的口吻直接向用户说明卡点并询问决定，不要复述括号里的系统标签。`
        : `[系统自动汇报 · 后台子会话已完成] 任务「${dossier.title}」(id=${dossier.id}, 设备=${dossier.machineId || LOCAL_MACHINE_ID}) 已完成。\n${detailParts}\n请用自然、简洁的口吻主动向用户汇报最关键的成果、核心结论和产出文件位置（像你之前承诺的那样直接发给用户），不要复述括号里的系统标签。`;

      await sessionController.commands.prompt(
        {
          sessionId: primaryId,
          content: [{ type: "text", text: relayPrompt }],
          requestId,
        },
        { kind: "schedule", rpcId: requestId },
      );
      return { relayed: true, primaryId, notifiedMac: Boolean(macNode) };
    } catch (err) {
      console.warn(`[control-plane] Primary thread relay failed open: ${String(err?.message || err)}`);
    }
  }
  return { relayed: false, notifiedMac: Boolean(macNode) };
}

/**
 * Compact Primary-Thread Control Plane snapshot for automatic routing.
 */
export function buildControlPlaneSnapshot() {
  const allMachines = listMachines();
  const onlineMachines = allMachines.filter((m) => m.online);
  const activeDossiers = listDossiers("in_progress");

  const lines = [];
  lines.push("Online Machines:");
  for (const m of onlineMachines) {
    lines.push(
      `- ${m.machineId} (${m.displayName}, ${m.platform}/${m.arch}) capabilities=[${m.capabilities.join(", ")}] workspaceRoot=${m.workspaceRoot || "(default)"}`,
    );
  }

  const routed = activeDossiers.filter((d) => d.machineId || d.subSessionId);
  if (routed.length > 0) {
    lines.push("Active Routed Task Sub-Sessions (continue along their existing context when user follows up on the same topic):");
    for (const d of routed.slice(0, 12)) {
      lines.push(
        `- dossierId=${d.id} | "${d.title}" [${d.status}] -> machine=${d.machineId || LOCAL_MACHINE_ID}, subSession=${d.subSessionId || "(none)"}, workspace=${d.workspacePath || d.path} — ${d.summary}`,
      );
    }
  }

  lines.push(
    "CRITICAL Routing Policy: "
    + "(1) Casual chat / quick Q&A -> reply directly in this Primary Thread. "
    + "(2) Quick 1-step Mac inspection (clipboard, open app, quick read) -> call machine_exec targeting the online darwin machine directly. "
    + "(3) ANY multi-step coding, project work, research, file-producing task, OR follow-up matching an active routed dossier above -> MUST call dossier_dispatch (which automatically registers a dedicated sidebar Workspace, creates/resumes an isolated Sub-Session, and creates an isolated workspace directory on the optimal machine), then give the user a crisp 1-2 line status reply with the assigned machine & workspace so they can click straight into the Sub-Session from the sidebar or Activity Drawer.",
  );

  const text = `<neot_control_plane>\n${lines.join("\n")}\n</neot_control_plane>`;
  const digest = createHash("sha256").update(text).digest("hex").slice(0, 16);
  return { text, digest, onlineCount: onlineMachines.length };
}
