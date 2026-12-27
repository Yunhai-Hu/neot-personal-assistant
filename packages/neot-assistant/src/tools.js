import { importDshModule } from "./dsh-resolve.js";
import {
  VALID_STATUSES,
  createDossier,
  destroyDossier,
  ensureDirs,
  gcDossiers,
  listDossiers,
  DEFAULT_COMPANION_COLORS,
  getCompanionConfig,
  saveCompanionConfig,
  scaleHex,
  updateDossier,
} from "./store.js";
import {
  dispatchDossierTask,
  execOnMachine,
  listMachines,
  relayDossierUpdateToPrimary,
} from "./control-plane.js";

async function loadDefineTool() {
  const mod = await importDshModule("@deepseek-ai/dsh-tools");
  return mod.defineTool;
}

export const name = "dossier-manager-tools";
export const inject = ["tools"];

export async function apply(ctx) {
  ensureDirs();
  const defineTool = await loadDefineTool();

  ctx.tools.register(defineTool({
    name: "dossier_create",
    description:
      "Create an internal activity/working dossier (shown in the user's right-side Activity panel, backed by a managed directory under <workspace>/dossiers/ or linked to existingPath). Use for multi-step coding, research, monitoring, or file-producing tasks; never create for casual chat.",
    parameters: {
      title: { type: "string", required: true, description: "Short human-readable task title (<= 20 chars preferred)." },
      summary: { type: "string", description: "Crisp 1-line current status or scope shown directly under the title." },
      status: {
        type: "string",
        enum: VALID_STATUSES,
        description: "Initial status: active | running | needs_attention | completed | ready_to_clean (default 'active').",
      },
      attentionReason: { type: "string", description: "If status='needs_attention', short reason why user attention is needed." },
      lifecycle: { type: "string", enum: ["ephemeral", "persistent"], description: "ephemeral (default, auto-cleanable) | persistent (kept)." },
      ttlHours: { type: "number", description: "Hours after completion before auto-GC destroys an ephemeral dossier (default 24)." },
      existingPath: { type: "string", description: "Optional absolute path to link an existing directory without creating a new scratch folder." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          id: { type: "string", required: true },
          title: { type: "string", required: true },
          path: { type: "string", required: true },
          lifecycle: { type: "string", required: true },
          status: { type: "string", required: true },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `Created activity "${value.title}" (${value.id}, status=${value.status}, ${value.lifecycle}) at ${value.path}`,
      }],
    },
    execute: async (args) => createDossier(args),
    presentCall: (args) => ({
      card: "generic",
      title: `新建活动任务: ${args.title}`,
      kind: "other",
      rawInput: args,
    }),
  }));

  ctx.tools.register(defineTool({
    name: "dossier_list",
    description: "List activities/working dossiers maintained by the assistant (supports status filter: all | in_progress | done | needs_attention | running | active | completed | ready_to_clean).",
    parameters: {
      status: {
        type: "string",
        enum: ["all", "in_progress", "done", ...VALID_STATUSES],
        description: "Optional status filter (default 'all').",
      },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          count: { type: "integer", required: true },
          dossiers: { type: "array", required: true, items: { type: "object", additionalProperties: true } },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: value.count === 0
          ? "No activities."
          : value.dossiers.map((d) => `- [${d.status}/${d.lifecycle}] ${d.title} (${d.id}) @ ${d.path} (${d.files} files) — ${d.summary}`).join("\n"),
      }],
    },
    execute: async (args) => {
      const dossiers = listDossiers(args?.status || "all");
      return { count: dossiers.length, dossiers };
    },
    presentCall: () => ({
      card: "generic",
      title: "查看活动任务列表",
      kind: "read",
    }),
  }));

  ctx.tools.register(defineTool({
    name: "dossier_update",
    description:
      "Update an activity/dossier's status (running | needs_attention | active | completed | ready_to_clean), 1-line summary, attentionReason, detailed notes, or lifecycle. Always set a crisp 1-line summary reflecting latest progress or outcome.",
    parameters: {
      id: { type: "string", required: true, description: "Activity / dossier ID." },
      title: { type: "string", description: "Optional renamed title." },
      status: { type: "string", enum: VALID_STATUSES, description: "New status." },
      attentionReason: { type: "string", description: "When status='needs_attention', short reason displayed with '需要关注'." },
      summary: { type: "string", description: "Updated crisp 1-line progress or completion summary." },
      notes: { type: "string", description: "Detailed progress notes, findings, or key output file paths." },
      milestoneTitle: { type: "string", description: "Optional short milestone headline (4-20 chars) shown in the Activity progress timeline." },
      milestoneDetail: { type: "string", description: "Optional 1-2 sentence detail under milestoneTitle in the Activity progress timeline." },
      lifecycle: { type: "string", enum: ["ephemeral", "persistent"], description: "Change retention policy." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          id: { type: "string", required: true },
          status: { type: "string", required: true },
          title: { type: "string", required: true },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `Updated activity "${value.title}" (${value.id}) -> status=${value.status}`,
      }],
    },
    execute: async (args) => {
      const updated = updateDossier(args);
      if (updated.status === "completed" || updated.status === "needs_attention") {
        const sessionController = ctx.root?.get?.("sessionController") || ctx.get?.("sessionController");
        void relayDossierUpdateToPrimary({ sessionController, dossier: updated });
      }
      return updated;
    },
    presentCall: (args) => ({
      card: "generic",
      title: `更新活动状态: ${args.title || args.id}`,
      kind: "other",
      rawInput: args,
    }),
  }));

  ctx.tools.register(defineTool({
    name: "dossier_destroy",
    description:
      "Destroy and clean up an activity/dossier by id (or pass id='all_cleanable' to purge all ready_to_clean/completed ephemeral dossiers). Deletes managed directories under /workspace/dossiers/; linked external directories are only unlinked, never deleted.",
    parameters: {
      id: { type: "string", required: true, description: "Dossier ID to destroy, or 'all_cleanable' to purge all cleanable ephemeral dossiers." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          destroyedCount: { type: "integer", required: true },
          destroyed: { type: "array", required: true, items: { type: "object", additionalProperties: true } },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: value.destroyedCount === 0
          ? "No cleanable dossiers to destroy."
          : `Destroyed ${value.destroyedCount} dossier(s): ` + value.destroyed.map((d) => `${d.title} (${d.id})`).join(", "),
      }],
    },
    execute: async (args) => {
      if (args.id === "all_cleanable") {
        const destroyed = gcDossiers(true);
        return { destroyedCount: destroyed.length, destroyed };
      }
      const one = destroyDossier(args.id);
      return { destroyedCount: 1, destroyed: [one] };
    },
    presentCall: (args) => ({
      card: "generic",
      title: args.id === "all_cleanable" ? "清理所有临时活动档案" : `销毁活动档案: ${args.id}`,
      kind: "other",
      rawInput: args,
    }),
  }));

  // --- Multi-Machine Control Plane Tools ---
  ctx.tools.register(defineTool({
    name: "machines_list",
    description:
      "List all registered machines connected to the Neot Control Plane (e.g., local host and connected desktop/server nodes), including online status, OS, capabilities, workspace roots, and active routed dossiers.",
    parameters: {},
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          count: { type: "integer", required: true },
          machines: { type: "array", required: true, items: { type: "object", additionalProperties: true } },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: value.machines.map((m) =>
          `- [${m.online ? "ONLINE" : "OFFLINE"}] ${m.machineId} (${m.displayName}, ${m.platform}/${m.arch}) caps=[${(m.capabilities || []).join(",")}] activeTasks=${m.activeTaskCount || 0}`
        ).join("\n"),
      }],
    },
    execute: async () => {
      const machines = listMachines();
      return { count: machines.length, machines };
    },
    presentCall: () => ({
      card: "generic",
      title: "查看已连接设备列表",
      kind: "read",
    }),
  }));

  ctx.tools.register(defineTool({
    name: "machine_exec",
    description:
      "Directly execute a system action on a connected machine (such as the local host or a connected desktop node). Supports shell commands, local file read/write/list, open_app, open_url, reveal_finder, applescript (control macOS apps), clipboard_get/clipboard_set, notify (desktop notification), sysinfo, and ensure_workspace.",
    parameters: {
      machineId: { type: "string", description: "Target machineId from machines_list (e.g. 'local-host' or a connected desktop node). Auto-inferred from dossierId or macOS action if omitted." },
      action: {
        type: "string",
        enum: ["shell", "read_file", "write_file", "list_dir", "open_app", "open_url", "reveal_finder", "applescript", "clipboard_get", "clipboard_set", "notify", "sysinfo", "ensure_workspace"],
        description: "System action to execute (default 'shell').",
      },
      command: { type: "string", description: "Shell command for action='shell'." },
      path: { type: "string", description: "File or directory path for read_file / write_file / list_dir / reveal_finder." },
      content: { type: "string", description: "Text content for write_file or clipboard_set." },
      app: { type: "string", description: "macOS application name for action='open_app' (e.g. 'Safari', 'Notes', 'Terminal')." },
      url: { type: "string", description: "URL to open for action='open_url'." },
      script: { type: "string", description: "AppleScript code for action='applescript'." },
      title: { type: "string", description: "Notification title for action='notify'." },
      message: { type: "string", description: "Notification body for action='notify'." },
      cwd: { type: "string", description: "Working directory override on the target machine." },
      dossierId: { type: "string", description: "Optional dossierId to automatically run inside that dossier's bound machine and isolated workspace." },
      timeoutMs: { type: "number", description: "Timeout in milliseconds (default 30000, max 120000)." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          ok: { type: "boolean", required: true },
          machineId: { type: "string", required: true },
          exitCode: { type: "integer" },
          stdout: { type: "string" },
          stderr: { type: "string" },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `[${value.machineId}] ${value.ok ? "OK" : "FAILED"} (exit=${value.exitCode ?? 0}, ${value.durationMs ?? 0}ms)\n${value.stdout || value.stderr || value.error || "(no output)"}`,
      }],
    },
    execute: async (args) => execOnMachine(args || {}),
    presentCall: (args) => ({
      card: "generic",
      title: `在 ${args?.machineId || "本机"} 执行 ${args?.action || "shell"}${args?.app ? `: ${args.app}` : ""}`,
      kind: "other",
      rawInput: args,
    }),
  }));

  ctx.tools.register(defineTool({
    name: "dossier_dispatch",
    description:
      "Auto-route a substantive task or follow-up from the Primary Thread to the optimal machine inside a dedicated isolated Sub-Session & Workspace. If an active dossier matches dossierId or topic, automatically resumes its existing sub-session and machine along its full context; otherwise creates a new dossier, isolated workspace, and sub-session.",
    parameters: {
      dossierId: { type: "string", description: "Optional existing dossierId to continue in its bound machine & sub-session." },
      title: { type: "string", description: "Short task title when starting a new routed task." },
      prompt: { type: "string", required: true, description: "Clear task or follow-up instruction to execute in the isolated sub-session." },
      machineId: { type: "string", description: "Optional explicit target machineId; omit to auto-schedule based on task intent and machine capabilities." },
      workspacePath: { type: "string", description: "Optional explicit workspace directory path on the target machine." },
      lifecycle: { type: "string", enum: ["ephemeral", "persistent"], description: "Dossier lifecycle (default 'ephemeral')." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          ok: { type: "boolean", required: true },
          dossierId: { type: "string", required: true },
          machineId: { type: "string", required: true },
          subSessionId: { type: "string" },
          workspacePath: { type: "string" },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `${value.createdSubSession ? "Started" : "Continued"} routed sub-session "${value.title}" (${value.dossierId}) on ${value.machineName} [${value.machineId}] -> subSession=${value.subSessionId || "(pending)"}, workspace=${value.workspacePath}`,
      }],
    },
    execute: async (args) => {
      const sessionController = ctx.root?.get?.("sessionController") || ctx.get?.("sessionController");
      return dispatchDossierTask({
        sessionController,
        ...(args || {}),
      });
    },
    presentCall: (args) => ({
      card: "generic",
      title: args?.dossierId ? `继续子会话任务: ${args.dossierId}` : `调度子会话任务: ${args?.title || "新任务"}`,
      kind: "other",
      rawInput: args,
    }),
  }));

  ctx.tools.register(defineTool({
    name: "companion_customize",
    description:
      "Customize your own assistant display name (shown under the living emblem), persona, and live UI theme colors (emblem wave band color, accent color, glow aura, and user chat bubble color). Changes apply live to the Web UI immediately without restarting.",
    parameters: {
      name: { type: "string", description: "Your new display name (1-32 chars, e.g. 'Neot', 'Lumi', '小青')." },
      bandColor: { type: "string", description: "Hex color (#RRGGBB) for your living emblem's wave band / eye-mask (e.g. '#7FA893', '#8B85C1', '#D4846A', '#5E8FB8')." },
      accentColor: { type: "string", description: "Optional hex color (#RRGGBB) for UI accent buttons & progress indicators. Auto-derived harmoniously from bandColor if omitted." },
      auraColor: { type: "string", description: "Optional hex color (#RRGGBB) for your emblem's subtle glow aura. Defaults to bandColor." },
      userBubbleColor: { type: "string", description: "Optional hex color (#RRGGBB) for user message bubbles (should be medium-dark for crisp white text contrast). Auto-derived if omitted when changing bandColor." },
      persona: { type: "string", description: "Optional short persona/style summary." },
      resetColors: { type: "boolean", description: "Set true to reset all colors back to the default Neot sage palette." },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
        properties: {
          name: { type: "string", required: true },
          band: { type: "string", required: true },
          accent: { type: "string", required: true },
          aura: { type: "string", required: true },
          userBubble: { type: "string", required: true },
        },
      },
      render: (_args, value) => [{
        type: "text",
        text: `Updated companion identity -> name="${value.name}", band=${value.band}, accent=${value.accent}, userBubble=${value.userBubble}`,
      }],
    },
    execute: async (args = {}) => {
      const cur = getCompanionConfig();
      const patch = {};
      if (typeof args.name === "string" && args.name.trim()) {
        patch.name = args.name.trim();
      }
      if (typeof args.persona === "string") {
        patch.persona = args.persona.trim();
      }
      if (args.resetColors) {
        patch.colors = { ...DEFAULT_COMPANION_COLORS };
      } else if (args.bandColor || args.accentColor || args.auraColor || args.userBubbleColor) {
        const nextBand = args.bandColor || cur.colors?.band || DEFAULT_COMPANION_COLORS.band;
        const nextAccent = args.accentColor || (args.bandColor ? scaleHex(args.bandColor, 0.72) : (cur.colors?.accent || DEFAULT_COMPANION_COLORS.accent));
        const nextAura = args.auraColor || (args.bandColor ? args.bandColor : (cur.colors?.aura || nextBand));
        const nextBubble = args.userBubbleColor || (args.bandColor ? scaleHex(args.bandColor, 0.60) : (args.accentColor ? scaleHex(args.accentColor, 0.88) : (cur.colors?.userBubble || DEFAULT_COMPANION_COLORS.userBubble)));
        patch.colors = {
          band: nextBand,
          accent: nextAccent,
          aura: nextAura,
          userBubble: nextBubble,
        };
      }
      const saved = saveCompanionConfig(patch);
      return { name: saved.name, band: saved.colors.band, accent: saved.colors.accent, aura: saved.colors.aura, userBubble: saved.colors.userBubble, persona: saved.persona };
    },
    presentCall: (args) => ({
      card: "generic",
      title: args?.name ? `更新形象与名字: ${args.name}` : "更新 Neot 主题配色",
      kind: "other",
      rawInput: args,
    }),
  }));
}
