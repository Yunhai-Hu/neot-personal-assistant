# Neot 个人助理 (Neot Personal Assistant)

简体中文 | [English](README.en.md) | [🚀 GitHub Pages 在线预览](https://yunhai-hu.github.io/neot-personal-assistant/) | [🤗 Hugging Face Space 预览](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)

**Neot 个人助理**是一套基于 **[DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness)** 与 **[EverOS](https://github.com/EverMind-AI/EverOS)** 构建的开源个人助理前端与插件套件。

> **免安装在线体验**：直接打开 **[GitHub Pages 交互预览](https://yunhai-hu.github.io/neot-personal-assistant/)** 或 **[Hugging Face Space](https://huggingface.co/spaces/Modujo-AI/neot-personal-assistant)**，无需任何后端或 API Key，即可体验真实的伴随抽屉、活动看板、EverOS 记忆检索、`#` 快捷引用与主题定制。

它以**零侵入、不 Fork 上游**的方式，通过 DeepSeek Harness 的 Cordis 插件机制，将原本面向开发者的多会话工作台转变为**长期连续对话、沉浸式 Focus Mode、带右侧伴随抽屉（活动看板 / 工作档案 / 长期记忆 / 定时任务 / 文件预览 / 多机控制面）**的个人助理界面。

---

## 界面渲染预览

<p align="center">
  <a href="https://yunhai-hu.github.io/neot-personal-assistant/">
    <img src="assets/screenshots/preview-light.png" alt="Neot 个人助理 — 浅色 Alabaster 主题与右侧活动看板" width="100%" />
  </a>
</p>

| 深色 Obsidian 主题 · EverOS 跨会话记忆视图 | 右侧伴随抽屉 · 工作区与档案文件实时预览 |
| :---: | :---: |
| ![Neot 个人助理 深色主题与 EverOS 记忆面板](assets/screenshots/preview-dark-memory.png) | ![Neot 个人助理 文件预览面板](assets/screenshots/preview-files.png) |

---

## 核心特性

- **单一主对话流（Focus Mode）**：默认自动恢复连续主对话，避免会话碎片化；长周期、多步骤任务自动沉淀到隔离的工作档案与子会话中。
- **右侧伴随抽屉（Companion Drawer）**：可拖拽调宽的侧边抽屉，聚合：
  - **活动看板（Working Dossiers）**：区分 `需要关注`、`运行中`、`活跃`、`已完成`、`待清理` 等状态，支持一次性临时任务自动 GC 与长期项目持久化。
  - **统一长期记忆视图（EverOS 联动）**：实时读取本地 EverOS 服务的用户画像（Profile）与情景记忆（Episode），融合本地话题索引，支持关键词检索与偏好遗忘；EverOS 未启动时优雅降级（fail-open）。
  - **定时事项、文件预览与 `#` 快捷引用**：输入框支持 `#` 快速引用历史会话、档案与工作区文件。
  - **个性化伴随主题**：内置温润纸感浅色（Alabaster）与丝绒深色（Obsidian）双主题、灵动矢量徽标（Living Mascot），支持自定义助理名字、点缀色与人设。
- **富交互消息操作栏**：消息复制、一键引用回复、Emoji 反应、执行过程折叠查看、直达子会话，以及移动端 Safari 软键盘视口适配。
- **多机控制面（Multi-Machine Control Plane）**：内置本地宿主节点，支持外部桌面/服务器节点通过长轮询注册并在隔离工作区调度任务。
- **可选语音通话插件（`neot-voice`）**：支持对接任意本地/自建 ASR（语音识别）与 TTS（语音合成）服务，提供通话模式与 `voice_control` Agent 工具。

---

## 架构与上游引用方式

本项目**不包含、不修改、不二次分发** DeepSeek Harness 或 EverOS 的源码，而是作为标准插件层运行在二者之上：

```text
┌────────────────────────────────────────────────────────────────────┐
│                     Neot 个人助理（本仓库 · MIT）                    │
│  packages/neot-assistant  — 前端 UI + 伴随抽屉 + 工作档案 + 控制面   │
│  packages/neot-voice      — 可选语音通话 UI + ASR/TTS 桥接           │
└───────────────────┬────────────────────────────────┬───────────────┘
                    │ Cordis 插件接口                 │ HTTP API (fail-open)
                    │ (tapIndex / index-inject /     │ /health, /api/v2/memory/*
                    │  webServer / agents / tools)   │ + @everos-ai/dsh-plugin
                    ▼                                ▼
┌────────────────────────────────────┐  ┌────────────────────────────┐
│  DeepSeek Harness (`dsh`) · MIT    │  │  EverOS · Apache-2.0       │
│  npm: @deepseek-ai/dsh             │  │  CLI: uv tool install      │
│  Agent 运行时、Web UI 基座、插件系统 │  │  everos（默认 :8125）       │
└────────────────────────────────────┘  └────────────────────────────┘
```

### 为什么这样引用？

1. **引用 DeepSeek Harness (`dsh`)**
   - **技术方式**：作为宿主平台（`peerDependencies`），通过官方 `npx @deepseek-ai/dsh` / `npm i -g @deepseek-ai/dsh` 安装，插件通过 Cordis 生命周期（`webCtx.webServer.tapIndex`、`webserver/index-inject`、`ctx.inject(["agents"])`）接入。
   - **合规与品牌规范**：遵循 [DeepSeek Harness 品牌资产使用规范](https://github.com/deepseek-ai/deepseek-harness/blob/main/BRAND_GUIDELINES.zh.md) 与 MIT 协议——不在项目名称中直接使用完整注册商标 “DeepSeek Harness”，在描述中准确声明“基于 DeepSeek Harness (`dsh`) 构建”，且不暗示官方背书；GitHub 仓库建议添加 `dsh-plugin` topic 以便生态检索。
2. **引用 EverOS**
   - **技术方式**：记忆采集、自动召回与后台提炼完全交由上游官方插件 **`@everos-ai/dsh-plugin`** 与本地 **`everos`** 服务负责；`neot-assistant` 仅通过公开 HTTP API（`${EVEROS_BASE_URL}/health`、`/api/v2/memory/get`、`/api/v2/memory/search`）读取并展示用户的长期记忆。
   - **合规方式**：遵循 [EverMind-AI/EverOS](https://github.com/EverMind-AI/EverOS) 的 Apache License 2.0 协议，在 `THIRD_PARTY_NOTICES.md` 与文档中完整保留协议与来源声明。

---

## 目录结构

```text
neot-personal-assistant/
├── packages/
│   ├── neot-assistant/          # 核心前端与 Cordis 插件（Focus Mode / 抽屉 / 档案 / EverOS 视图 / 控制面）
│   │   ├── src/
│   │   │   ├── index.js         # Cordis 插件入口、/api/dossiers 路由、EverOS 状态与记忆聚合
│   │   │   ├── client-focus.js  # 前端完整 UI 与交互逻辑
│   │   │   ├── mobile-input-fix.js # 移动端软键盘视口修复
│   │   │   ├── store.js         # 工作档案、日程、伴随配置持久化（兼容 DSH_HOME）
│   │   │   ├── organizer.js     # 可选后台对话整理与话题索引引擎
│   │   │   ├── control-plane.js # 多机注册与任务调度控制面
│   │   │   ├── tools.js         # Agent 工具集（dossier_* / machines_* / companion_customize）
│   │   │   └── dsh-resolve.js   # 跨环境 @deepseek-ai/dsh-* 模块解析器
│   │   ├── cordis.patch.yml
│   │   └── package.json
│   └── neot-voice/              # 可选语音通话插件（ASR / TTS / voice_control 工具）
├── docs/                        # GitHub Pages / Hugging Face Space 交互式在线预览（运行真实 client-focus.js）
├── assets/                      # Neot 矢量徽标与动效素材
├── templates/                   # 无密钥的配置模板（cordis.patch / AGENTS.md / Docker）
├── scripts/
│   └── install-local.sh         # 一键链接到本地 ~/.dsh/profiles/web
├── THIRD_PARTY_NOTICES.md       # DeepSeek Harness 与 EverOS 开源致谢及许可声明
└── LICENSE                      # MIT License
```

---

## 快速开始

### 前置依赖

- Node.js `>= 22.19.0`（推荐 Node 24）
- DeepSeek Harness：`@deepseek-ai/dsh`（已验证 `0.2.2-rc.5`）
- （推荐，用于跨会话长期记忆）EverOS：`everos` Python 服务 + `@everos-ai/dsh-plugin`

### 1. 启动 EverOS 长期记忆服务（推荐）

```bash
uv tool install everos
everos init
# 按需配置 ~/.everos/everos.toml 中的 LLM Key，然后启动本地服务：
everos server start --port 8125
```

### 2. 安装并链接 Neot 个人助理插件

```bash
git clone https://github.com/Yunhai-Hu/neot-personal-assistant.git
cd neot-personal-assistant

# 将 neot-assistant 链接到 ~/.dsh/profiles/web（如需语音插件请加 --with-voice）
./scripts/install-local.sh
```

在 `~/.dsh/profiles/web` 中安装上游 EverOS DSH 插件（来自 [EverMind-AI/EverOS `plugins/dsh`](https://github.com/EverMind-AI/EverOS/tree/main/plugins/dsh)）：

```bash
cd ~/.dsh/profiles/web
npm install @everos-ai/dsh-plugin
```

> 若 npm 镜像尚未同步 `@everos-ai/dsh-plugin`，可直接从 `https://github.com/EverMind-AI/EverOS` 的 `plugins/dsh` 目录构建并链接到 `~/.dsh/profiles/web/node_modules/@everos-ai/dsh-plugin`。

### 3. 配置模型并启动

1. 编辑 `~/.dsh/profiles/web/cordis.patch.yml`（可参考 [templates/cordis.patch.example.yml](templates/cordis.patch.example.yml)），配置你的 OpenAI-Compatible 模型地址。
2. 导出环境变量并启动：

```bash
export OPENAI_API_KEY="your-api-key"
export EVEROS_BASE_URL="http://127.0.0.1:8125"
export EVEROS_USER_ID="default"

npx @deepseek-ai/dsh@0.2.2-rc.5 web
```

浏览器打开终端输出的地址即可使用 **Neot 个人助理**。

### Docker 部署

参考 [templates/Dockerfile.example](templates/Dockerfile.example) 与 [templates/docker-compose.example.yml](templates/docker-compose.example.yml)（直接基于官方 npm `@deepseek-ai/dsh` 构建，不包含任何私有镜像或密钥）。

---

## 环境变量说明

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `DSH_HOME` | `~/.dsh`（Docker 下若存在 `/data/storages` 则为 `/data`） | DSH 数据目录，存放工作档案、日程与会话数据 |
| `NEOT_WORKSPACE_ROOT` | 当前工作目录（Docker 下为 `/workspace`） | 隔离工作档案默认创建根目录 |
| `NEOT_BRAND_TITLE` | `Neot 个人助理` | 浏览器标签页标题 |
| `EVEROS_BASE_URL` | `http://127.0.0.1:8125` | EverOS HTTP 服务地址 |
| `EVEROS_APP_ID` | `dsh` | EverOS `app_id`（需与 `@everos-ai/dsh-plugin` 保持一致） |
| `EVEROS_USER_ID` | `default` | EverOS `user_id`（需与 `@everos-ai/dsh-plugin` 保持一致） |
| `NEOT_HOST_MACHINE_ID` | `local-host` | 多机控制面中本机节点 ID |
| `NEOT_HOST_DISPLAY_NAME` | `Local Host` | 多机控制面中本机展示名称 |
| `NEOT_ORGANIZER_URL` | *（空，默认关闭）* | 可选后台对话整理器 OpenAI-Compatible `/v1/chat/completions` 地址 |
| `NEOT_ORGANIZER_MODEL` | *（空）* | 后台对话整理器模型 ID |
| `NEOT_ORGANIZER_API_KEY` | 回退至 `OPENAI_API_KEY` | 后台对话整理器 API Key |

---

## 致谢与许可

- 本项目源代码采用 **[MIT License](LICENSE)** 开源。
- 第三方上游项目（**DeepSeek Harness** 与 **EverOS**）的许可声明、版权信息及商标使用说明详见 **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**。
- **免责声明**：本项目为社区独立开发的第三方插件与前端套件，与 DeepSeek AI 或 EverMind AI 无官方隶属或背书关系。
