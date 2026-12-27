# Neot Personal Assistant (Neot 个人助理)

[简体中文](README.md) | English | [🚀 Live Preview (GitHub Pages)](https://yunhai-hu.github.io/neot-personal-assistant/) | [🤗 Live Preview (Hugging Face Space)](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)

**Neot Personal Assistant** is an open-source personal assistant frontend and plugin suite built on **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** and **[EverOS](https://github.com/EverMind-AI/EverOS)**.

> **Interactive Online Preview**: Try the real frontend UI (Companion Drawer, Activity Board, EverOS Memory View, `#` Quick Mentions, Theme Customizer) directly in your browser with zero setup on **[GitHub Pages](https://yunhai-hu.github.io/neot-personal-assistant/)** or **[Hugging Face Spaces](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)**.

Designed as a **zero-fork Cordis plugin layer**, it transforms a developer-focused multi-session harness into a calm, continuous personal assistant workspace featuring Focus Mode, a resizable Companion Drawer (Activity Dossiers, EverOS Unified Memory View, Schedules, File Preview, `#` Quick Mentions), a Multi-Machine Control Plane, and an optional Voice Call plugin.

## UI Preview

<p align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <img src="assets/screenshots/preview-light.png" alt="Neot Personal Assistant — Light Alabaster Theme & Activity Board" width="100%" />
  </a>
</p>

| Dark Obsidian Theme · EverOS Memory Panel | Companion Drawer · Workspace & Dossier File Preview |
| :---: | :---: |
| ![Dark Mode & EverOS Memory Panel](assets/screenshots/preview-dark-memory.png) | ![File Preview Panel](assets/screenshots/preview-files.png) |

## Key Features

- **Continuous Focus Mode**: Automatically resumes your primary personal thread while isolating multi-step engineering or research tasks into tracked Working Dossiers and sub-sessions.
- **Companion Drawer**:
  - **Activity Board & Working Dossiers**: Tracks `needs_attention`, `running`, `active`, `completed`, and `ready_to_clean` tasks with automatic ephemeral GC and persistent project linking.
  - **Unified EverOS Memory View**: Queries your local EverOS service (`/api/v2/memory/get`, `/api/v2/memory/search`, `/health`) fail-open to display user profiles, episodes, and extracted conversation topics.
  - **Schedules, Workspace File Preview & `#` Quick Mentions**: Reference sessions, dossiers, and workspace files inline.
  - **Warm Editorial Theme & Living Mascot**: Light Alabaster & Dark Obsidian themes, customizable companion name/colors/persona, and mobile Safari viewport stability fixes.
- **Rich Message Action Rail**: Copy, quote-reply, emoji reactions, process/thinking toggle, and one-click jump to routed sub-sessions.
- **Multi-Machine Control Plane**: Built-in local host node plus outbound long-poll worker registration for desktop/server nodes.
- **Optional Voice Plugin (`packages/neot-voice`)**: Connects any local OpenAI/custom ASR & TTS server with browser Call Mode and the `voice_control` agent tool.

## How Upstream Projects Are Referenced

This repository **does not fork, modify, or redistribute** DeepSeek Harness or EverOS source code:

1. **DeepSeek Harness (`dsh`) — MIT License**
   - Referenced as a host runtime / `peerDependencies` (`@deepseek-ai/dsh`).
   - Integrated exclusively via official Cordis plugin APIs (`webCtx.webServer.tapIndex`, `webserver/index-inject`, `ctx.inject(["agents"])`, and `ctx.tools.register`).
   - Follows the official [DeepSeek Harness Brand Asset Usage Guidelines](https://github.com/deepseek-ai/deepseek-harness/blob/main/BRAND_GUIDELINES.md): does not use the "DeepSeek Harness" trademark in the project name, accurately describes itself as built on DeepSeek Harness (`dsh`), and makes no claim of official endorsement.
2. **EverOS — Apache License 2.0**
   - Memory capture, recall, and background consolidation are delegated to the upstream `@everos-ai/dsh-plugin` and `everos` local server from [EverMind-AI/EverOS](https://github.com/EverMind-AI/EverOS).
   - `neot-assistant` communicates with EverOS strictly over its public local HTTP API in fail-open mode.

## Quick Start

```bash
# 1. Start local EverOS memory server (optional, recommended)
uv tool install everos
everos init
everos server start --port 8125

# 2. Link Neot plugins into ~/.dsh/profiles/web
./scripts/install-local.sh

# 3. Install upstream @everos-ai/dsh-plugin into ~/.dsh/profiles/web
cd ~/.dsh/profiles/web && npm install @everos-ai/dsh-plugin

# 4. Configure ~/.dsh/profiles/web/cordis.patch.yml (see templates/cordis.patch.example.yml)
export OPENAI_API_KEY="your-api-key"
npx @deepseek-ai/dsh@0.2.2-rc.5 web
```

## License & Notices

- Licensed under the **[MIT License](LICENSE)**.
- See **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** for full attributions and license notices for DeepSeek Harness and EverOS.
- Independent community project; not affiliated with or endorsed by DeepSeek AI or EverMind AI.
