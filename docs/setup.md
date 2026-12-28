# Setup / 安装与部署

## 1. Fresh profile / 新建独立 profile

Use Node.js 24.9 or newer and DSH 0.2.2-rc.5. The installer checks both.
Run from the repository root:

```bash
export DSH_HOME="$HOME/.neot-dsh"
export NEOT_WORKSPACE_ROOT="$HOME/NeotWorkspaces"
mkdir -p "$NEOT_WORKSPACE_ROOT"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --no-open --host 127.0.0.1
```

Use the login URL printed by DSH. Do not share the token in that URL. Configure a provider in DSH settings or merge [model-openai.example.yml](../templates/model-openai.example.yml) into your web profile's patch, then export its API key locally. The sample is optional; use your actual model ID, API type, URL, context window, modalities and token limit. Don't put real keys in a committed YAML file.

默认不需要 EverOS、Organizer 或语音服务。安装器读取固定版本的默认配置，在 Standard、PTC、Cordis 的完整工具列表中加入 Neot；Minimal 预设保持原样。工作档案、控制面与界面由 Neot 插件提供，模型和原生 DSH 工具仍由 Harness 提供。

## 2. Existing profile / 已有配置

`./scripts/install-local.sh --dsh-home /path/to/profile-home` only links missing plugin directories. It never deletes an existing installation or replaces a nonempty profile patch. If a patch exists, a separate `neot-merge.*` candidate is generated.

Merge the core insert into your existing `profiles/web/cordis.patch.yml`. For each of `preset-standard`, `preset-ptc`, `preset-cordis`, append the following entry to the existing `config.plugins` list, preserving all other entries:

```yaml
      - id: tool-neot-assistant
        name: neot-assistant/tools
```

Use the generated full preset only if you have no customized preset. In DSH 0.2.2, an override of `config` is a replacement, not an array append. Copy the parts of [AGENTS.example.md](../templates/AGENTS.example.md) that you want into your existing AGENTS.md. Backup your profile before upgrading. Do not copy a live server's profile, sessions, credentials or private services into a public clone.

## 3. EverOS / 跨会话记忆（可选）

```bash
uv tool install everos
everos init
everos server start --port 8125
```

Install the upstream [DSH plugin](https://github.com/EverMind-AI/EverOS/tree/main/plugins/dsh) using the upstream instructions. With a fresh Neot profile, generate the optional memory overlay using `./scripts/install-local.sh --with-memory`. Install the plugin before starting DSH; if the registry package is not available, build the compatible upstream plugin from its source. For an existing profile merge [memory.example.yml](../templates/memory.example.yml) manually.

The memory UI queries EverOS's `/api/v2/memory/get`, `/api/v2/memory/search` and `/health`. The upstream plugin writes and recalls conversation memories. Align its baseUrl/appId/userId with Neot's `everosBaseUrl`, `everosAppId`, `everosUserId` (or the environment defaults below). When unavailable, the Neot panel reports unavailable instead of blocking chat. Do not assume that the independent upstream plugin has identical failure behavior.

## 4. Organizer / 后台会话整理（可选）

```bash
export NEOT_ORGANIZER_URL=http://127.0.0.1:8000/v1/chat/completions
export NEOT_ORGANIZER_MODEL=your-model-id
# NEOT_ORGANIZER_API_KEY if required by your endpoint
```

This sends conversation material to the explicitly configured endpoint to extract topics, preferences and task updates. Choose a trusted local model if the conversations are private. If the URL/model is absent, the organizer skips its LLM work. EverOS and Organizer are separate systems.

## 5. Voice / 语音（可选）

Use `./scripts/install-local.sh --with-voice` on a fresh profile. It attaches the voice plugin and registers `voice_control` in the same three presets. On an existing profile, also add `tool-neot-voice` / `neot-voice/tools` to each customized preset and merge [voice.example.yml](../templates/voice.example.yml).

The voice plugin is a bridge, not a speech model. Configure the URLs in that YAML. It expects ASR `GET /health`, `POST /v1/audio/transcriptions` with raw WAV body (including language query) and `POST /v1/voice/turn-check`; TTS `GET /health`, `GET /v1/audio/voices`, `POST /v1/audio/speech` and `POST /v1/audio/speech/stream`. A generic OpenAI audio endpoint alone is not necessarily compatible. Microphone access requires local browser permission and a secure origin (HTTPS or localhost). No speech services are bundled.

## 6. Docker / 容器部署

```bash
docker compose -f templates/docker-compose.example.yml up --build -d
docker compose -f templates/docker-compose.example.yml logs -f neot-web
```

The example builds the pinned DSH image, copies Neot, initializes the profile on first start, uses persistent named data/workspace volumes, and publishes only `127.0.0.1:3080`. Open the login URL printed by the service; only use it locally. The entrypoint binds the **concrete container interface** (0.2.2 rejects wildcard bind addresses), and declares the local public URL and trusted host. Do not expose the container port directly to the Internet. For remote use, configure TLS and an authenticated reverse proxy or SSH tunnel; only configure the exact expected host. Do not turn off DSH's admission checks.

This is a base Web deployment. The example does not launch model, EverOS or speech containers; configure those separately and use container-reachable endpoints. For bind mounts, ensure the non-root container user can write to the data and workspace directories. Keep the data volume on upgrades. Before enabling any optional plugin in a live container, make a backup and validate in a separate container.

## 7. Connect a worker / 接入工作节点（可选）

The standalone [worker](../scripts/run-worker.mjs) registers over the same authenticated control-plane API as the reference deployment. Run it **only on a machine you own and want to delegate to**, in a separate directory. Use HTTPS or a localhost SSH tunnel to the trusted DSH server. The worker needs the owner-issued DSH session Cookie header, stored privately on the worker machine (a regular file readable only by its owner, chmod 600 on Unix). Do not share, log, or commit it; do not reuse a session from another person or service.

```bash
export NEOT_WORKER_URL=http://127.0.0.1:3080  # local host or SSH tunnel
export NEOT_WORKER_ID=research-node
export NEOT_WORKER_ROOT="$HOME/NeotWorkerWorkspace"
export NEOT_WORKER_COOKIE_FILE="$HOME/.config/neot/session-cookie"
node scripts/run-worker.mjs
```

The worker defaults to sysinfo, managed workspace creation and directory-confined file operations. On macOS/Linux an owner may explicitly choose `--allow-shell`: that lets the trusted server's agent execute commands under the worker OS user's permissions, **not a sandbox**. Use a least-privileged account. No inbound worker port is opened. Ctrl-C stops it; an expired/rejected session requires a fresh private cookie and restart. Mac-specific UI, clipboard, notifications and native desktop integration are not supplied by this standalone worker.

## 8. Configuration / 配置

| Name | Default | Purpose |
|---|---|---|
| DSH_HOME | ~/.dsh (or /data for container) | profile, DSH state, Neot dossiers |
| NEOT_WORKSPACE_ROOT | current directory (or /workspace) | managed dossier workspace root |
| NEOT_BRAND_TITLE | Neot 个人助理 | title; optional config override |
| EVEROS_BASE_URL | http://127.0.0.1:8125 | memory view service |
| EVEROS_APP_ID | dsh | memory namespace |
| EVEROS_USER_ID | default | memory namespace |
| NEOT_HOST_MACHINE_ID | local-host | stable local node ID (legacy NEOT_SERVER_MACHINE_ID supported) |
| NEOT_HOST_DISPLAY_NAME | Local Host | local node label |
| NEOT_HOST_CAPABILITIES | shell,files,python,node,long-running | declared capabilities, e.g. gpu,docker for an appropriately equipped host |
| NEOT_ORGANIZER_URL / MODEL | unset | optional full chat completions URL and model ID |
| NEOT_ORGANIZER_API_KEY | OPENAI_API_KEY or unset | optional endpoint key |
| NEOT_ORGANIZER_DISABLE_THINKING | unset | opt-in DeepSeek/Qwen-style no-thinking parameters |
| NEOT_DSH_BIN | pinned npx launcher | installer override for a preinstalled pinned DSH CLI |

For Neot memory view and branding, explicit Cordis config takes precedence over these environment defaults. The optional upstream capture plugin and voice plugin have separate YAML configuration.
