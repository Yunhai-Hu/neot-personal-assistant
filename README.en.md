# Neot Personal Assistant

[简体中文](README.md) | English | [Interactive preview](https://yunhai-hu.github.io/neot-personal-assistant/) | [Hugging Face Space](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)

Neot is a self-hosted personal AI assistant built as a plugin layer on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Keep one continuous conversation while longer jobs run in separate sessions and workspaces; connect your own model, memory service and machines.

| | |
|---|---|
| ![Focus conversation and activities](assets/screenshots/preview-light.png) | ![Memory panel](assets/screenshots/preview-dark-memory.png) |

The interactive preview uses the actual front-end with **mock data**. It does not run a live model, memory engine, worker or voice service.

## What you get

- **Focus Mode**: resume one primary conversation, show ongoing progress, expand tool steps and interim replies, and receive results from independent work sessions.
- **Activity Board**: track dossiers, milestones, attention states, linked or isolated workspaces, bound machines and child sessions. Temporary and persistent work have distinct lifecycles.
- **Companion Drawer**: activities, schedules, files, memory, themes and personalization. Reference sessions, files and dossiers with `#`; copy, quote and react to messages.
- **Multi-machine control plane**: register outbound-connected workers, route by capability, and resume the same dossier and child session. External machines require a [standalone worker](docs/setup.md) and explicit trust.
- **Memory and organization**: EverOS integration for profiles and episodes; optional background organizer for conversation topics and preferences. Core chat works without either service.
- **Optional voice**: local ASR/TTS bridge, turn detection, streamed playback and agent-side call controls. Requires compatible speech backends.

## Quick start

Git and **Node.js ≥24.9.0** are required. Use the deployed DSH baseline, **0.2.2-rc.5**; newer DSH releases have not been validated.

```bash
git clone https://github.com/Yunhai-Hu/neot-personal-assistant.git
cd neot-personal-assistant
export DSH_HOME="$HOME/.neot-dsh"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --host 127.0.0.1 --no-open
```

Open the login URL printed in the terminal and configure your model in DSH. The installer links the plugins, generates a starter patch preserving builtin tools in Standard, PTC and Cordis presets, and leaves existing configuration untouched.

See the [setup guide](docs/setup.md) for model configuration, existing profiles, Docker, memory and voice. See [architecture and feature boundaries](docs/architecture.md) and [verification](docs/verification.md).

## Architecture

Browser → authenticated DSH Web host + Neot plugins → primary session, dossiers, sub-sessions and workspaces. Optional services are EverOS, an organizer LLM, speech backends and registered machine workers. They are not embedded in the static demo. The private deployment's native desktop client, machine-specific configuration, and credentials are not distributed by this repository.

## License

[MIT](LICENSE). Upstream components retain their respective licenses; see [third-party notices](THIRD_PARTY_NOTICES.md). Neot is an independent community project, not an official product of DeepSeek AI or EverMind AI.
