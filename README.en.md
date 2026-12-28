<div align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="assets/neot-readme-brand-still-dark.svg">
      <source media="(prefers-reduced-motion: reduce)" srcset="assets/neot-readme-brand-still.svg">
      <source media="(prefers-color-scheme: dark)" srcset="assets/neot-readme-brand-dark.svg">
      <img alt="Neot Personal Assistant · Living Emblem" src="assets/neot-readme-brand.svg" width="300">
    </picture>
  </a>

  <h1>One conversation. Work that keeps moving.</h1>

  <p><sub>The emblem is animated. <a href="https://yunhai-hu.github.io/neot-personal-assistant/">Open the interactive demo</a> and move your pointer near Neot in the companion drawer.</sub></p>

  <p>A self-hosted personal AI assistant that remembers your context,<br>works on independent tasks, and connects your agents and machines.</p>

  <p>
    <a href="https://yunhai-hu.github.io/neot-personal-assistant/"><strong>Try the demo ↗</strong></a>
    &nbsp;·&nbsp;
    <a href="#quick-start">Quick start</a>
    &nbsp;·&nbsp;
    <a href="docs/setup.md">Setup guide</a>
    &nbsp;·&nbsp;
    <a href="README.md">简体中文</a>
  </p>

  <p>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-527563?style=flat-square"></a>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DSH-0.2.2--rc.5-527563?style=flat-square"></a>
    <a href="https://github.com/EverMind-AI/EverOS"><img alt="EverOS integration" src="https://img.shields.io/badge/memory-EverOS-527563?style=flat-square"></a>
    <a href="docs/setup.md"><img alt="Self-hosted" src="https://img.shields.io/badge/self--hosted-your%20models-5d6963?style=flat-square"></a>
  </p>
</div>

<br>

<p align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <img src="assets/screenshots/readme-focus.png" alt="Neot Focus Mode with an Activity Board, research tasks, model evaluation and connected machines" width="100%">
  </a>
</p>
<p align="center"><sub>Focus Mode · Activity Board · Machine nodes | Actual frontend, synthetic demo data</sub></p>

## The same assistant, across your work

Keep a continuous conversation instead of opening a new chat for every task. Longer jobs get their own dossier, session, and workspace. See progress, make decisions, and find results from the main conversation.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>01 &nbsp; Continuous conversation</strong><br><br>
      Focus Mode resumes your primary session. Keep chatting while work progresses and expand the intermediate steps when needed.
    </td>
    <td width="50%" valign="top">
      <strong>02 &nbsp; Working dossiers</strong><br><br>
      The Activity Board tracks ongoing work, decisions that need attention, milestones, and outputs.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>03 &nbsp; Long-term memory</strong><br><br>
      Optional EverOS integration exposes profiles, episodes and recall; the organizer indexes topics and preferences.
    </td>
    <td valign="top">
      <strong>04 &nbsp; Multi-machine work</strong><br><br>
      Route by machine capability, connect optional workers, and resume existing child sessions and workspaces.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>05 &nbsp; Files and schedules</strong><br><br>
      Browse files, dossiers and scheduled tasks in the companion drawer. Reference existing context using <code>#</code>.
    </td>
    <td valign="top">
      <strong>06 &nbsp; Voice and appearance</strong><br><br>
      Optional ASR/TTS calling bridge, streaming speech and voice controls; light/dark themes and personalization.
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/screenshots/readme-memory.png" alt="Neot Obsidian dark theme with long-term memory panel" width="100%">
</p>
<p align="center"><sub>Obsidian · Memory | Synthetic data, EverOS integration is optional</sub></p>

<details>
  <summary>More UI · Files and working dossiers</summary>
  <p align="center"><img src="assets/screenshots/preview-files.png" alt="Companion drawer file view and file preview" width="100%"></p>
</details>

## Quick start

**Requirements:** Git · Node.js ≥ 24.9.0 · DSH 0.2.2-rc.5 (validated baseline)

```bash
git clone https://github.com/Yunhai-Hu/neot-personal-assistant.git
cd neot-personal-assistant

export DSH_HOME="$HOME/.neot-dsh"
./scripts/install-local.sh
npx @deepseek-ai/dsh@0.2.2-rc.5 web --host 127.0.0.1 --no-open
```

Open the login URL printed in the terminal and configure your model in DSH. The separate profile leaves your existing `~/.dsh` intact.

<details>
  <summary>Run with Docker</summary>

  ```bash
  docker compose -f templates/docker-compose.example.yml up --build -d
  docker compose -f templates/docker-compose.example.yml logs -f neot-web
  ```

  The Compose template publishes a local-only port; full image startup is not yet end-to-end validated. See the [setup guide](docs/setup.md).
</details>

Not ready to install? [Interactive browser demo ↗](https://yunhai-hu.github.io/neot-personal-assistant/) · [Hugging Face Space ↗](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant). The demo uses mock data, not real models, memory, machines or voice services.

## Your models, memory, and compute

Neot extends [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) through Cordis plugins. No upstream fork or required model vendor.

| Component | Responsibility |
| :--- | :--- |
| **Neot** | Continuous conversation, activities, dossiers, control plane, personalization |
| **DeepSeek Harness** | Agent runtime, models, tools, child sessions, scheduling |
| **EverOS / Organizer** | Optional long-term memory, topic and preference organization |
| **Worker / ASR / TTS** | Optional remote work nodes and speech backends |

Model, memory and speech engines are configured independently. The public version does not distribute private native desktop clients, production settings or personal credentials.

## Documentation

[Installation and deployment](docs/setup.md) &nbsp;·&nbsp; [Architecture and capabilities](docs/architecture.md) &nbsp;·&nbsp; [Verification](docs/verification.md)

---

<p align="center">
  <sub>MIT License · <a href="LICENSE">License</a> · <a href="THIRD_PARTY_NOTICES.md">Upstream and third-party notices</a><br>
  An independent community project, not an official product of DeepSeek AI or EverMind AI.</sub>
</p>
