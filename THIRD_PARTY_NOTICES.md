# Third-Party Notices & Upstream Attributions

Neot Personal Assistant is an independent open-source plugin and frontend suite built on top of the following open-source projects. This repository does **not** redistribute or modify their source code; users install them directly from their respective upstream distributions.

---

## 1. DeepSeek Harness (`dsh`)

- **Project**: DeepSeek Harness (`@deepseek-ai/dsh`)
- **Repository**: https://github.com/deepseek-ai/deepseek-harness
- **License**: MIT License
- **Copyright**: Copyright (c) 2026 DeepSeek
- **Relationship**: Host agent harness, Cordis plugin runtime, and base Web UI. Neot Personal Assistant integrates via public Cordis plugin hooks (`tapIndex`, `webserver/index-inject`, `webServer`, `agents`, `tools`, `speechToText`).
- **Trademark & Brand Notice**: "DeepSeek Harness" is a registered trademark of DeepSeek. In accordance with DeepSeek Harness's [Brand Asset Usage Guidelines](https://github.com/deepseek-ai/deepseek-harness/blob/main/BRAND_GUIDELINES.md), this project does not use "DeepSeek Harness" in its project name and is not officially endorsed, sponsored, or affiliated with DeepSeek AI.

---

## 2. EverOS (`@everos-ai/dsh-plugin` & `everos`)

- **Project**: EverOS (EverMind AI)
- **Repository**: https://github.com/EverMind-AI/EverOS
- **DSH Plugin**: https://github.com/EverMind-AI/EverOS/tree/main/plugins/dsh (`@everos-ai/dsh-plugin`)
- **License**: Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Relationship**: Local-first cross-session memory operating system and DSH memory plugin. Neot Personal Assistant delegates memory capture, recall, and consolidation to the upstream `@everos-ai/dsh-plugin` and `everos` service, and queries its public local HTTP API (`/health`, `/api/v2/memory/get`, `/api/v2/memory/search`) in fail-open mode to render the Memory panel in the UI.
- **Notice**: EverOS is maintained by EverMind AI. This project is an independent community integration and is not officially endorsed by or affiliated with EverMind AI.
